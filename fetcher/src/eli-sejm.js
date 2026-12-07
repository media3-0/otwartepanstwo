// Shared crawler for the official Sejm ELI API (api.sejm.gov.pl/eli).
//
// Replaces the old Puppeteer crawlers that scraped dziennikustaw.gov.pl and
// monitorpolski.gov.pl (DNN ASP.NET sites). The ELI API returns clean JSON:
//
//   GET /eli/acts                       -> [{ code, name, years: [...] }]
//   GET /eli/acts/{publisher}/{year}    -> { count, items: [{ pos, title, type,
//                                            announcementDate, changeDate, textPDF }] }
//   GET /eli/acts/{publisher}/{year}/{pos}/text.pdf  -> the PDF itself
//
// One request per year, no headless browser. Used for both DU and MP.
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("./logger");
const { fetchJson, toIsoDate } = require("./utils");

const API_BASE = "https://api.sejm.gov.pl/eli/acts";

// Optional limits for dev/temporary runs ("a few documents per source").
// Unset in production => crawl everything.
const MAX_YEARS = parseInt(process.env.CRAWLER_MAX_YEARS, 10) || Infinity;
const MAX_PER_YEAR = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const createEliSejmCrawler = ({ publisher, sourceName }) => () => {
  const emitter = new EventEmitter();

  (async () => {
    try {
      const publishers = await fetchJson(API_BASE);
      const meta = publishers.find(p => p.code === publisher);

      if (!meta) {
        logger.error(`ELI: publisher "${publisher}" not found in /eli/acts`);
        emitter.emit("entity", []);
        return;
      }

      // Newest years first so dev runs (limited years) hit current documents.
      const years = [...meta.years].sort((a, b) => b - a).slice(0, MAX_YEARS);

      await async.eachSeries(years, async year => {
        let data;
        try {
          data = await fetchJson(`${API_BASE}/${publisher}/${year}`);
        } catch (err) {
          logger.error(`ELI: failed to list ${publisher}/${year} - ${err}`);
          return;
        }

        const items = (data.items || [])
          .filter(item => item.textPDF) // skip positions without a published PDF
          .slice(0, MAX_PER_YEAR)
          .map(item => ({
            title: item.title,
            type: item.type,
            sourceName,
            url: `${API_BASE}/${publisher}/${year}/${item.pos}/text.pdf`,
            date: toIsoDate(item.announcementDate || item.promulgation) || `${year}-01-01`,
            updateDate: toIsoDate(item.changeDate || item.announcementDate) || `${year}-01-01`,
            ocr: false
          }));

        logger.debug(`ELI ${publisher} ${year}: emitting ${items.length} acts`);
        emitter.emit("entity", items);
      });
    } catch (err) {
      logger.error(`ELI: crawler for ${publisher} failed - ${err}`);
    }
  })();

  return emitter;
};

module.exports = { createEliSejmCrawler, API_BASE };
