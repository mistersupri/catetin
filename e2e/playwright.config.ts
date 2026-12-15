import { defineConfig, devices } from '@playwright/test';
import { rmSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(here, '.data');
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const API_PORT = 3101;
const WEB_PORT = 5273;

export default defineConfig({
  testDir: resolve(here, 'tests'),
  outputDir: resolve(here, 'test-results'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: resolve(here, 'playwright-report') }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'off',
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    reducedMotion: 'reduce', // screenshots and clicks never catch an animation mid-way
    ...devices['Pixel 7'],
    deviceScaleFactor: 2,
  },
  projects: [{ name: 'mobile-chromium' }],
  webServer: [
    {
      command: 'pnpm --filter @catetin/api exec tsx src/main.ts',
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
      env: {
        PORT: String(API_PORT),
        HOST: '127.0.0.1',
        DATABASE_FILE: resolve(dataDir, 'e2e.db'),
        MARKET_PROVIDER: 'simulated',
        RECEIPT_PROVIDER: 'simulated',
        GMAIL_PROVIDER: 'simulated',
        TELEGRAM_PROVIDER: 'simulated',
        TELEGRAM_WEBHOOK_SECRET: 'e2e-hook',
        PUBLIC_API_URL: `http://localhost:${WEB_PORT}`, // the dev server proxies /api, so Google's redirect lands in the browser
        WEB_URL: `http://localhost:${WEB_PORT}`,
        AUTH_RATE_LIMIT: '10000',
        JWT_SECRET: 'e2e-secret',
      },
    },
    {
      command: `pnpm --filter @catetin/web exec vite --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      env: { VITE_PROXY_TARGET: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
