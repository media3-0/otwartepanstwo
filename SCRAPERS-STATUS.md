# Status scraperów otwartepaństwo — notatka robocza

_Stan na 2026-12-07. Plik roboczy do kontynuacji w terminalu._

> **Aktualizacja 2026-12-07:**
> - `eur-lex`: daily-view EUR-Lex chowa się za AWS WAF (HTTP 202 + JS challenge
>   dla każdego klienta nie-przeglądarkowego). Crawler przepisany na oficjalny
>   endpoint Cellar SPARQL Urzędu Publikacji UE (`publications.europa.eu/webapi/rdf/sparql`);
>   PDF/A po polsku też z Cellar.
> - `mpit`: `dziennikurzedowy.mrit.gov.pl` przekierowuje na zamknięty rejestr gov.pl
>   „DU MRiT od 2021 do 2025 r.” → `gov-pl-registers` z `pageId=20466762`.
>   Od 2026 akty resortu idą do DU Ministra Finansów i Gospodarki (`mfgov-1`).
> - `minsro`: serwis MKiŚ jest teraz statycznym eksportem z linkami względnymi
>   (`../…/index.html`) → linki rozwiązywane przez `new URL(href, strona)`.
> - `mon`: działa po przejściu fetchera na `fetch` z pełnym zestawem nagłówków
>   przeglądarki (filtr antybotowy zrywał połączenia albo podawał stronę-wyzwanie).

> **Sesja 2026-06-11 (kontynuacja):** naprawiono `eur-lex` (daily-view L+C), wyłączono
> `gios` i `uprp` (brak prostego źródła; zejście z Puppeteera), posprzątano helpery
> Puppeteer w `utils.js`, wskrzeszono 5 resortów: `msp`→MAP (rejestr gov.pl),
> `msport` (HTML gov.pl), `miir`→MFiPR, `mpit`→MRiT, `minsro`→MKiŚ (własne hosty
> `dziennikurzedowy.*.gov.pl`). `mkidn` i `mr` pozostają wyłączone (powody niżej).
> Wszystkie zmiany przetestowane end-to-end na żywym ruchu (patrz checklist §5).

Kontekst: 40 crawlerów w `fetcher/src/crawlers/` zostało przepisanych ze starych
scraperów Puppeteer na lekkie podejścia API/HTML. Wspólne mechanizmy żyją w
`fetcher/src/`:

| Moduł | Mechanizm | Crawlery używające |
|---|---|---|
| `abc-pro.js` | ABC PRO ELI REST API (`{host}/api/eli/acts`) | cba, gddkia, knf, minrol, mswia, mz, policja, strazgraniczna, uke |
| `eli-sejm.js` | Sejm ELI API (`api.sejm.gov.pl/eli`) | dziennik-ustaw (DU), monitor-polski (MP) |
| `gov-pl-registers.js` | gov.pl registers JSON (`/api/data/registers/search?pageId=`) | cp, mfgov-1, mi, minspraw, msz, **mpit** (MRiT 2021–2025) |
| `wordpress-dziennik.js` | WP REST (`/wp-json/wp/v2/dziennik`) | men |
| (własny HTML) | server-rendered + cheerio | abw, gdos, gus, gitd, mon, dziennik-ustaw-na-uchodzctwie, **msport** (gov.pl), **miir** (MFiPR), **minsro** (MKiŚ) |
| Cellar SPARQL | `publications.europa.eu/webapi/rdf/sparql` | **eur-lex** (Dz.U. UE L+C) |
| `disabled.js` | celowo wyłączone (z powodem) | gios, uprp, mkidn, mr, mfgov-2, mgm, nbp, ppiop, ulc, uokik |

> ✅ **Puppeteer usunięty z `crawlers/`** — `gios` i `uprp` wyłączone, helpery
> `simpleDOMListParser`/`simpleDOMGet` skasowane z `utils.js`.
> ⚠️ **`puppeteer` ZOSTAJE w `fetcher/package.json`** — wciąż wymagają go
> `src/bulletin-crawler.js` i `src/regional-crawler.js` (uśpione: w `index.js`
> `processBulltin`/`processRegionalCrawlers` są zakomentowane, ale pliki importują
> puppeteer na górze). Usunięcie depa wywróciłoby ten kod, gdyby go odkomentować.
> Żeby zdjąć depa: najpierw zmigrować/skasować te dwa pliki.

> ⚠️ **Repo jest niezacommitowane** — `git status` pokazuje ~13 zmodyfikowanych
> crawlerów i nowe pliki (`abc-pro.js`, `eli-sejm.js`, `gov-pl-registers.js`,
> `wordpress-dziennik.js`, `disabled.js`). Warto zrobić commit przed dalszą pracą.

