// Dziennik Urzędowy GDDKiA — via the ABC PRO ELI API (edziennik.gddkia.gov.pl).
// Old gddkia.gov.pl pages now redirect to gov.pl / the ABC PRO e-dziennik.
const { createAbcProCrawler } = require("../abc-pro");

module.exports = createAbcProCrawler({
  host: "https://edziennik.gddkia.gov.pl",
  publisher: "DU_GDDKIA",
  sourceName: "Dziennik Urzędowy Generalnej Dyrekcji Dróg Krajowych i Autostrad"
});
