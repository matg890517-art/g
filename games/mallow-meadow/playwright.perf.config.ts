import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Uses an installed Chrome when present (CHROME_PATH or /usr/bin/google-chrome), otherwise Playwright's Chromium.
const chrome = process.env.CHROME_PATH ?? (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);

export default defineConfig({
  testDir: "tests/perf",
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173/",
    launchOptions: { executablePath: chrome, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  // Tests the production build (the same files as the upload zip) served locally with the SDK's test mode.
  webServer: { command: "npx vite build && node tools/postbuild.mjs && npx vite preview --port 4173 --strictPort", port: 4173, reuseExistingServer: true, timeout: 180_000 },
});
