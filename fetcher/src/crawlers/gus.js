// Dziennik Urzędowy GUS — server-rendered HTML (dziennikigus.stat.gov.pl).
// Each year has an archive page with a table; the PDF link sits in the row.
const cheerio = require("cheerio");
const moment = require("moment");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const HOST = "https://dziennikigus.stat.gov.pl";
const SOURCE_NAME = "Dziennik Urzędowy Głównego Urzędu Statystycznego";
const MAX_YEARS = parseInt(process.env.CRAWLER_MAX_YEARS, 10) || Infinity;
const MAX_PER_YEAR = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const FIRST_YEAR = 2001;

const parseDate = raw => {
  const t = (raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
};

// One year may paginate via <a class="next">; walk all of its pages.
const parseYear = async year => {
  const out = [];
  let url = `${HOST}/dzienniki-urzedowe-gus/${year},arch.html`;
  const seen = new Set();

  while (url && !seen.has(url)) {
    seen.add(url);
    let html;
    try {
      html = await fetchText(url);
    } catch (err) {
      logger.warn(`GUS ${year}: fetch failed ${url} - ${err}`);
      break;
    }
    const $ = cheerio.load(html);
    $("tr.dziennik").each((i, el) => {
      const row = $(el);
      const href = row.find("td.files a.pdf").first().attr("href");
      const date = parseDate(row.find("td.public-date").text());
      const title = row.find("td.text-left div.lato-bold").text().trim() || row.find("td.text-left").text().trim();
      if (href && date && title) {
        out.push({ title, sourceName: SOURCE_NAME, url: `${HOST}${href}`, date, updateDate: date, ocr: false });
      }
    });

    const next = $("a.next").first().attr("href");
    url = next ? `${HOST}${next}` : null;
  }

  return out;
};

const crawl = async emitter => {
  const current = moment().year();
  const years = [];
  for (let y = current; y >= FIRST_YEAR; y--) years.push(y);
  const selected = years.slice(0, MAX_YEARS);

  await new Promise(resolve =>
    async.eachSeries(
      selected,
      (year, cb) =>
        parseYear(year).then(items => {
          const sliced = items.slice(0, MAX_PER_YEAR);
          logger.debug(`GUS ${year}: emitting ${sliced.length} acts`);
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
