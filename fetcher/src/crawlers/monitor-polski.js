// Monitor Polski — via the official Sejm ELI API (api.sejm.gov.pl/eli).
// Was a Puppeteer scraper of monitorpolski.gov.pl (DNN/ASP.NET).
const { createEliSejmCrawler } = require("../eli-sejm");

module.exports = createEliSejmCrawler({
  publisher: "MP",
  sourceName: "Monitor Polski"
});
