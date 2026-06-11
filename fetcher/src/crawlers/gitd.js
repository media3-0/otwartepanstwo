// Dziennik Urzędowy GITD — act pages on gov.pl, enumerated via the site map
// (year-page slugs are inconsistent, the sitemap lists every act with its
// full title; the act page links the PDF as a.file-download /attachment/).
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const GOV_PL = "https://www.gov.pl";
const SITEMAP = `${GOV_PL}/web/gitd/mapa-strony?show-bip=true`;
const SOURCE_NAME = "Dziennik Urzędowy Głównego Inspektoratu Transportu Drogowego";
const MAX = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const PL_MONTHS = {
  stycznia: "01", lutego: "02", marca: "03", kwietnia: "04", maja: "05", czerwca: "06",
  lipca: "07", sierpnia: "08", września: "09", października: "10", listopada: "11", grudnia: "12"
};

const dateFromTitle = title => {
  const m = (title || "").match(/z dnia (\d{1,2}) (\w+) (\d{4})/);
  if (!m || !PL_MONTHS[m[2].toLowerCase()]) return undefined;
  return `${m[3]}-${PL_MONTHS[m[2].toLowerCase()]}-${String(m[1]).padStart(2, "0")}`;
};

const crawl = async emitter => {
  const html = await fetchText(SITEMAP);
  const $ = cheerio.load(html);

  const acts = $("a.page-link")
    .map((i, a) => ({ href: $(a).attr("href"), title: $(a).text().replace(/\s+/g, " ").trim() }))
    .get()
    .filter(l => l.href && /Inspektora Transportu Drogowego/i.test(l.title) && /z dnia/.test(l.title))
    .slice(0, MAX);

  const items = await new Promise(resolve =>
    async.mapLimit(
      acts,
      3,
      (act, cb) =>
        fetchText(`${GOV_PL}${act.href}`).then(
          page => {
            const $$ = cheerio.load(page);
            const href = $$('a.file-download[href^="/attachment/"]').first().attr("href");
            const date = dateFromTitle(act.title);
            cb(null, href && date ? { title: act.title, sourceName: SOURCE_NAME, url: `${GOV_PL}${href}`, date, updateDate: date, ocr: false } : null);
          },
          err => {
            logger.warn(`GITD: act fetch failed ${act.href} - ${err}`);
            cb(null, null);
          }
        ),
      (err, results) => resolve((results || []).filter(Boolean))
    )
  );

  logger.debug(`GITD: emitting ${items.length} acts`);
  emitter.emit("entity", items);
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter).catch(err => logger.error(`GITD crawler failed - ${err}`));
  return emitter;
};
