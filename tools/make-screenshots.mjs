/* Photographs the built app for the install dialog and the README. Run `npm run build` first. */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const SHOTS = [
  { path: 'public/screenshots/wide.jpg', width: 1440, height: 900, mood: 'night-drive', panels: ['Moods'] },
  { path: 'public/screenshots/narrow.jpg', width: 390, height: 844, mood: 'float', panels: [] },
  {
    path: 'docs/wall.jpg',
    width: 3840,
    height: 2160,
    scale: 0.75,
    mood: 'open-water',
    panels: ['Genres', 'Beat', 'Harmony', 'Mix'],
  },
  { path: 'docs/tablet.jpg', width: 820, height: 1180, mood: 'golden-hour', panels: [] },
  { path: 'docs/phone-genres.jpg', width: 390, height: 844, mood: 'desert-rave', panels: ['Genres'] },
  { path: 'docs/phone-shape.jpg', width: 390, height: 844, mood: 'pixel-holiday', panels: ['Shape'] },
];

await mkdir('public/screenshots', { recursive: true });
await mkdir('docs', { recursive: true });
const server = await preview({ preview: { port: 4199 } });
const browser = await chromium.launch({
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

async function shoot({ path, width, height, scale = 2, mood, panels }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: width < 1000,
    isMobile: width < 1000,
    serviceWorkers: 'block',
  });
  await context.addInitScript((open) => {
    localStorage.setItem('mood-synth:preferences', JSON.stringify({ quality: 'high', welcomed: true }));
    localStorage.setItem(
      'mood-synth:layout',
      JSON.stringify({ opened: open.map((name) => name.toLowerCase()) }),
    );
  }, panels);
  const page = await context.newPage();
  await page.goto(`http://localhost:4199/?mood=${mood}`);
  if (width < 1000)
    for (const name of panels)
      await page
        .getByRole('navigation', { name: 'Panels' })
        .getByRole('button', { name, exact: true })
        .click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 30_000 });
  await page.keyboard.press('4');
  await page.waitForTimeout(9000);
  await page.screenshot({ path, type: 'jpeg', quality: 84 });
  await context.close();
}

// Two at a time: software rendering needs the CPU for itself.
for (let i = 0; i < SHOTS.length; i += 2) await Promise.all(SHOTS.slice(i, i + 2).map(shoot));
await browser.close();
await server.close();
