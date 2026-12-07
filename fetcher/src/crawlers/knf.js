// Dziennik Urzędowy — via the ABC PRO ELI API (https://dziennikurzedowy.knf.gov.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://dziennikurzedowy.knf.gov.pl",
  publisher: "DU_KNF",
  sourceName: "Dziennik Urzędowy Komisji Nadzoru Finansowego"
});
