// Deep key-case conversion for API payloads (replaces the unmaintained change-case-keys, which pulled in
// old underscore/underscore.string). Same rules as underscore.string's camelize/underscored, applied
// recursively to plain objects and arrays; dates and other non-plain values are left as they are.

const camelize = key =>
  String(key)
    .trim()
    .replace(/[-_\s]+(.)?/g, (match, chr) => (chr ? chr.toUpperCase() : ""));

const underscored = key =>
  String(key)
    .trim()
    .replace(/([a-z\d])([A-Z]+)/g, "$1_$2")
    .replace(/[-\s]+/g, "_")
    .toLowerCase();

const isPlainObject = value => Object.prototype.toString.call(value) === "[object Object]";

const convertKeys = (value, convert) => {
  if (Array.isArray(value)) {
    return value.map(item => convertKeys(item, convert));
  }
  if (isPlainObject(value)) {
    return Object.keys(value).reduce((acc, key) => {
      acc[convert(key)] = convertKeys(value[key], convert);
      return acc;
    }, {});
  }
  return value;
};

module.exports = {
  toClient: value => convertKeys(value, camelize),
  toDB: value => convertKeys(value, underscored)
};
