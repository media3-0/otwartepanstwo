// Dziennik Urzędowy Ministra Funduszy i Polityki Regionalnej (MFiPR) —
// server-rendered HTML na dedykowanym hoście dziennikurzedowy.mfipr.gov.pl.
// (Następca dawnego Min. Inwestycji i Rozwoju.) Strona główna linkuje podstrony
// roczne (/2026/, /2025/, ...), a każda zawiera tabelę aktów:
//   td: poz. | tytuł ("...z dnia 2 stycznia 2026 r...") | <a .../media/{id}/{f}.pdf> | data ISO
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const HOST = "https://dziennikurzedowy.mfipr.gov.pl";
const SOURCE_NAME = "Dziennik Urzędowy Ministra Funduszy i Polityki Regionalnej";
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

const parseYear = async url => {
  let html;
  try {
    html = await fetchText(url);
  } catch (err) {
    logger.warn(`MFiPR: fetch failed ${url} - ${err}`);
    return [];
  }

  const $ = cheerio.load(html);
  const out = [];
  $("table tr").each((i, tr) => {
    const $tr = $(tr);
    const a = $tr.find('a[href*="/media/"][href$=".pdf"]').first();
    if (!a.length) return;

    const cells = $tr
      .find("td")
      .map((j, td) => $(td).text().replace(/\s+/g, " ").trim())
      .get();
    // The title is the longest cell; the date sits in its own ISO-formatted cell.
    const title = cells.slice().sort((x, y) => y.length - x.length)[0];
    const isoCell = cells.find(c => /^\d{4}-\d{2}-\d{2}$/.test(c));
    const date = isoCell || dateFromTitle(title);
    if (!title || !date) return;

    out.push({
      title,
      sourceName: SOURCE_NAME,
      url: `${HOST}${a.attr("href")}`,
      date,
      updateDate: date,
      ocr: false
    });
  });

  return out;
};

const crawl = async emitter => {
  let root;
  try {
    root = await fetchText(`${HOST}/`);
  } catch (err) {
    logger.error(`MFiPR: root fetch failed - ${err}`);
    return;
  }

  const $ = cheerio.load(root);
  const yearLinks = new Map();
  $("a").each((i, a) => {
    const href = $(a).attr("href") || "";
    const m = href.match(/^\/(\d{4})\/$/);
    if (m) yearLinks.set(m[1], `${HOST}${href}`);
  });

  const years = [...yearLinks.keys()].sort((a, b) => b - a).slice(0, MAX_YEARS);

  await new Promise(resolve =>
    async.eachSeries(
      years,
      (year, cb) =>
        parseYear(yearLinks.get(year)).then(items => {
          const sliced = items.slice(0, MAX_PER_YEAR);
          logger.debug(`MFiPR ${year}: emitting ${sliced.length} acts`);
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
