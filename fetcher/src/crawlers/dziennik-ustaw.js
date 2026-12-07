// Dziennik Ustaw — via the official Sejm ELI API (api.sejm.gov.pl/eli).
// Was a Puppeteer scraper of dziennikustaw.gov.pl (DNN/ASP.NET).
const { createEliSejmCrawler } = require("../eli-sejm");

module.exports = createEliSejmCrawler({
  publisher: "DU",
  sourceName: "Dziennik Ustaw Rzeczypospolitej Polskiej"
});
