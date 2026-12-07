// Dziennik Ustaw i Monitor Polski na uchodźstwie (1939–1940) — closed
// historic collection, server-rendered tables; each row links the issue PDF.
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const HOST = "https://monitorpolskinauchodzstwie.gov.pl";
const JOURNALS = [
  { path: "DU", sourceName: "Dziennik Ustaw na uchodźstwie", label: "Dziennik Ustaw" },
  { path: "MP", sourceName: "Monitor Polski na uchodźstwie", label: "Monitor Polski" }
];
const YEARS = [1939, 1940];
const MAX = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const crawl = async emitter => {
  await new Promise(resolve =>
    async.eachSeries(
      JOURNALS,
      (journal, jcb) => {
        (async () => {
          for (const year of YEARS) {
            let html;
            try {
              html = await fetchText(`${HOST}/${journal.path}/${year}`);
            } catch (err) {
              logger.warn(`Uchodźstwo ${journal.path}/${year}: ${err}`);
              continue;
            }
            const $ = cheerio.load(html);
            const items = [];
            $("table tbody tr[data-key]").each((i, el) => {
              const a = $(el).find('a[href^="/data/"]').first();
              const href = a.attr("href");
              if (!href) return;
              // filename carries the issue date: MP_1939-09-25_Nr213.pdf
              const m = href.match(/(\d{4}-\d{2}-\d{2})_[Nn]r(\d+)/);
              if (!m) return;
              items.push({
                title: `${journal.label} na uchodźstwie nr ${m[2]} z dnia ${m[1]}`,
                sourceName: journal.sourceName,
                url: `${HOST}${href}`,
                date: m[1],
                updateDate: m[1],
                ocr: true // pre-war scans
              });
            });
            const sliced = items.slice(0, MAX);
            logger.debug(`Uchodźstwo ${journal.path}/${year}: emitting ${sliced.length} issues`);
            emitter.emit("entity", sliced);
          }
        })().then(jcb, jcb);
      },
      () => resolve()
    )
  );
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter).catch(err => logger.error(`Uchodźstwo crawler failed - ${err}`));
  return emitter;
};
