// DISABLED: edziennik.gios.gov.pl (actbyyearmonth.html) wyłączony — 302 na
// www.gios.gov.pl/pl/, a jedyny link "Elektroniczny Dziennik Urzędowy" zawraca do
// tego martwego hosta. Brak dziennika na gov.pl/web/gios (brak pageId rejestru).
// TODO: jeśli GIOŚ wznowi publikację dziennika — zlokalizować nowe źródło.
const disabled = require("../disabled");

module.exports = disabled("gios: edziennik.gios.gov.pl wyłączony (302 na stronę główną), brak dziennika na gov.pl/web/gios — TODO: nowe źródło gdy wznowią publikację");
