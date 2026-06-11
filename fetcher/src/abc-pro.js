// Shared crawler for "ABC PRO e-dziennik" sites — the AngularJS platform used
// by many ministry / central-office official journals (CBA, GDDKiA, ...).
//
// Replaces the old Puppeteer scrapers: these sites expose an ELI REST API.
//
//   GET {host}/api/eli/acts                  -> [{ Code|code, Years|years }]
//   GET {host}/api/eli/acts/{code}/{year}    -> { Items|items: [{ Eli, Pos, Title,
//                                                 Type, AnnouncementDate, ChangeDate }] }
//   GET {host}/api/eli/acts/{Eli}/text.pdf   -> the PDF itself
//
// Two API flavours exist in the wild: PascalCase keys (CBA, GDDKiA) and
// lowercase keys (UOKiK, NBP). We read both via pick().
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("./logger");
const { fetchJson, toIsoDate } = require("./utils");

const MAX_YEARS = parseInt(process.env.CRAWLER_MAX_YEARS, 10) || Infinity;
const MAX_PER_YEAR = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

// Read whichever casing the backend happens to use.
const pick = (obj, ...keys) => {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") {
      return obj[key];
    }
  }
  return undefined;
};

const createAbcProCrawler = ({ host, publisher, sourceName }) => () => {
  const emitter = new EventEmitter();
  const apiBase = `${host.replace(/\/$/, "")}/api/eli/acts`;

  (async () => {
    try {
      const publishers = await fetchJson(apiBase);
      const meta = (publishers || []).find(p => pick(p, "Code", "code") === publisher);

      if (!meta) {
        logger.error(`ABC PRO: publisher "${publisher}" not found at ${apiBase}`);
        emitter.emit("entity", []);
        return;
      }

      const allYears = pick(meta, "Years", "years") || [];
      const years = [...allYears].sort((a, b) => b - a).slice(0, MAX_YEARS);

      await async.eachSeries(years, async year => {
        let data;
        try {
          data = await fetchJson(`${apiBase}/${publisher}/${year}`);
        } catch (err) {
          logger.error(`ABC PRO: failed to list ${publisher}/${year} - ${err}`);
          return;
        }

        const rawItems = pick(data, "Items", "items") || [];
        const items = rawItems
          .slice(0, MAX_PER_YEAR)
          .map(item => {
            const eli = pick(item, "Eli", "eli", "Address", "address");
            const announcement = pick(item, "AnnouncementDate", "announcementDate");
            const promulgation = pick(item, "Promulgation", "promulgation");
            const change = pick(item, "ChangeDate", "changeDate");

            return {
              title: pick(item, "Title", "title"),
              type: pick(item, "Type", "type"),
              sourceName,
              url: `${apiBase}/${eli}/text.pdf`,
              date: toIsoDate(announcement || promulgation) || `${year}-01-01`,
              updateDate: toIsoDate(change || announcement) || `${year}-01-01`,
              ocr: false
            };
          })
          .filter(item => item.title && item.url);

        logger.debug(`ABC PRO ${publisher} ${year}: emitting ${items.length} acts`);
        emitter.emit("entity", items);
      });
    } catch (err) {
      logger.error(`ABC PRO: crawler for ${publisher} failed - ${err}`);
    }
  })();

  return emitter;
};

module.exports = { createAbcProCrawler };
