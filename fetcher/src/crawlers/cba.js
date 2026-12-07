// Dziennik Urzędowy CBA — via the ABC PRO ELI API (edu.cba.gov.pl).
// Was a Puppeteer scraper driving the AngularJS year-select dropdown.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://edu.cba.gov.pl",
  publisher: "CENTRALNE_BIURO_ANTYKORUPCYJNEGO",
  sourceName: "Dziennik Urzędowy Centralnego Biura Antykorupcyjnego"
});
