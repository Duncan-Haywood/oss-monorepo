// Captures the marketing site's screenshots of the app (test/stills/capture.stills.ts) with the e2e
// server and settings. Run with `pnpm stills`; never part of `pnpm test` or the e2e suite.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
import { STILLS_NOW } from "./test/stills/clock";

// A fixed clock for the server (test/stills/clock.ts), so a re-capture shows the same dates. A server
// already running (E2E_REUSE_SERVER, E2E_BASE_URL) keeps its own clock, and the capture's date check
// then fails rather than committing stills with today's dates in them.
const webServer =
  base.webServer && !Array.isArray(base.webServer)
    ? { ...base.webServer, env: { ...base.webServer.env, E2E_NOW: STILLS_NOW } }
    : base.webServer;

export default defineConfig({
  ...base,
  testDir: "./test/stills",
  testMatch: /.*\.stills\.ts$/,
  outputDir: "./test-results/stills",
  retries: 0,
  webServer,
});
