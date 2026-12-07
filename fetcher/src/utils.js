// HTTP helpers shared by all crawlers. Uses undici's fetch (same package as
// the Agent below, so the dispatcher is always compatible).
const { fetch, Agent } = require("undici");

const parseEnvArray = str => str.split(",");

const TIMEOUT_MS = 30000;

// Several government hosts (MON, KNF, ...) sit behind a bot filter that resets
// the connection — or serves an HTML challenge page instead of the document —
// unless the request carries a complete, consistent desktop-browser header set.
// The User-Agent alone is not enough; Accept/Accept-Language/Accept-Encoding
// must be present too.
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const BROWSER_HEADERS = {
  "User-Agent": USER_AGENT,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
  "Accept-Encoding": "gzip, deflate, br"
};

// Some sources serve incomplete certificate chains; the old `request`-based
// code ran with strictSSL: false, so keep accepting them (read-only public data).
const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });

const httpGet = async (uri, headers = {}) => {
  let res;
  try {
    res = await fetch(uri, {
      headers: { ...BROWSER_HEADERS, ...headers },
      dispatcher,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (err) {
    // undici reports every network problem as "fetch failed"; keep the real
    // reason (ENOTFOUND, ECONNRESET, timeout, ...) in the message for the logs
    const cause = err.cause ? err.cause.code || err.cause.message : err.name;
    throw new Error(`GET ${uri} failed: ${cause || err.message}`, { cause: err });
  }
  if (!res.ok) {
    // drain the body so the socket can be reused
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status} for ${uri}`);
  }
  return res;
};

const fetchText = async (uri, headers) => (await httpGet(uri, headers)).text();

const fetchJson = async (uri, headers) => (await httpGet(uri, { Accept: "application/json", ...headers })).json();

// Downloads a binary document as a Buffer.
const fetchBuffer = async (uri, headers) => Buffer.from(await (await httpGet(uri, headers)).arrayBuffer());

// Content-Type headers are unreliable (GUS sends "application/octetstream"),
// so documents are recognised by their signature; the spec allows some junk
// before "%PDF-", hence the search in the first KB.
const isPdf = buf => buf.subarray(0, 1024).includes("%PDF-");

// ABC PRO and Sejm ELI APIs return ISO datetimes ("2026-01-20T13:55:07"),
// while the entity schema only accepts "YYYY-MM-DD" — trim to the date part.
const toIsoDate = value => (value ? String(value).slice(0, 10) : undefined);

const removeEscapesFromString = str => str.replace(/\\"/g, '"');

const formatFromDotToDash = str => str.replace(/\./g, "-");

const formatFromDotToDashReverse = str =>
  str
    .split(".")
    .reverse()
    .join("-");

module.exports = {
  parseEnvArray,
  removeEscapesFromString,
  formatFromDotToDash,
  formatFromDotToDashReverse,
  fetchJson,
  fetchText,
  fetchBuffer,
  isPdf,
  BROWSER_HEADERS,
  toIsoDate,
  USER_AGENT
};
