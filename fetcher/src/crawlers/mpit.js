// Dziennik Urzędowy Ministra Rozwoju i Technologii (2021–2025) — via the
// www.gov.pl registers JSON API.
//
// The former WordPress host dziennikurzedowy.mrit.gov.pl now redirects to the
// gov.pl register "Dziennik Urzędowy Ministra Rozwoju i Technologii od 2021 do
// 2025 r." (/web/rozwoj-technologia/du-mrit). It is a closed archive: since 2026
// acts of the merged ministry go to "Dziennik Urzędowy Ministra Finansów
// i Gospodarki", which mfgov-1 already crawls (register 20389907).
const { createGovPlRegisterCrawler } = require("../gov-pl-registers");

module.exports = createGovPlRegisterCrawler({
  pageId: 20466762,
  sourceName: "Dziennik Urzędowy Ministra Rozwoju i Technologii"
});
