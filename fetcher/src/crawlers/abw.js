// Dziennik Urzędowy ABW — server-rendered HTML (www.abw.gov.pl/ABW/dziennik).
// Year pages list positions with ELI/RDFa metadata; the PDF lives on the
// position page as a /download/ link (the ".pdf" alias serves a smaller file).
const cheerio = require("cheerio");
const async = require("async");
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchText } = require("../utils");

const HOST = "https://www.abw.gov.pl";
const MAIN_URL = `${HOST}/ABW/dziennik`;
const SOURCE_NAME = "Dziennik Urzędowy Agencji Bezpieczeństwa Wewnętrznego";
const MAX_YEARS = parseInt(process.env.CRAWLER_MAX_YEARS, 10) || Infinity;
const MAX_PER_YEAR = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

const resolvePdf = async positionPath => {
  const html = await fetchText(`${HOST}${positionPath}`);
  const $ = cheerio.load(html);
  const href = $('a[href^="/download/"]').first().attr("href");
  return href ? `${HOST}${href}` : null;
};

const crawl = async emitter => {
  const indexHtml = await fetchText(MAIN_URL);
  const $idx = cheerio.load(indexHtml);

  const years = $idx('a[href^="/ABW/dziennik/"]')
    .map((i, a) => $idx(a).attr("href"))
    .get()
    .filter(h => /\/ABW\/dziennik\/\d{4}$/.test(h));
  const yearUrls = [...new Set(years)].sort().reverse().slice(0, MAX_YEARS);

  await new Promise(resolve =>
    async.eachSeries(
      yearUrls,
      (yearPath, cb) => {
        (async () => {
          const html = await fetchText(`${HOST}${yearPath}`);
          const $ = cheerio.load(html);
          const rows = $('td[property="eli:title"]')
            .map((i, td) => ({
              title: $(td).find("a").text().trim(),
              positionPath: $(td).find("a").attr("href"),
              date: $(td)
                .closest("tr")
                .find('[property="eli:date_publication"]')
                .attr("content")
            }))
            .get()
            .filter(r => r.title && r.positionPath && r.date)
            .slice(0, MAX_PER_YEAR);

          const items = [];
          await new Promise(res =>
            async.mapLimit(
              rows,
              3,
              (r, icb) =>
                resolvePdf(r.positionPath).then(
                  url => icb(null, url ? { title: r.title, sourceName: SOURCE_NAME, url, date: r.date, updateDate: r.date, ocr: false } : null),
                  err => {
                    logger.warn(`ABW: PDF resolve failed ${r.positionPath} - ${err}`);
                    icb(null, null);
                  }
                ),
              (err, results) => {
                (results || []).filter(Boolean).forEach(it => items.push(it));
                res();
              }
            )
          );

          logger.debug(`ABW ${yearPath}: emitting ${items.length} acts`);
          emitter.emit("entity", items);
        })().then(cb, cb);
      },
      () => resolve()
    )
  );
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter);
  return emitter;
};
