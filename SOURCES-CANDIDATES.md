# Kandydaci na nowe źródła dokumentów urzędowych

_Analiza 2026-06-12. Endpointy oznaczone ✅ sprawdzone na żywo w tej sesji._

Legenda kolumny **Pobieranie** — dopasowanie do istniejących modułów w `fetcher/src/`:
- **ELI** = `abc-pro.js` / `eli-sejm.js` (REST JSON `/api/eli/acts`) — najniższy koszt
- **registers** = `gov-pl-registers.js` (gov.pl `/api/data/registers/search?pageId=`)
- **WP** = `wordpress-dziennik.js` (WP REST)
- **HTML** = własny crawler server-rendered + cheerio (jak `gus`/`mon`/`minsro`)
- **JSON** = dedykowane REST API (nowy lekki crawler)
- **REGIONAL** / **BULLETIN** = pasuje do uśpionych schematów `REGIONAL_ENTITY_SCHEMA` / `BULLETIN_ENTITY_SCHEMA` (są już w `schema.js` i `crawlers-regional`/`crawlers-bulletin`)

---

## A. Legislacja krajowa i proces ustawodawczy

| Podmiot | Link | Co zawiera | Pobieranie | Wartość dla aplikacji |
|---|---|---|---|---|
| **Sejm RP — API** ✅ | `api.sejm.gov.pl` | Druki sejmowe, interpelacje i zapytania, głosowania, posiedzenia, stenogramy, kluby, posłowie, procesy legislacyjne | JSON (czyste REST, ten sam ekosystem co ELI) | Połączenie aktu z całą ścieżką legislacyjną; interpelacje i głosowania to materiał, którego nie ma w żadnym dzienniku |
| **Senat RP** | `senat.gov.pl` / API danych | Proces legislacyjny w izbie wyższej, uchwały, posiedzenia | JSON/HTML | Druga połowa procesu ustawodawczego (poprawki Senatu) |
| **RCL — Legislacja** ✅ | `legislacja.rcl.gov.pl` | Projekty ustaw/rozporządzeń **przed** publikacją, konsultacje, OSR, opinie | HTML | „Wczesne ostrzeganie" — akty zanim trafią do Dz.U.; konsultacje publiczne |
| **ISAP / teksty ujednolicone** | `isap.sejm.gov.pl` | Ujednolicone teksty aktów (Dz.U./M.P. mają już surowe) | ELI (api.sejm.gov.pl/eli) | Aktualny stan prawny aktu, nie tylko pierwotne ogłoszenie |

## B. Pozostałe resorty i urzędy centralne (dzienniki urzędowe)

| Podmiot | Link | Co zawiera | Pobieranie | Wartość |
|---|---|---|---|---|
| **Min. Rodziny, Pracy i Polityki Społ.** | `gov.pl/web/rodzina` | Dz.Urz. MRPiPS | registers/HTML (jak inne resorty) | Prawo pracy, świadczenia, polityka społeczna |
| **Min. Nauki i Szkolnictwa Wyższego** | `gov.pl/web/nauka` | Dz.Urz. Ministra Nauki | registers/HTML | Akty dot. uczelni, nauki |
| **KPRM / Dz.Urz. Min.-Członka RM** | `gov.pl/web/premier` | Zarządzenia Prezesa RM | registers/HTML | Akty centrum rządu |
| **NFZ — Zarządzenia Prezesa** ✅ | `nfz.gov.pl/zarzadzenia-prezesa/` | Zarządzenia i komunikaty Prezesa NFZ | HTML | Reguły finansowania świadczeń zdrowotnych — bardzo praktyczne |
| **URE — Urząd Regulacji Energetyki** | `ure.gov.pl` + Biuletyn URE | Taryfy, koncesje, decyzje | HTML/ELI | Ceny energii, koncesje — wysoki interes publiczny |
| **UTK — transport kolejowy** | `utk.gov.pl` | Dz.Urz. Prezesa UTK, decyzje | ELI/HTML | Regulacja kolei |
| **GUNB / GUGiK** | `gunb.gov.pl`, `gugik.gov.pl` | Dz.Urz. (budownictwo, geodezja) | HTML | Prawo budowlane, geodezja |
| **PAA — atomistyka, GIS — sanepid, GIF — farmacja** | odpowiednie BIP-y | Dz.Urz. inspekcji | HTML | Bezpieczeństwo, zdrowie publiczne |
| **ZUS / KRUS** | `zus.pl`, `krus.gov.pl` | Interpretacje, komunikaty, Dz.Urz. | HTML | Ubezpieczenia społeczne — masowy odbiorca |
| **NBP — uchwały RPP** | `nbp.pl` | Uchwały RPP, komunikaty, kursy | HTML/JSON (NBP ma API kursów) | Stopy procentowe, polityka pieniężna |

