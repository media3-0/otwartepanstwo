// Dziennik Urzędowy — via the ABC PRO ELI API (https://dziennikmz.mz.gov.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://dziennikmz.mz.gov.pl",
  publisher: "DUM_MZ",
  sourceName: "Dziennik Urzędowy Ministra Zdrowia"
});