---

## 1. Rzeczy do POPRAWY (priorytet)

### 1.1 `eur-lex.js` — ✅ ZROBIONE (od 2026-12 Cellar SPARQL; daily-view za AWS WAF)
- `crawl()` używa `FEEDS` (linia 12), `SOURCE_NAME` (33) i `MAX` (42), **których
  nikt nie definiuje** → `ReferenceError: FEEDS is not defined` natychmiast po starcie.
  Stałe zostały zgubione przy przepisywaniu (HEAD miał jeszcze wersję Puppeteer).
- **Ale samo dodanie stałych nie wystarczy:** stare feedy RSS `display-feed.rss?myRssId=221`
  (seria C) i `222` (seria L) są **martwe** — zwracają
  `"The RSS feed doesn't exist or is no longer valid."`
- EUR-Lex od X 2023 publikuje Dz.U. UE akt-po-akcie, a serwis oddaje **HTTP 202**
  dla klientów nie-przeglądarkowych (utrudnia scraping).
- **Decyzja do podjęcia:**
  - (a) znaleźć działające źródło, kandydaci do sprawdzenia:
    - Cellar SPARQL: `http://publications.europa.eu/webapi/rdf/sparql`
    - daily-view: `https://eur-lex.europa.eu/oj/daily-view/L-series/default.html?locale=pl`
    - wzorzec PDF po CELEX: `https://eur-lex.europa.eu/legal-content/PL/TXT/PDF/?uri=CELEX:<id>`
  - (b) jeśli nic prostego nie zadziała → **`disabled("eur-lex: feedy RSS 221/222 martwe, ...")`**
    (crashujący crawler jest gorszy niż czysto wyłączony).

### 1.2 `gios.js` — ✅ ZROBIONE (`disabled()`; zdjęte z Puppeteera)
- Stary host `edziennik.gios.gov.pl` **przekierowuje na `www.gios.gov.pl/pl/`**;
  `actbyyearmonth.html` już nie istnieje → crawler nic nie znajduje.
- Nadal używa Puppeteera.
- **TODO:** znaleźć obecną lokalizację Dz.Urz. GIOŚ (gov.pl? rejestr? połączony z innym organem?).
  Próby `gov.pl/web/gios/dziennik-urzedowy` i `gios.gov.pl/pl/dziennik-urzedowy` → 404.
  Jeśli niedostępne → `disabled(...)`.

### 1.3 `uprp.js` — ✅ ZROBIONE (`disabled()`; zdjęte z Puppeteera)
- `www.uprp.pl` → **000** (host nie odpowiada). UPRP przeniosło się na **`uprp.gov.pl`**.
- UPRP publikuje **WUP** (Wiadomości UP) i **BUP** (Biuletyn UP), nie klasyczny „dziennik".
- `uprp.gov.pl/pl/dzienniki-urzedowe` → 404 (trzeba znaleźć właściwą ścieżkę).
- Nadal Puppeteer. **TODO:** zlokalizować listing na uprp.gov.pl lub `disabled(...)`.

### 1.4 Sprzątanie po Puppeteer — ✅ CZĘŚCIOWO
- `gios.js`/`uprp.js` to ostatnie dwa **w `crawlers/`** — wyłączone.
- `simpleDOMListParser`/`simpleDOMGet` (+ import `cheerio`) usunięte z `utils.js`. ✅
- **`puppeteer` ZOSTAJE w `package.json`** — wbrew pierwotnej notatce NIE były to ostatnie
  użycia: `src/bulletin-crawler.js` i `src/regional-crawler.js` nadal go importują
  (są uśpione — `processBulltin`/`processRegionalCrawlers` zakomentowane w `index.js`,
  ale `require("puppeteer")` na górze plików zostaje). Usunięcie depa wymaga najpierw
  migracji/skasowania tych dwóch plików.

---

## 2. NOWE ŹRÓDŁA do scraperów

### 2.1 Wskrzeszenie „disabled" przez gov.pl registers (największy zwrot)
Wiele wyłączonych resortów publikuje dziś dziennik jako **rejestr na gov.pl** —
ten sam mechanizm co `cp`/`mfgov-1`/`mi`. Dodanie = skopiowanie `cp.js` i podmiana
`pageId` + `sourceName`.

**Jak znaleźć pageId** (zweryfikowane na cyfryzacji = 20423896):
```bash
curl -sk -L "<URL_strony_dziennika>" -H "User-Agent: Mozilla/5.0" \
  | grep -io '"pageId":[0-9]\{5,\}'
# potem sprawdź, czy API zwraca dane:
curl -sk "https://www.gov.pl/api/data/registers/search?pageId=<ID>" | head -c 400
```

