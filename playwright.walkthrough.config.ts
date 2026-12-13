import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/**
 * The recorded end-to-end walkthrough: npm run test:walkthrough.
 * Same production build and port as the browser tests; slowed down so the recording can be followed.
 */
export default defineConfig({
  ...base,
  testDir: "tests/walkthrough",
  timeout: 240_000,
  workers: 1,
  use: {
    ...base.use,
    viewport: { width: 1280, height: 800 },
    launchOptions: { slowMo: 120 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
});