> Uwaga: wiele tych urzędów publikuje przez **ABC PRO ELI** (ten sam `/api/eli/acts` co CBA/KNF/UKE) albo gov.pl registers — dla nich koszt = 1 plik jak `cba.js`/`cp.js`.

## C. Organy kontroli i ochrony prawa

| Podmiot | Link | Co zawiera | Pobieranie | Wartość |
|---|---|---|---|---|
| **NIK** ✅ | `nik.gov.pl/kontrole/` | Raporty i wystąpienia pokontrolne | HTML | Nieprawidłowości w instytucjach — materiał śledczy/dziennikarski |
| **RPO — Rzecznik Praw Obywatelskich** | `bip.brpo.gov.pl` | Wystąpienia generalne, interwencje | HTML | Systemowe problemy praw obywatela |
| **UODO** ✅ | `uodo.gov.pl` | Decyzje, administracyjne kary pieniężne (RODO) | HTML | Precedensy RODO, kary — duże zainteresowanie |
| **PKW** | `pkw.gov.pl` | Obwieszczenia, wyniki wyborów, sprawozdania finansowe partii | HTML | Finansowanie polityki, wyniki — transparentność |
| **KRRiT** | `krrit.gov.pl` | Decyzje koncesyjne, uchwały | HTML | Rynek mediów |

## D. Orzecznictwo (sądy i trybunały)

| Podmiot | Link | Co zawiera | Pobieranie | Wartość |
|---|---|---|---|---|
| **CBOSA — NSA + WSA** ✅ | `orzeczenia.nsa.gov.pl` | Orzeczenia sądów administracyjnych, stabilne sygnatury | HTML (listing + treść) | Jak urząd przegrywa/wygrywa z obywatelem — ogromna wartość |
| **Portal Orzeczeń Sądów Powszechnych** ✅ | `orzeczenia.ms.gov.pl` | Wyroki sądów rejonowych/okręgowych/apelacyjnych | HTML | Orzecznictwo powszechne (anonimizowane) |
| **Sąd Najwyższy** | `sn.pl` (Supremo) | Orzeczenia SN, uchwały | HTML | Linia orzecznicza |
| **Trybunał Konstytucyjny** | `ipo.trybunal.gov.pl` | Wyroki, postanowienia, sygnatury | HTML/JSON | Konstytucyjność przepisów |

## E. Samorząd i akty lokalne (JST) — największy niewykorzystany obszar

| Podmiot | Link | Co zawiera | Pobieranie | Wartość |
|---|---|---|---|---|
| **16× Dziennik Urzędowy Województwa** | `edziennik.<woj>.uw.gov.pl` / `dziennik.<woj>` | Uchwały rad gmin/powiatów/sejmików, akty wojewody, plany zagospodarowania, podatki lokalne, budżety | **ELI** (część województw na ABC PRO `/api/eli/acts`) lub HTML → **REGIONAL** | Akty najbliższe obywatelowi: podatek od nieruchomości, MPZP, opłaty, statuty — to tu „dzieje się" lokalnie |
| **RIO — Regionalne Izby Obrachunkowe** | `rio.gov.pl` + 16 izb | Uchwały budżetowe JST, opinie o gospodarce finansowej | HTML | Finanse samorządów, deficyty, opinie negatywne |
| **BIP-y JST (e-sesja)** | systemy `eSesja`, `Rada.gov` | Uchwały i zarządzenia gmin w czasie rzeczywistym | JSON/HTML (część ma API) | Pełne pokrycie uchwał lokalnych (rozproszone, ale skalowalne) |

