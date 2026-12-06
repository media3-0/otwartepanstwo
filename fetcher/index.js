const cron = require("node-cron");

const fetcher = require("./src/index");

const IS_DEV = process.env.NODE_ENV === "development";

// Since Node 15 an unhandled rejection kills the process, so one failed run (DB hiccup,
// Mailgun error, ...) would take the scheduler down with it. Log and wait for the next run.
const runFetcher = () =>
  fetcher().catch(err => {
    console.error("Fetcher run failed:", err);
    process.exitCode = 1;
  });

if (IS_DEV) {
  runFetcher();
} else {
  cron.schedule("00 00 */1 * *", runFetcher, { timezone: "Europe/Warsaw" });
}
