import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for Summit web frontend.
 *
 * The Vite dev server is auto-started (or reused if already running) on
 * port 5173. The FastAPI backend at :8000 is expected to be up via
 * `docker compose up -d` from repo root.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  forbidOnly: !!process.env["CI"],
  retries: 1,
  workers: 1,
  reporter: process.env["CI"] ? "github" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "bun run dev",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 30_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
