import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3130;
const DB_FILE = path.join(__dirname, "e2e", "e2e.db");

// Set unconditionally, so that neither the server nor the specs can ever reach another database.
process.env["DATABASE_URL"] = `file:${DB_FILE}`;

const isCI = Boolean(process.env["CI"]);
// Set to test a running deployment (post-deploy smoke tests): no local server is started, and only
// the @smoke specs run since the others prepare states in the local database.
const externalBaseURL = process.env["E2E_BASE_URL"];

export default defineConfig({
  testDir: "./e2e",
  grep: externalBaseURL ? /@smoke/ : undefined,
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }], ...(isCI ? [["github"] as const] : [])],
  // Above the default 5s: the lobby only refreshes every 1.5s.
  expect: { timeout: 10_000 },
  use: {
    baseURL: externalBaseURL ?? `http://localhost:${PORT}`,
    trace: isCI ? "on-first-retry" : "retain-on-failure",
    screenshot: "only-on-failure",
    // Decorative animations only slow the browsers down.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: externalBaseURL
    ? undefined
    : {
        // Same layout as the Docker image: standalone server plus static files, on a fresh database.
        command: [
          `rm -f "${DB_FILE}"*`,
          "yarn workspace @fabulo/db db:migrate",
          "cp -r .next/static .next/standalone/apps/web/.next/",
          "node .next/standalone/apps/web/server.js",
        ].join(" && "),
        url: `http://localhost:${PORT}/api/health`,
        reuseExistingServer: false,
        env: {
          PORT: String(PORT),
          HOSTNAME: "127.0.0.1",
          LOCAL_MODE_TOKEN_SECRET: "e2e-only-secret",
          FABULO_ADMIN_PASSWORD: "e2e-only-password",
          LOCAL_MODE_SESSION_TTL_MINUTES: "180",
          LOCAL_MODE_ROOM_TTL_MINUTES: "240",
        },
      },
});
