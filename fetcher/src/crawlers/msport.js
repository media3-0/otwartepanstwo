// Dziennik Urzędowy Ministra Sportu i Turystyki — server-rendered HTML on gov.pl.
// Stary e-dziennik.msport.gov.pl nie odpowiada; dziennik żyje pod
//   https://www.gov.pl/web/sport/dzienniki-urzedowe
// jako lista podstron rocznych (po jednej na rok), z których każda zawiera akty
// jako <a class="file-download" href="/attachment/{UUID}">{tytuł incl. "z dnia ..."}</a>.
// To nie jest rejestr (brak pageId/JSON), więc parsujemy HTML jak gus/gddkia.
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const GOV_PL = "https://www.gov.pl";
const LANDING = `${GOV_PL}/web/sport/dzienniki-urzedowe`;
const SOURCE_NAME = "Dziennik Urzędowy Ministra Sportu i Turystyki";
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

const dateFromTitle = title => {
  if (!title) return undefined;
  const m = title.replace(/\s+/g, " ").match(/z dnia (\d{1,2}) (\w+) (\d{4})/);
  if (!m || !PL_MONTHS[m[2].toLowerCase()]) return undefined;
  return `${m[3]}-${PL_MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
};

// Acts are titled "ZARZĄDZENIE NR 1 ...", "OBWIESZCZENIE ...", etc.
const typeFromTitle = title => {
  const m = (title || "").match(/^(ZARZĄDZENIE|OBWIESZCZENIE|KOMUNIKAT|DECYZJA|POROZUMIENIE|UMOWA)/i);
  if (!m) return undefined;
  const w = m[1].toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};

const parseYear = async url => {
  let html;
  try {
    html = await fetchText(url);
  } catch (err) {
    logger.warn(`MSport: fetch failed ${url} - ${err}`);
    return [];
  }

  const $ = cheerio.load(html);
  const out = [];
  $('a.file-download[href^="/attachment/"]').each((i, a) => {
    const title = $(a).text().replace(/\s+/g, " ").trim();
    const href = $(a).attr("href");
    const date = dateFromTitle(title);
    if (!title || !href || !date) return;
    out.push({
      title,
      type: typeFromTitle(title),
      sourceName: SOURCE_NAME,
      url: `${GOV_PL}${href}`,
      date,
      updateDate: date,
      ocr: false
    });
  });

  return out;
};

const crawl = async emitter => {
  let landing;
  try {
    landing = await fetchText(LANDING);
  } catch (err) {
    logger.error(`MSport: landing fetch failed - ${err}`);
    return;
  }

  const $ = cheerio.load(landing);
  const yearLinks = new Map(); // year -> url
  $("a").each((i, a) => {
    const href = $(a).attr("href") || "";
    const m = href.match(/^\/web\/sport\/dziennik-urzedowy-ministra-sport[a-z-]*-(\d{4})$/);
    if (m) yearLinks.set(m[1], `${GOV_PL}${href}`);
  });

  const years = [...yearLinks.keys()].sort((a, b) => b - a).slice(0, MAX_YEARS);

  await new Promise(resolve =>
    async.eachSeries(
      years,
      (year, cb) =>
        parseYear(yearLinks.get(year)).then(items => {
          const sliced = items.slice(0, MAX_PER_YEAR);
          logger.debug(`MSport ${year}: emitting ${sliced.length} acts`);
          emitter.emit("entity", sliced);
          cb();
        }, cb),
      () => resolve()
    )
  );
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter);
  return emitter;
};
