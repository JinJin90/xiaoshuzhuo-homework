import { existsSync } from 'node:fs';

import { defineConfig } from '@playwright/test';

const systemChromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const launchOptions =
  process.platform === 'darwin' && existsSync(systemChromePath)
    ? { executablePath: systemChromePath }
    : undefined;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 7_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions,
  },
  projects: [
    {
      name: 'mobile',
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
      testIgnore: [
        '**/screenshot-ocr.spec.ts',
        '**/compact-layout.spec.ts',
        '**/desktop-enhancements.spec.ts',
      ],
    },
    {
      name: 'tablet',
      use: {
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
      },
      testIgnore: [
        '**/screenshot-ocr.spec.ts',
        '**/compact-layout.spec.ts',
        '**/desktop-enhancements.spec.ts',
      ],
    },
    {
      name: 'desktop',
      use: {
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

