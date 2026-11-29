import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const SUPABASE_PORT = 4174;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Locally 1 worker by default: HTTP-inspecting antivirus (e.g. Avast Web Shield) can stall loopback requests
  // coming from several Chromium processes at once. Override with PW_WORKERS=4.
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : process.env.CI ? 2 : 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'on-first-retry',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  },
  projects: [
    { name: 'desktop', testIgnore: /supabase\//, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
    // iPhone viewport rendered with Chromium (same layout rules, no WebKit dependency in CI).
    { name: 'mobile', testIgnore: /supabase\//, use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
    // Supabase build with the real supabase-js client; the tests answer its requests (nothing leaves the machine).
    { name: 'supabase', testMatch: /supabase\/.*\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${SUPABASE_PORT}` } },
  ],
  webServer: [
    {
      // Demo mode: no Supabase keys => local seeded repository, deterministic data.
      command: `npx vite build --mode e2e && node scripts/serve-dist.mjs ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      // Never reuse: a stale server on the port would silently serve an old build.
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      // Variables of the process win over .env files (.env.e2e forces the demo mode).
      command: `npx vite build --mode e2e --outDir dist-e2e-supabase && node scripts/serve-dist.mjs ${SUPABASE_PORT} dist-e2e-supabase`,
      env: { VITE_SUPABASE_URL: 'https://e2e.supabase.co', VITE_SUPABASE_ANON_KEY: 'e2e-anon-key', VITE_FORCE_DEMO: 'false' },
      url: `http://127.0.0.1:${SUPABASE_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