> Repo ma już `REGIONAL_ENTITY_SCHEMA` (z polami `publisher`, `keywords`) i katalog `crawlers-regional` — dzienniki wojewódzkie pasują wprost, wystarczy je odkomentować/zmigrować z Puppeteera.

## F. Rejestry gospodarcze i zamówienia publiczne

| Podmiot | Link | Co zawiera | Pobieranie | Wartość |
|---|---|---|---|---|
| **MSiG — Monitor Sądowy i Gospodarczy** ✅ | `imsig.pl` / `ems.ms.gov.pl` | Ogłoszenia: upadłości, restrukturyzacje, wpisy KRS | HTML | Upadłości firm, zmiany w spółkach — wysoki interes gospodarczy |
| **BZP — Biuletyn Zamówień Publicznych** | `ezamowienia.gov.pl` | Ogłoszenia o zamówieniach publicznych | JSON/HTML → **BULLETIN** | Na co wydają publiczne pieniądze (schemat `bulletin` już istnieje!) |
| **TED — zamówienia UE** | `ted.europa.eu` | Przetargi powyżej progów UE | JSON API | Duże przetargi, kontekst europejski |
| **CEIDG / KRS API** | `dane.biznes.gov.pl` | Działalność gospodarcza, rejestr przedsiębiorców | JSON API | Powiązanie podmiotów z aktami |

## G. Dane i statystyka (open data)

| Podmiot | Link | Co zawiera | Pobieranie | Wartość |
|---|---|---|---|---|
| **dane.gov.pl** ✅ | `api.dane.gov.pl/1.4` | Portal otwartych danych — tysiące zbiorów (budżety, rejestry, sprawozdania) | JSON:API (`application/vnd.api+json`) | Metadane i linki do oficjalnych zbiorów; łatwy, ustandaryzowany |
| **GUS — Bank Danych Lokalnych** | `bdl.stat.gov.pl/api` | Statystyka lokalna i krajowa | JSON API | Kontekst liczbowy do aktów (demografia, finanse JST) |

---

## Rekomendowana kolejność (koszt → wartość)

**Szybkie wygrane (pasują do istniejących modułów, ~1 plik):**
1. **Sejm API** — czysty JSON, ogromna wartość (interpelacje, głosowania, druki).
2. **Pozostałe resorty/urzędy na ABC PRO ELI** (URE, UTK, MNiSW, MRPiPS, GUNB…) — wzór `cba.js`.
3. **NFZ — zarządzenia Prezesa** — prosty HTML, bardzo praktyczne.

**Średni koszt, duża wartość:**
4. **Dzienniki Urzędowe Województw (16)** przez `REGIONAL` — akty lokalne, największy niezagospodarowany obszar.
5. **CBOSA (NSA/WSA)** i **orzeczenia.ms.gov.pl** — orzecznictwo.
6. **UODO** (kary RODO), **NIK** (raporty pokontrolne) — materiał o wysokim zainteresowaniu.

**Większe projekty:**
7. **BZP/TED** (zamówienia) przez `BULLETIN` — osobny typ treści.
8. **MSiG** (upadłości/KRS), **dane.gov.pl** — rejestry i dane.
9. **RCL** (legislacja przed publikacją) — wymaga scrapowania, ale unikalne.

> Wspólny mianownik: dużą część polskiej administracji obsługują **ABC PRO ELI** i **gov.pl registers** — te integracje są tanie. Orzecznictwo i samorząd lokalny to większy, ale najcenniejszy obszar dla użytkownika.
