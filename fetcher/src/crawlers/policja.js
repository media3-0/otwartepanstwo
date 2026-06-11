// Dziennik Urzędowy — via the ABC PRO ELI API (https://edziennik.policja.gov.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://edziennik.policja.gov.pl",
  publisher: "DU_KGP",
  sourceName: "Dziennik Urzędowy Komendy Głównej Policji"
});
