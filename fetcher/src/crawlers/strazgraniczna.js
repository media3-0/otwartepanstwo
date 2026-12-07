// Dziennik Urzędowy — via the ABC PRO ELI API (https://e-dziennik.strazgraniczna.pl).
// Was a Puppeteer scraper of the AngularJS e-dziennik UI.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://e-dziennik.strazgraniczna.pl",
  publisher: "KOMENDA_GLOWNA_STRAZY_GRANICZNEJ",
  sourceName: "Dziennik Urzędowy Komendy Głównej Straży Granicznej"
});
