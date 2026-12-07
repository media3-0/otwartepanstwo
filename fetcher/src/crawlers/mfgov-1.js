// Dziennik Urzędowy Ministra Finansów — via the www.gov.pl registers JSON API.
const { createGovPlRegisterCrawler } = require("../gov-pl-registers");

module.exports = createGovPlRegisterCrawler({
  pageId: 20389907,
  sourceName: "Dziennik Urzędowy Ministra Finansów"
});
