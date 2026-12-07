// Dziennik Urzędowy Ministra Aktywów Państwowych (MAP) — via the www.gov.pl
// registers JSON API. Następca dawnego Min. Skarbu Państwa (dziennik.msp.gov.pl
// wyłączony w 2017). Host dziennikurzedowy.map.gov.pl przekierowuje na rejestr
// gov.pl /web/aktywa-panstwowe/du-map (pageId 20457209).
const { createGovPlRegisterCrawler } = require("../gov-pl-registers");

module.exports = createGovPlRegisterCrawler({
  pageId: 20457209,
  sourceName: "Dziennik Urzędowy Ministra Aktywów Państwowych"
});
