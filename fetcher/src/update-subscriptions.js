const fs = require("fs");
const moment = require("moment");
const path = require("path");
const { groupBy, template } = require("lodash");

const SUBSCRIPTIONS_TABLE = "subscriptions";
const DOCUMENTS_TABLE = "documents";
// Public address of the site, used for links in notification emails (trailing slash is stripped).
const MAIN_URL = (process.env.MAIN_URL || "http://localhost:8080").replace(/\/+$/, "");
const MAILGUN_DOMAIN = process.env.MAILGUN_DOMAIN;
const MAILGUN_HOST = process.env.MAILGUN_HOST || "api.eu.mailgun.net";
const MAIL_FROM = process.env.MAIL_FROM || (MAILGUN_DOMAIN ? `noreply@${MAILGUN_DOMAIN}` : "noreply@otwartepanstwo.pl");
const EMAIL_TEMPLATE = fs.readFileSync(path.join(__dirname, "./notification-email.ejs"), { encoding: "utf8" });

const createEmail = template(EMAIL_TEMPLATE);

// documents added since the last notification that match one subscription; values are always bound
// parameters (never pasted into SQL), and phrase + source together mean "phrase within that source",
// the same as the search page the subscription was made from
const findNewDocuments = (db, { searchPhrase, documentSource, lastNotify }) => {
  if (!searchPhrase && !documentSource) {
    return Promise.resolve([]);
  }

  let query = db(DOCUMENTS_TABLE)
    .select(["date", "title", "source_name"])
    .where("date", ">", lastNotify);

  if (searchPhrase) {
    query = query.where("content_lower", "like", `%${String(searchPhrase).toLowerCase()}%`);
  }

  if (documentSource) {
    query = query.where("source_name", "=", documentSource);
  }

  return query;
};

const createNotificationEmail = matches =>
  createEmail({
    data: matches.map(match =>
      Object.assign({ lastNotifyFormatted: moment(match.lastNotify).format("YYYY-MM-DD") }, match)
    ),
    mainUrl: MAIN_URL
  });

// Mailgun HTTP API (https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages)
const sendEmail = async ({ to, subject, text }) => {
  const auth = Buffer.from(`api:${process.env.MAILGUN_API_KEY}`).toString("base64");
  const response = await fetch(`https://${MAILGUN_HOST}/v3/${encodeURIComponent(MAILGUN_DOMAIN)}/messages`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}` },
    body: new URLSearchParams({ from: MAIL_FROM, to, subject, text })
  });

  if (!response.ok) {
    throw new Error(`Mailgun answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
};

const markNotified = (db, subscriptions, notifyDate) =>
  Promise.all(
    subscriptions.map(({ email, searchPhrase, documentSource }) =>
      db(SUBSCRIPTIONS_TABLE)
        .where({ email })
        .where(builder =>
          searchPhrase ? builder.where("search_phrase", searchPhrase) : builder.whereNull("search_phrase")
        )
        .where(builder =>
          documentSource ? builder.where("document_source", documentSource) : builder.whereNull("document_source")
        )
        .update({ last_notify: notifyDate })
    )
  );

module.exports = async ({ db }) => {
  if (!process.env.MAILGUN_API_KEY || !MAILGUN_DOMAIN) {
    console.warn("MAILGUN_API_KEY / MAILGUN_DOMAIN not set — skipping subscription emails");
    return;
  }

  const notifyDate = moment().format("YYYY-MM-DD");

  const rows = await db(SUBSCRIPTIONS_TABLE).select(["email", "search_phrase", "document_source", "last_notify"]);
  const subscriptions = rows.map(row => ({
    email: row.email,
    searchPhrase: row.search_phrase,
    documentSource: row.document_source,
    lastNotify: row.last_notify
  }));

  // one email per user, listing every subscription that has new documents
  for (const [email, userSubscriptions] of Object.entries(groupBy(subscriptions, "email"))) {
    try {
      const matches = [];

      for (const subscription of userSubscriptions) {
        const newDocuments = await findNewDocuments(db, subscription);
        if (newDocuments.length > 0) {
          matches.push(Object.assign({ newDocument: newDocuments }, subscription));
        }
      }

      if (matches.length === 0) {
        continue;
      }

      await sendEmail({ to: email, subject: "Powiadomienie", text: createNotificationEmail(matches) });
      await markNotified(db, matches, notifyDate);
    } catch (err) {
      // one failing address must not stop the others; it is retried on the next run
      // (no address in the log: it is personal data)
      console.error("subscription email failed:", err.message);
    }
  }
};
