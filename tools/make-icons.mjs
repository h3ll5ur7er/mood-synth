/* Renders all icon sizes from public/favicon.svg. */
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const svg = await readFile('public/favicon.svg', 'utf8');
const square = svg.replace(' rx="14"', '');
// Launchers crop maskable icons to a circle, so the drawing keeps clear of the edge.
const maskable = square
  .replace('viewBox="0 0 64 64"', 'viewBox="-9 -9 82 82"')
  .replace('<rect width="64" height="64"', '<rect x="-9" y="-9" width="82" height="82"');

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, source] of [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['maskable-512', 512, maskable],
  ['apple-touch-icon', 180, square],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${source}`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await browser.close();
