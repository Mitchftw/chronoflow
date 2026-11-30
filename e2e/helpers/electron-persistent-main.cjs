// Playwright Electron entry point that lets several launches share one
// isolated userData directory. The real main module still runs with
// IS_TEST=true and creates its own throwaway mkdtemp path first; this wrapper
// then overrides it with the directory the test picked, before app readiness,
// so a relaunch reads the same SQLite settings and database.
//
// Use only from e2e tests. Without CF_E2E_USER_DATA it behaves exactly like
// loading dist/electron/main.js directly.
const path = require("node:path");
const { app } = require("electron");

const userData = process.env["CF_E2E_USER_DATA"];
require(path.resolve(__dirname, "../../dist/electron/main.js"));

if (userData) {
  app.setPath("userData", userData);
}
