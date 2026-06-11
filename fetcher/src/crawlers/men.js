// Dziennik Urzędowy Ministra Edukacji — via the WordPress REST API
// (current journal host; the old e-dziennik.men.gov.pl is a 2012–2017 archive).
const { createWordpressDziennikCrawler } = require("../wordpress-dziennik");

module.exports = createWordpressDziennikCrawler({
  host: "https://e-dziennik-minedu.men.gov.pl",
  sourceName: "Dziennik Urzędowy Ministra Edukacji"
});
