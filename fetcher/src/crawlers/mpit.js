// Dziennik Urzędowy Ministra Rozwoju i Technologii (MRiT) — WordPress na
// dedykowanym hoście dziennikurzedowy.mrit.gov.pl. (Następca MPiT/MR.) Brak
// custom post type "dziennik" w WP REST, ale podstrony roczne (/2025-2/, ...) są
// server-rendered: tabela z tytułem ("...z dnia 13 stycznia 2025 r..."), datą
// publikacji i linkiem do PDF (download-attachments/.../download.php?id=N).
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const HOST = "https://dziennikurzedowy.mrit.gov.pl";
const SOURCE_NAME = "Dziennik Urzędowy Ministra Rozwoju i Technologii";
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

// Both the act title ("...z dnia 13 stycznia 2025 r.") and the publication-date
// cell ("15 stycznia 2025 15:59") use Polish month names.
const dateFromPl = (raw, anchored) => {
  if (!raw) return undefined;
  const re = anchored ? /z dnia (\d{1,2}) (\w+) (\d{4})/ : /(\d{1,2}) (\w+) (\d{4})/;
  const m = raw.replace(/\s+/g, " ").match(re);
  if (!m || !PL_MONTHS[m[2].toLowerCase()]) return undefined;
  return `${m[3]}-${PL_MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
};

const parseYear = async url => {
  let html;
  try {
    html = await fetchText(url);
  } catch (err) {
    logger.warn(`MRiT: fetch failed ${url} - ${err}`);
    return [];
  }

  const $ = cheerio.load(html);
  const out = [];
  $("table tr").each((i, tr) => {
    const $tr = $(tr);
    const a = $tr.find('a[href*="download-attachments"]').first();
    if (!a.length) return;

    const cells = $tr
      .find("td")
      .map((j, td) => $(td).text().replace(/\s+/g, " ").trim())
      .get();
    const title = cells.slice().sort((x, y) => y.length - x.length)[0];
    const pubCell = cells.find(c => /\d{1,2} \w+ \d{4}/.test(c));
    const date = dateFromPl(title, true) || dateFromPl(pubCell, false);
    if (!title || !date) return;

    out.push({
      title,
      sourceName: SOURCE_NAME,
      url: a.attr("href"),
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
    logger.error(`MRiT: root fetch failed - ${err}`);
    return;
  }

  const $ = cheerio.load(root);
  const yearLinks = new Map();
  $("a").each((i, a) => {
    const href = $(a).attr("href") || "";
    const m = href.match(/\/(\d{4})-2\/$/);
    if (m) yearLinks.set(m[1], href.startsWith("http") ? href : `${HOST}${href}`);
  });

  const years = [...yearLinks.keys()].sort((a, b) => b - a).slice(0, MAX_YEARS);

  await new Promise(resolve =>
    async.eachSeries(
      years,
      (year, cb) =>
        parseYear(yearLinks.get(year)).then(items => {
          const sliced = items.slice(0, MAX_PER_YEAR);
          logger.debug(`MRiT ${year}: emitting ${sliced.length} acts`);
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
