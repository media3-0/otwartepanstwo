// Dziennik Urzędowy GDOŚ — static server-rendered table on gov.pl
// (all years on one page; PDF/XAdES links point at /attachment/{UUID}).
const cheerio = require("cheerio");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const PAGE = "https://www.gov.pl/web/gdos/dziennik-urzedowy-generalnej-dyrekcji-ochrony-srodowiska";
const SOURCE_NAME = "Dziennik Urzędowy Generalnej Dyrekcji Ochrony Środowiska";
const MAX = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const parseDate = raw => {
  const m = (raw || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
};

const crawl = async emitter => {
  const html = await fetchText(PAGE);
  const $ = cheerio.load(html);

  const items = [];
  $("table tr").each((i, el) => {
    const tds = $(el).find("td");
    if (tds.length < 3) return;
    const title = $(tds.get(1)).text().replace(/\s+/g, " ").trim();
    const date = parseDate($(tds.get(2)).text());
    const href = $(el)
      .find('a[href*="/attachment/"]')
      .first()
      .attr("href");
    if (!title || !date || !href) return;
    const url = href.startsWith("http") ? href : `https://www.gov.pl${href}`;
    items.push({ title, sourceName: SOURCE_NAME, url, date, updateDate: date, ocr: false });
  });

  // newest entries sit at the bottom of the table
  const sliced = items.reverse().slice(0, MAX);
  logger.debug(`GDOS: emitting ${sliced.length} acts`);
  emitter.emit("entity", sliced);
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter).catch(err => logger.error(`GDOS crawler failed - ${err}`));
  return emitter;
};
