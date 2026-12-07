// Dziennik Urzędowy Ministra Cyfryzacji — via the www.gov.pl registers JSON API.
const { createGovPlRegisterCrawler } = require("../gov-pl-registers");

module.exports = createGovPlRegisterCrawler({
  pageId: 20423896,
  sourceName: "Dziennik Urzędowy Ministra Cyfryzacji"
});
