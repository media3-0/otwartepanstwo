// Shared crawler for official journals published as "registers" on www.gov.pl.
//
// The register list page is a Vue app (no documents in raw HTML), but there is a
// public JSON API that returns ALL records in one request:
//
//   GET https://www.gov.pl/api/data/registers/search?pageId={REGISTER_ID}
//     -> [{ "Tytuł aktu", "Pozycja", "Data ogłoszenia": "DD.MM.YYYY",
//           "Typ": "[{\"value\":\"Zarządzenie\"}]", "pageUrl": "/web/.../du-..." }]
//
// Each record's `pageUrl` is a server-rendered act page that links the PDF as
//   <a class="file-download" href="/attachment/{UUID}">
// so we fetch that page to resolve the real PDF url.
const async = require("async");
const cheerio = require("cheerio");
const { EventEmitter } = require("events");

const logger = require("./logger");
const { fetchJson, fetchText } = require("./utils");

const GOV_PL = "https://www.gov.pl";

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

// Register date fields are inconsistent: "25.03.2025", "8.02.2022 r. ", or absent.
const dateFromField = raw => {
  if (!raw) return undefined;
  const m = String(raw).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : undefined;
};

// Fallback: every act title carries "z dnia 28 marca 2024 r.".
const dateFromTitle = title => {
  if (!title) return undefined;
  const m = title.match(/z dnia (\d{1,2}) (\w+) (\d{4})/);
  if (!m || !PL_MONTHS[m[2].toLowerCase()]) return undefined;
  return `${m[3]}-${PL_MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
};

const MAX_PER_SOURCE = parseInt(process.env.CRAWLER_MAX_PER_YEAR, 10) || Infinity;

// "Typ" / "Organ wydający" come back as JSON-encoded strings; pull out .value.
const firstValue = raw => {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed[0] ? parsed[0].value : undefined;
  } catch (e) {
    return typeof raw === "string" ? raw : undefined;
  }
};

const resolvePdfUrl = async pageUrl => {
  const html = await fetchText(`${GOV_PL}${pageUrl}`);
  const $ = cheerio.load(html);
  const href = $('a.file-download[href^="/attachment/"]').first().attr("href");
  return href ? `${GOV_PL}${href}` : null;
};

const createGovPlRegisterCrawler = ({ pageId, sourceName }) => () => {
  const emitter = new EventEmitter();

  (async () => {
    try {
      const records = await fetchJson(`${GOV_PL}/api/data/registers/search?pageId=${pageId}`);
      const slice = (records || []).slice(0, MAX_PER_SOURCE);

      const toEntity = async record => {
        const title = record["Tytuł aktu"];
        const date = dateFromField(record["Data ogłoszenia"] || record["Data wydania"]) || dateFromTitle(title);

        let url;
        try {
          url = await resolvePdfUrl(record.pageUrl);
        } catch (err) {
          logger.warn(`gov.pl ${pageId}: PDF resolve failed for ${record.pageUrl} - ${err}`);
        }

        if (!url || !date) return null;

        return {
          title,
          type: firstValue(record["Typ"]),
          sourceName,
          url,
          date,
          updateDate: date,
          ocr: false
        };
      };

      // async@2's mapLimit returns no promise without a callback, so wrap it.
      const entities = await new Promise((resolve, reject) =>
        async.mapLimit(
          slice,
          4,
          (record, cb) => toEntity(record).then(r => cb(null, r), err => cb(err)),
          (err, results) => (err ? reject(err) : resolve(results))
        )
      );

      const items = entities.filter(Boolean);
      logger.debug(`gov.pl ${pageId}: emitting ${items.length} acts`);
      emitter.emit("entity", items);
    } catch (err) {
      logger.error(`gov.pl register ${pageId} crawler failed - ${err}`);
    }
  })();

  return emitter;
};

module.exports = { createGovPlRegisterCrawler };
