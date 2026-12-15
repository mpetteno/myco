/*
 * The browser smoke tests: the real app in Chromium against the local Supabase
 * stack (`npm run db:start`), run before each release with `npm run
 * test:browser`, not on every push. See docs/architecture.md, "Verify changes".
 */

import { defineConfig, devices } from '@playwright/test';

const port = 5199;

/** The browser of a computer; a phone test opens one to do what only a computer can. */
export const computer = { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } };

export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [
    // The phone shows a recap of each garden, not the editors: its tests carry the @phone tag.
    { name: 'desktop', use: computer, grepInvert: /@phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: {
    command: `npx vite --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: true,
  },
});
