// Shared crawler for official journals running on WordPress with a "dziennik"
// custom post type exposed via the WP REST API (e.g. Ministerstwo Edukacji).
//
//   GET {host}/wp-json/wp/v2/dziennik?per_page=100&page=N
//     -> [{ title:{rendered}, date, year, position,
//           post_meta:{ dziennik_new_pdf, dziennik_date_release, dziennik_doc_type } }]
//
// Pagination is honoured (params like orderby are ignored by the backend, so we
// page through everything); the PDF url lives in post_meta.dziennik_new_pdf.
const { EventEmitter } = require("events");

const logger = require("./logger");
const { fetchJson, toIsoDate } = require("./utils");

const MAX_PER_SOURCE = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;
const PER_PAGE = 100;

// WP meta values can be a scalar or a single-element array.
const metaVal = v => (Array.isArray(v) ? v[0] : v);

const createWordpressDziennikCrawler = ({ host, sourceName }) => () => {
  const emitter = new EventEmitter();
  const base = `${host.replace(/\/$/, "")}/wp-json/wp/v2/dziennik`;

  (async () => {
    try {
      const collected = [];
      for (let page = 1; collected.length < MAX_PER_SOURCE; page++) {
        let batch;
        try {
          batch = await fetchJson(`${base}?per_page=${PER_PAGE}&page=${page}`);
        } catch (err) {
          break; // WP returns 400 once we page past the last page
        }
        if (!Array.isArray(batch) || batch.length === 0) break;
        collected.push(...batch);
        if (batch.length < PER_PAGE) break;
      }

      const items = collected
        .slice(0, MAX_PER_SOURCE)
        .map(post => {
          const meta = post.post_meta || {};
          const url = metaVal(meta.dziennik_new_pdf);
          const release = metaVal(meta.dziennik_date_release);
          const date = toIsoDate(release && /^\d{4}-\d{2}-\d{2}/.test(release) ? release : post.date);

          return {
            title: (post.title && post.title.rendered) || post.post_title,
            type: metaVal(meta.dziennik_doc_type),
            sourceName,
            url,
            date,
            updateDate: toIsoDate(post.modified || post.date) || date,
            ocr: false
          };
        })
        .filter(item => item.title && item.url && item.date);

      logger.debug(`WP ${host}: emitting ${items.length} acts`);
      emitter.emit("entity", items);
    } catch (err) {
      logger.error(`WP dziennik crawler ${host} failed - ${err}`);
    }
  })();

  return emitter;
};

module.exports = { createWordpressDziennikCrawler };
