import { defineConfig, devices } from "@playwright/test";

// Writes the README's step-by-step pictures to docs/images. Run: npm run readme:images
const PORT = 3200;

export default defineConfig({
  testDir: "tests/readme",
  timeout: 120_000,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
  },
});
