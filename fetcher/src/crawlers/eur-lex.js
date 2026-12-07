// Dziennik Urzędowy UE — via the EUR-Lex "daily view" pages (series L and C).
//
// The old predefined RSS feeds (display-feed.rss?myRssId=221/222) are dead
// ("The RSS feed doesn't exist or is no longer valid."). Since Oct 2023 the OJ
// is published act-by-act, and EUR-Lex exposes each publication day as a
// server-rendered list:
//
//   https://eur-lex.europa.eu/oj/daily-view/{L|C}-series/default.html?locale=pl
//     -> table rows with <a href=".../legal-content/PL/TXT/?uri=OJ:L_202601196">
//        {polish title incl. "z dnia 5 czerwca 2026 r."}</a>
//
// The default page is the most recent publication day; its date sits in
// `.dp-display-date`. The PDF is served by the same OJ id:
//   https://eur-lex.europa.eu/legal-content/PL/TXT/PDF/?uri=OJ:L_202601196
// (Some corrigenda/notices have no Polish PDF — the download step then fails
// harmlessly and retries on the next run, as before.)
const cheerio = require("cheerio");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const BASE = "https://eur-lex.europa.eu";
const SOURCE_NAME = "Dziennik Urzędowy Unii Europejskiej";
const SERIES = ["L", "C"];
const MAX = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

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

const dateFromPlText = raw => {
  if (!raw) return undefined;
  // Titles use non-breaking spaces ("z dnia 5 czerwca 2026 r.").
  const m = raw.replace(/\s+/g, " ").match(/(\d{1,2}) (\w+) (\d{4})/);
  if (!m || !PL_MONTHS[m[2].toLowerCase()]) return undefined;
  return `${m[3]}-${PL_MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
};

const crawlSeries = async (emitter, series) => {
  const url = `${BASE}/oj/daily-view/${series}-series/default.html?locale=pl`;

  let html;
  try {
    html = await fetchText(url);
  } catch (err) {
    logger.error(`EUR-Lex daily-view ${series} failed - ${err}`);
    return;
  }

  const $ = cheerio.load(html);
  // The page's display date is the OJ publication day — fallback for acts
  // (mostly C-series notices) whose title has no "z dnia ..." date.
  const pubDate = dateFromPlText($(".dp-display-date").first().text());

  const items = [];
  $(".daily-view-row-spacing").each((i, el) => {
    const a = $(el).find(".col-md-7 a").first();
    const href = a.attr("href");
    if (!href) return;
    const m = href.match(/uri=(OJ:[A-Z]_\d+)/);
    if (!m) return;

    const uri = m[1];
    const title = a.text().replace(/\s+/g, " ").trim();
    const date = dateFromPlText(title) || pubDate;
    if (!date) return;

    items.push({
      title,
      type: `Dz.U. UE seria ${series}`,
      sourceName: SOURCE_NAME,
      url: `${BASE}/legal-content/PL/TXT/PDF/?uri=${uri}`,
      date,
      updateDate: date,
      ocr: false
    });
  });

  const sliced = items.slice(0, MAX);
  logger.debug(`EUR-Lex ${series}: emitting ${sliced.length} acts`);
  emitter.emit("entity", sliced);
};

const crawl = async emitter => {
  for (const series of SERIES) {
    await crawlSeries(emitter, series);
  }
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter);
  return emitter;
};
