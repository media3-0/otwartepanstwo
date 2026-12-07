// Dziennik Urzędowy Ministra Infrastruktury — via the www.gov.pl registers JSON API.
const { createGovPlRegisterCrawler } = require("../gov-pl-registers");

module.exports = createGovPlRegisterCrawler({
  pageId: 20467562,
  sourceName: "Dziennik Urzędowy Ministra Infrastruktury"
});
