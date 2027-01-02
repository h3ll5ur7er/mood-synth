import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);

/**
 * Most tests are about behaviour. They switch WebGL off, which makes them fast and proves that the app
 * also works without it. The pictures have a project of their own.
 */
const PLAIN = {
  launchOptions: { args: ['--disable-3d-apis', '--autoplay-policy=no-user-gesture-required'] },
};
const PICTURES = { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } };

/** Runs against the production build, served from a subfolder just like GitHub Pages does. */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'line',
  use: {
    baseURL: 'http://localhost:4173/mood-synth/',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], ...PLAIN, viewport: { width: 1440, height: 900 } },
      testIgnore: /pictures/,
    },
    { name: 'phone', use: { ...devices['Pixel 7'], ...PLAIN }, testIgnore: /studio|layout|pictures/ },
    {
      name: 'pictures',
      use: { ...devices['Desktop Chrome'], ...PICTURES, viewport: { width: 960, height: 560 } },
      testMatch: /pictures/,
      timeout: 90_000,
    },
  ],
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173/mood-synth/',
    reuseExistingServer: !isCI,
  },
});
