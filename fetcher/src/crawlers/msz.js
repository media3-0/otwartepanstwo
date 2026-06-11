// Dziennik Urzędowy Ministra Spraw Zagranicznych — via the www.gov.pl registers JSON API.
const { createGovPlRegisterCrawler } = require("../gov-pl-registers");

module.exports = createGovPlRegisterCrawler({
  pageId: 20343435,
  sourceName: "Dziennik Urzędowy Ministra Spraw Zagranicznych"
});
