// Dziennik Urzędowy UE — via the EU Publications Office's Cellar SPARQL endpoint.
//
// History: the old RSS feeds (display-feed.rss?myRssId=221/222) died; the
// "daily view" pages that replaced them (eur-lex.europa.eu/oj/daily-view/...)
// now sit behind an AWS WAF JavaScript challenge (HTTP 202 + empty page for
// every non-browser client). Cellar is the official machine-readable source
// behind EUR-Lex, so the crawler queries it directly:
//
//   - one SPARQL query returns the L- and C-series acts (act-by-act OJ ids
//     "oj/L_2026xxxxx", "oj/C_2026xxxxx") of the last LOOKBACK_DAYS days,
//     with their Polish title and the item URL of the Polish PDF/A;
//   - PDFs are served by Cellar itself
//     (https://publications.europa.eu/resource/cellar/<uuid>.<expr>.<manif>/DOC_1).
//
// Already-stored acts are skipped by the fetcher (hash of the URL), so the
// overlapping window is harmless and survives a few missed daily runs.
const { EventEmitter } = require("events");

const logger = require("../logger");
const { fetchJson } = require("../utils");

const SPARQL = "https://publications.europa.eu/webapi/rdf/sparql";
const SOURCE_NAME = "Dziennik Urzędowy Unii Europejskiej";
const LOOKBACK_DAYS = parseInt(process.env.EURLEX_LOOKBACK_DAYS, 10) || 7;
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

const query = since => `
PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX owl: <http://www.w3.org/2002/07/owl#>
SELECT DISTINCT ?oj ?date ?title ?item WHERE {
  ?work cdm:work_date_document ?date ;
        owl:sameAs ?oj .
  FILTER(?date >= "${since}"^^xsd:date)
  FILTER(REGEX(STR(?oj), "^http://publications.europa.eu/resource/oj/[LC]_[0-9]+$"))
  ?expr cdm:expression_belongs_to_work ?work ;
        cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/POL> ;
        cdm:expression_title ?title .
  ?manif cdm:manifestation_manifests_expression ?expr ;
         cdm:manifestation_type ?mtype .
  FILTER(STR(?mtype) = "pdfa2a")
  ?item cdm:item_belongs_to_manifestation ?manif .
} ORDER BY DESC(?date) ?oj`;

const crawl = async emitter => {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const url = `${SPARQL}?query=${encodeURIComponent(query(since))}&format=${encodeURIComponent(
    "application/sparql-results+json"
  )}`;

  let data;
  try {
    data = await fetchJson(url, { Accept: "application/sparql-results+json" });
  } catch (err) {
    logger.error(`EUR-Lex: Cellar SPARQL query failed - ${err}`);
    return;
  }

  const bySeries = { L: [], C: [] };
  const seen = new Set();
  data.results.bindings.forEach(b => {
    const ojId = b.oj.value.split("/").pop(); // "L_202602601"
    const series = ojId[0];
    // one PDF per act (multi-part acts have DOC_1, DOC_2, ...: take the first)
    if (seen.has(ojId) || !bySeries[series]) return;
    if (!/\/DOC_1$/.test(b.item.value)) return;
    seen.add(ojId);

    const title = b.title.value.replace(/\s+/g, " ").trim();
    const date = dateFromPlText(title) || b.date.value.slice(0, 10);
    bySeries[series].push({
      title,
      type: `Dz.U. UE seria ${series}`,
      sourceName: SOURCE_NAME,
      url: b.item.value.replace(/^http:/, "https:"),
      date,
      updateDate: b.date.value.slice(0, 10),
      ocr: false
    });
  });

  Object.keys(bySeries).forEach(series => {
    const items = bySeries[series].slice(0, MAX);
    logger.debug(`EUR-Lex ${series}: emitting ${items.length} acts`);
    if (items.length) emitter.emit("entity", items);
  });
};

module.exports = () => {
  const emitter = new EventEmitter();
  crawl(emitter).catch(err => logger.error(`EUR-Lex crawler failed - ${err}`));
  return emitter;
};
