import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/studio.spec.mjs",
  workers: 1,
  timeout: 20000,
  use: { baseURL: "http://127.0.0.1:3419", channel: "chrome", headless: true },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3419",
    url: "http://127.0.0.1:3419",
    reuseExistingServer: false,
  },
});
