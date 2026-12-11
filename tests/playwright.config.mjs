import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./smoke",
  testMatch: /.*\.spec\.mjs/,
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:4173", serviceWorkers: "block", trace: "off", screenshot: "off" },
  webServer: { command: "node smoke/server.mjs", url: "http://127.0.0.1:4173/", reuseExistingServer: false, timeout: 20_000 },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
