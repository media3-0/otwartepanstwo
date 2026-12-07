// Dziennik Urzędowy — via the ABC PRO ELI API (https://edziennik.mswia.gov.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://edziennik.mswia.gov.pl",
  publisher: "MINISTRA_SPRAW_WEWNETRZNYCH_I_ADMINISTRACJI",
  sourceName: "Dziennik Urzędowy Ministra Spraw Wewnętrznych i Administracji"
});
