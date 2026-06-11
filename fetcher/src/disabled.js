// Factory for a crawler that intentionally does nothing — used for sources that
// are currently unreachable, behind a WAF requiring a headless browser, or whose
// publishing ministry was abolished (frozen archive). Keeps every crawler file in
// a known, non-crashing state and documents *why* it is off.
const { EventEmitter } = require("events");
const logger = require("./logger");

module.exports = reason => () => {
  const emitter = new EventEmitter();
  logger.info(`Crawler disabled — ${reason}`);
  process.nextTick(() => emitter.emit("entity", []));
  return emitter;
};
