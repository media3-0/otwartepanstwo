// Dziennik Urzędowy MON — own htmx-based system (www.dz.urz.mon.gov.pl).
// Server-rendered fragments under plain GETs, but the host RESETs connections
// unless the User-Agent looks like a full desktop browser — hence a local UA.
const cheerio = require("cheerio");
const async = require("async");
const rp = require("request-promise");
const { EventEmitter } = require("events");

const logger = require("../logger");

const HOST = "https://www.dz.urz.mon.gov.pl";
const SOURCE_NAME = "Dziennik Urzędowy Ministra Obrony Narodowej";
const MAX_YEARS = parseInt(process.env.CRAWLER_MAX_YEARS, 10) || Infinity;
const MAX_PER_YEAR = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

// the host RSTs connections unless the request carries a full browser-like
// header set (UA alone is not enough — Accept-Language/Encoding required)
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
  "Accept-Encoding": "gzip, deflate, br"
};

const get = uri => rp({ uri, strictSSL: false, timeout: 30000, gzip: true, headers: BROWSER_HEADERS });

const parseDate = raw => {
  const m = (raw || "").match(/(\d{4})\.(\d{2})\.(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : undefined;
};

const parseYear = async year => {
  const rows = [];
  for (let page = 1; rows.length < MAX_PER_YEAR; page++) {
    let html;
    try {
      html = await get(`${HOST}/dziennik/pozycje/${year}?page=${page}`);
    } catch (err) {
      break;
    }
    const $ = cheerio.load(html);
    const before = rows.length;
    $("table tbody tr").each((i, el) => {
      const slugEl = $(el).find('[hx-get^="/dziennik/pozycja/"]').first();
      const slug = slugEl.attr("hx-get");
      const title = slugEl.text().replace(/\s+/g, " ").trim();
      const date = parseDate($(el).find("td").last().text());
      if (slug && title && date) rows.push({ slug, title, date });
    });
    if (rows.length === before) break; // empty page => past the end
    if (!$("a.endless_page_link").length) break;
  }
  return rows.slice(0, MAX_PER_YEAR);
};

const crawl = async emitter => {
  const mainHtml = await get(`${HOST}/`);
  const years = [...new Set((mainHtml.match(/\/dziennik\/pozycje\/(\d{4})/g) || []).map(s => s.slice(-4)))]
    .sort()
    .reverse()
    .slice(0, MAX_YEARS);

  await new Promise(resolve =>
    async.eachSeries(
      years,
      (year, cb) => {
        (async () => {
          const rows = await parseYear(year);
          const items = [];
          await new Promise(res =>
            async.mapLimit(
              rows,
              3,
              (row, icb) =>
                get(`${HOST}${row.slug}`).then(
                  page => {
                    const $ = cheerio.load(page);
                    const href = $('a[href*="/tresc-aktow/pdf/"]').first().attr("href");
                    icb(null, href ? { title: row.title, sourceName: SOURCE_NAME, url: `${HOST}${href}`, date: row.date, updateDate: row.date, ocr: false } : null);
                  },
                  err => {
                    logger.warn(`MON: position fetch failed ${row.slug} - ${err}`);
                    icb(null, null);
                  }
                ),
              (err, results) => {
                (results || []).filter(Boolean).forEach(it => items.push(it));
                res();
              }
            )
          );
          logger.debug(`MON ${year}: emitting ${items.length} acts`);
          emitter.emit("entity", items);
        })().then(cb, cb);
      },
      () => resolve()
    )
  );
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter).catch(err => logger.error(`MON crawler failed - ${err}`));
  return emitter;
};
