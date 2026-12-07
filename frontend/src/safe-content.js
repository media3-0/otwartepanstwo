// react-draft-wysiwyg has a known XSS (GHSA for <= 1.15.0, no fixed release):
// the "embedded" toolbar button and link entities accept javascript:/data: URLs,
// which end up in iframe src / anchor href when the article is rendered.
// The embed button is removed from the editor toolbar, and stored content is
// sanitised here before it is turned into an EditorState (old articles too).

const SAFE_URL = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;
const URL_KEYS = ["src", "url", "href"];

const isSafeUrl = value => typeof value === "string" && SAFE_URL.test(value.trim());

const sanitizeRawContent = raw => {
  if (!raw || !raw.entityMap) return raw;
  const entityMap = {};
  Object.keys(raw.entityMap).forEach(key => {
    const entity = raw.entityMap[key];
    const data = Object.assign({}, entity.data);
    URL_KEYS.forEach(k => {
      if (k in data && !isSafeUrl(data[k])) data[k] = "";
    });
    // embeds may only point at https pages
    if (entity.type === "EMBEDDED_LINK" && !/^https:\/\//i.test(data.src || "")) data.src = "";
    entityMap[key] = Object.assign({}, entity, { data });
  });
  return Object.assign({}, raw, { entityMap });
};

// default react-draft-wysiwyg toolbar minus "embedded"
const TOOLBAR_OPTIONS = [
  "inline",
  "blockType",
  "fontSize",
  "fontFamily",
  "list",
  "textAlign",
  "colorPicker",
  "link",
  "emoji",
  "image",
  "remove",
  "history"
];

module.exports = { sanitizeRawContent, isSafeUrl, TOOLBAR_OPTIONS };
