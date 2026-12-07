// Dziennik Urzędowy — via the ABC PRO ELI API (https://edziennik.uke.gov.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://edziennik.uke.gov.pl",
  publisher: "URZAD_KOMUNIKACJI_ELEKTRONICZNEJ",
  sourceName: "Dziennik Urzędowy Urzędu Komunikacji Elektronicznej"
});
