// Dziennik Urzędowy — via the ABC PRO ELI API (https://edziennik.minrol.gov.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://edziennik.minrol.gov.pl",
  publisher: "MINISTRA_ROLNICTWA_I_ROZWOJU_WSI",
  sourceName: "Dziennik Urzędowy Ministra Rolnictwa i Rozwoju Wsi"
});
