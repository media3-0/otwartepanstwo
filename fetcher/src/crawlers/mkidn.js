// DISABLED: jedyny wskazany przez portal dziennikiurzedowe.gov.pl adres dziennika
// MKiDN to bip.mkidn.gov.pl, który nie odpowiada (HTTP 000). Brak rejestru na
// gov.pl (/web/kultura/dziennik-urzedowy i /du-mkidn → 301 na stronę główną),
// brak hosta dziennikurzedowy.mkidn/kultura.gov.pl (000).
// TODO: podpiąć, gdy MKiDN udostępni działające źródło.
const disabled = require("../disabled");

module.exports = disabled("mkidn: bip.mkidn.gov.pl nie odpowiada (000), brak rejestru na gov.pl/web/kultura — TODO: działające źródło dziennika MKiDN");