⚠️ **UWAGA z tej sesji:** zgadywane slugi (`/web/kultura/dziennik-urzedowy-...`,
`/web/klimat/...`, `/web/rozwoj-technologia/dziennik-urzedowy`, itd.) zwróciły
`NO_PAGEID` — strony istnieją (200), ale albo slug jest inny, albo pageId nie jest
w pierwszym HTML-u. **Trzeba wejść w menu „Dziennik urzędowy" danego resortu i wziąć
właściwą podstronę rejestru**, dopiero z niej `pageId`.

Stan resortów z poprzedniego TODO (zweryfikowane tej sesji — **większość NIE jest
rejestrem gov.pl**, lecz dedykowanym hostem `dziennikurzedowy.*.gov.pl`):

| Crawler | Następca | Realne źródło (zweryfikowane) | Status |
|---|---|---|---|
| `msp` | MAP | rejestr gov.pl `pageId=20457209` (`/web/aktywa-panstwowe/du-map`) | ✅ działa |
| `msport` | MSiT | HTML gov.pl `/web/sport/dzienniki-urzedowe` (podstrony roczne) | ✅ działa |
| `miir` | MFiPR | `dziennikurzedowy.mfipr.gov.pl` (HTML, `/YYYY/`, `/media/*.pdf`) | ✅ działa |
| `mpit` | MRiT | rejestr gov.pl `pageId=20466762` (`/web/rozwoj-technologia/du-mrit`, archiwum 2021–2025; dawny WordPress przekierowuje tutaj) | ✅ działa |
| `mr` | (MRiT) | jak `mpit` — zostawione `disabled()`, by nie dublować | ⏸ wyłączone |
| `minsro` | MKiŚ | `dziennikurzedowy.mos.gov.pl` (rok→kwartał→akt→PDF `fileadmin/`, linki względne `…/index.html`) | ✅ działa |
| `mkidn` | MKiDN | `bip.mkidn.gov.pl` (HTTP 000), brak rejestru gov.pl | ❌ martwe, `disabled()` |

Pozostali kandydaci (niesprawdzeni — z portalu `dziennikiurzedowe.gov.pl`):
Min. Rodziny/Pracy, Min. Nauki i Szkolnictwa Wyższego, KPRM / Dz.Urz. Ministra-Członka RM.

### 2.2 Zupełnie nowe źródła (poza dziennikami resortowymi)
Zweryfikowane jako żywe (HTTP 200) w tej sesji:
- **NFZ — Zarządzenia Prezesa NFZ**: `https://www.nfz.gov.pl/zarzadzenia-prezesa/` (200).
  Do zbadania: czy jest JSON/paginacja i wzorzec PDF.
- **NSA — CBOSA (orzecznictwo sądów adm.)**: `https://orzeczenia.nsa.gov.pl/cbo/query` (200).
  Do zbadania: API/stabilny listing + linki do treści.

Do rozważenia (niesprawdzone w tej sesji):
- **Sejm/Senat API** (`api.sejm.gov.pl`) — druki, interpelacje, głosowania, stenogramy,
  posiedzenia. Ten sam ekosystem co ELI, czyste JSON. Duży potencjał.
- **NIK** — wystąpienia/raporty pokontrolne (`nik.gov.pl`).
- **RPO** — wystąpienia (`bip.brpo.gov.pl`).
- **UODO** — decyzje (`uodo.gov.pl`).
- **PKW** — obwieszczenia/wyniki (`pkw.gov.pl`).
- **RCL** — projekty aktów / legislacja (`legislacja.rcl.gov.pl`).
- **KGPSP** — Dz.Urz. Komendanta Głównego PSP.
- **TK / SN** — orzecznictwo Trybunału Konstytucyjnego / Sądu Najwyższego.

> Uwaga: **Sejm ELI API zwraca tylko DU i MP** (sprawdzone: `GET api.sejm.gov.pl/eli/acts`
> → 2 wydawcy). Innych resortów stamtąd NIE da się pobrać.

---

## 3. Wynik health-check URL (`../check_urls.sh`, 2026-06-11)

**Martwe hosty (HTTP 000):**
`mgm.gov.pl`, `bip.mkidn.gov.pl`, `dziennik.msp.gov.pl`,
`e-dziennik.msport.gov.pl`, `edziennik.ulc.gov.pl`, `www.uprp.pl`
→ wszystkie już oznaczone jako `disabled` z wyjątkiem `uprp` (patrz 1.3).

**Istotne redirecty:** `edziennik.gios.gov.pl` → `gios.gov.pl` (patrz 1.2),
`gddkia.gov.pl` → `gov.pl/web/gddkia`, większość `e-dziennik.*` resortów →
strony rejestrów na gov.pl.

