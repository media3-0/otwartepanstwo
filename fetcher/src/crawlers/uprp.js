// DISABLED: stary host www.uprp.pl nie odpowiada (000). UPRP przeniosło się na
// uprp.gov.pl (Drupal); dziennik żyje pod
//   https://uprp.gov.pl/pl/publikacje/dziennik-urzedowy-uprp
// ale strona renderuje listę aktów po stronie klienta — w surowym HTML jest tylko
// nawigacja, JSON:API jest wyłączone (/jsonapi → 404), brak server-rendered listingu
// i feedu. Pobranie wymagałoby headless browsera, a celem było zejście z Puppeteera.
// TODO: jeśli pojawi się API/RSS dziennika UPRP — podpiąć je tutaj.
const disabled = require("../disabled");

module.exports = disabled("uprp: www.uprp.pl martwy; dziennik na uprp.gov.pl/pl/publikacje/dziennik-urzedowy-uprp renderowany JS-em (brak server-side listingu, JSON:API 404) — TODO: API/RSS gdy się pojawi");
