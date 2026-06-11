const rp = require("request-promise");

const parseEnvArray = str => str.split(",");

// Many gov.pl / e-dziennik backends (KNF, MON, ...) reject non-browser UAs
// outright (connection reset), so all requests identify as a desktop browser.
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const fetchJson = uri =>
  rp({
    uri,
    strictSSL: false,
    json: true,
    timeout: 30000,
    headers: { "User-Agent": USER_AGENT }
  });

const fetchText = uri =>
  rp({
    uri,
    strictSSL: false,
    timeout: 30000,
    headers: { "User-Agent": USER_AGENT }
  });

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
  toIsoDate,
  USER_AGENT
};
