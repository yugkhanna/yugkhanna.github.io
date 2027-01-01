import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: "http://127.0.0.1:4173", trace: "on-first-retry" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: [
    {
      command: "uv run uvicorn app.main:app --port 8000",
      cwd: "../backend",
      env: {
        CONTENT_DIR: "tests/fixtures",
        SHOW_PLACEHOLDERS: "",
        FEATURE_AGENT: "1",
        FEATURE_CALL_PREP: "1",
      },
      url: "http://127.0.0.1:8000/api/health",
    },
    {
      command:
        "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
      cwd: "../frontend",
      url: "http://127.0.0.1:4173",
    },
  ],
});