---

## 4. Jak testować lokalnie / dodać crawler

**Test pojedynczego crawlera (dev):** w `fetcher/src/index.js` selekcja idzie przez
`process.env.DEV_CRAWLERS` (lista nazw plików po przecinku), a zakres ograniczają
`CRAWLER_MAX_YEARS` i `CRAWLER_MAX_PER_YEAR`. Np.:
```
DEV_CRAWLERS=eur-lex.js CRAWLER_MAX_PER_YEAR=5 NODE_ENV=development ...
```
(uruchomienie pełnego fetchera wymaga bazy — patrz `docker/` i `scripts/`).

**Dodanie źródła = zwykle 1 plik:**
- rejestr gov.pl → skopiuj `cp.js`, podmień `pageId` + `sourceName`
- ABC PRO ELI → skopiuj `cba.js`, podmień `host` + `publisher` + `sourceName`
- WordPress → wzór `men.js`
- Front **nie wymaga zmian** — źródła/typy pobiera dynamicznie z API.

---

## 5. Skrócona lista TODO (do odhaczania w terminalu)

- [x] **eur-lex.js**: naprawione — daily-view L+C (`/oj/daily-view/{L,C}-series/default.html?locale=pl`),
      PDF po `OJ:` (`/legal-content/PL/TXT/PDF/?uri=OJ:L_...`). Test e2e: 6 aktów (3L+3C), 0 invalid.
      Uwaga: EUR-Lex potrafi oddać HTTP 202 przy zimnym żądaniu (raz na starcie wyszło 0 aktów,
      kolejne biegi 6/6) — nieszkodliwe, retry przy następnym przebiegu.
- [x] **gios.js**: `disabled()` — `edziennik.gios.gov.pl` 302→strona główna; jedyny link
      "Elektroniczny Dziennik Urzędowy" zawraca do martwego hosta; brak rejestru na `gov.pl/web/gios`.
- [x] **uprp.js**: `disabled()` — `www.uprp.pl` martwy (000); dziennik na
      `uprp.gov.pl/pl/publikacje/dziennik-urzedowy-uprp` renderowany JS-em (Drupal, JSON:API 404,
      brak server-side listingu). Bez headless się nie da → wyłączone (zgodnie z celem zejścia z Puppeteera).
- [x] po migracji gios/uprp: usunięto `simpleDOMListParser`/`simpleDOMGet` (+ niepotrzebny import
      `cheerio`) z `utils.js`. **Dep `puppeteer` ZOSTAJE** — wciąż używany przez uśpione
      `bulletin-crawler.js`/`regional-crawler.js` (patrz nota przy tabeli modułów).
- [x] wskrzeszone resorty (test e2e na żywym ruchu, 0 invalid):
  - [x] **MAP (msp)** — rejestr gov.pl `pageId=20457209` (`/web/aktywa-panstwowe/du-map`); 3 akty.
  - [x] **MSport (msport)** — HTML gov.pl `/web/sport/dzienniki-urzedowe` (podstrony roczne, `/attachment/`); 3 akty.
  - [x] **MFiPR (miir)** — `dziennikurzedowy.mfipr.gov.pl` (podstrony roczne `/YYYY/`, tabela + `/media/*.pdf`); 3 akty.
  - [x] **MRiT (mpit)** — `dziennikurzedowy.mrit.gov.pl` (WordPress, `/YYYY-2/`, `download-attachments`); 3 akty.
        `mr.js` zostawione `disabled()` — to samo źródło MRiT, żeby nie dublować.
  - [x] **MKiŚ (minsro)** — `dziennikurzedowy.mos.gov.pl` (rok → kwartał → strona aktu → PDF `fileadmin/`); 4 akty.
  - [ ] **MKiDN (mkidn)** — NADAL `disabled()`: jedyny adres z portalu `dziennikiurzedowe.gov.pl`
        to `bip.mkidn.gov.pl` (HTTP 000), brak rejestru na `gov.pl/web/kultura`. TODO: gdy wróci źródło.
- [ ] dodać nowe: NFZ (zarządzenia Prezesa), NSA/CBOSA, Sejm/Senat API
- [ ] commit niezacommitowanej pracy (40 crawlerów + moduły wspólne)

> 💡 **Przydatne odkrycie tej sesji:** centralny portal
> `https://dziennikiurzedowe.gov.pl/dzienniki-ministerstw.html` linkuje aktualne
> lokalizacje dzienników wszystkich resortów — punkt startowy przy kolejnych wskrzeszeniach.
> Większość resortów NIE używa rejestrów gov.pl, lecz dedykowanych hostów
> `dziennikurzedowy.*.gov.pl` (różne platformy: IIS, WordPress, custom).
