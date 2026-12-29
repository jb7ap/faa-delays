import { defineConfig, devices } from "@playwright/test";

// Separate ports from `npm run dev`, so tests never hit live FAA data.
const API_PORT = 3101;
const UI_PORT = 5174;
// --bypass-lock lets the tests run while `npm run dev` is open.
const UI_URL = `http://localhost:${UI_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: UI_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: "node e2e/fixtureServer.js", env: { PORT: String(API_PORT) }, url: `http://localhost:${API_PORT}/api/health` },
    { command: `npx vite --port ${UI_PORT} --strictPort --bypass-lock`, env: { API_URL: `http://localhost:${API_PORT}` }, url: UI_URL },
  ],
});
