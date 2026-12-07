// Dziennik Urzędowy Ministra Klimatu i Środowiska — server-rendered HTML na
// dziennikurzedowy.mos.gov.pl (następca dawnego Min. Środowiska / MOŚ).
// Struktura: strona główna linkuje podstrony kwartalne
//   dzienniki-urzedowe-z-{rok}-r/{kwartał}/
// na których akty są linkami "(Poz. N) {tytuł ...z dnia ...}" do podstron aktu, a
// dopiero tam jest PDF (fileadmin/Dziennik_Urzedowy/...). Tytuł i datę bierzemy z
// listy kwartalnej, PDF doczytujemy ze strony aktu.
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const HOST = "https://dziennikurzedowy.mos.gov.pl";
const SOURCE_NAME = "Dziennik Urzędowy Ministra Klimatu i Środowiska";
const MAX_YEARS = parseInt(process.env.CRAWLER_MAX_YEARS, 10) || Infinity;
const MAX_PER_YEAR = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const PL_MONTHS = {
  stycznia: "01",
  lutego: "02",
  marca: "03",
  kwietnia: "04",
  maja: "05",
  czerwca: "06",
  lipca: "07",
  sierpnia: "08",
  września: "09",
  października: "10",
  listopada: "11",
  grudnia: "12"
};

const pad = n => String(n).padStart(2, "0");

// The site is a static export with relative links ("../x/index.html"), so every
// href is resolved against the page it was found on; query/hash are dropped.
const abs = (href, base) => {
  try {
    const u = new URL(href, base);
    u.hash = "";
    u.search = "";
    return u.href;
  } catch (err) {
    return null;
  }
};

const dateFromTitle = title => {
  if (!title) return undefined;
  const m = title.replace(/\s+/g, " ").match(/z dnia (\d{1,2}) (\w+) (\d{4})/);
  if (!m || !PL_MONTHS[m[2].toLowerCase()]) return undefined;
  return `${m[3]}-${PL_MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
};

// Act pages carry the signed PDF under fileadmin/Dziennik_Urzedowy/...
const resolvePdfUrl = async detailUrl => {
  const html = await fetchText(detailUrl);
  const $ = cheerio.load(html);
  const href = $('a[href*="fileadmin"][href$=".pdf"]').first().attr("href");
  return href ? abs(href, detailUrl) : null;
};

const parseQuarter = async quarterUrl => {
  let html;
  try {
    html = await fetchText(quarterUrl);
  } catch (err) {
    logger.warn(`MKiŚ: quarter fetch failed ${quarterUrl} - ${err}`);
    return [];
  }

  const $ = cheerio.load(html);
  const seen = new Set();
  const acts = [];
  $("a").each((i, a) => {
    const text = $(a).text().replace(/\s+/g, " ").trim();
    const href = $(a).attr("href") || "";
    const url = abs(href, quarterUrl);
    if (!/^\(Poz\.\s*\d+\)/.test(text) || !/\/poz-?\d+/.test(url) || seen.has(url)) return;
    seen.add(url);

    const title = text.replace(/^\(Poz\.\s*\d+\)\s*/, "");
    const date = dateFromTitle(title);
    if (!title || !date) return;

    acts.push({ title, date, detailUrl: url });
  });

  return acts;
};

// A year page lists that year's quarter sub-pages (styczeń-marzec, ...); the acts
// themselves live on the quarter pages. Some thin years may list acts directly on
// the year page, so we fall back to it when no quarters are found.
const quarterUrlsForYear = async (yearPageUrl, year) => {
  let html;
  try {
    html = await fetchText(yearPageUrl);
  } catch (err) {
    logger.warn(`MKiŚ: year fetch failed ${yearPageUrl} - ${err}`);
    return [];
  }
  const $ = cheerio.load(html);
  // quarter pages: /dzienniki-urzedowe-z-{year}-r/{styczen-marzec,...}/[index.html]
  const re = new RegExp(`/dzienniki-urzedowe-z-${year}-r/[a-z-]+/(index\\.html)?$`);
  const quarters = [];
  $("a").each((i, a) => {
    const href = $(a).attr("href") || "";
    const url = abs(href, yearPageUrl);
    if (!url || !re.test(url)) return;
    if (!quarters.includes(url)) quarters.push(url);
  });
  return quarters.length ? quarters : [yearPageUrl];
};

const crawl = async emitter => {
  let root;
  try {
    root = await fetchText(`${HOST}/`);
  } catch (err) {
    logger.error(`MKiŚ: root fetch failed - ${err}`);
    return;
  }

  // The root lists year pages; each year page lists its quarter sub-pages.
  const $ = cheerio.load(root);
  const yearPages = new Map(); // year -> yearPageUrl
  $("a").each((i, a) => {
    const href = $(a).attr("href") || "";
    const url = abs(href, `${HOST}/`);
    const m = url && url.match(/\/dzienniki-urzedowe-z-(\d{4})-r\/(index\.html)?$/);
    if (m) yearPages.set(m[1], url);
  });

  const years = [...yearPages.keys()].sort((a, b) => b - a).slice(0, MAX_YEARS);

  await async.eachSeries(years, async year => {
    const quarters = await quarterUrlsForYear(yearPages.get(year), year);

    let acts = [];
    for (const quarterUrl of quarters) {
      acts = acts.concat(await parseQuarter(quarterUrl));
    }
    acts = acts.sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_PER_YEAR);

    const items = await new Promise(resolve =>
      async.mapLimit(
        acts,
        4,
        (act, cb) =>
          resolvePdfUrl(act.detailUrl).then(
            url =>
              cb(
                null,
                url
                  ? {
                      title: act.title,
                      sourceName: SOURCE_NAME,
                      url,
                      date: act.date,
                      updateDate: act.date,
                      ocr: false
                    }
                  : null
              ),
            err => {
              logger.warn(`MKiŚ: PDF resolve failed for ${act.detailUrl} - ${err}`);
              cb(null, null);
            }
          ),
        (err, results) => resolve((results || []).filter(Boolean))
      )
    );

    logger.debug(`MKiŚ ${year}: emitting ${items.length} acts`);
    emitter.emit("entity", items);
  });
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter);
  return emitter;
};
