/* Renders a contact sheet of scenes: node tools/scenes.mjs <folder> [scene...] */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [folder = 'scene-sheets', ...only] = process.argv.slice(2);
const server = await createServer({ logLevel: 'error', server: { port: 0, hmr: false } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const all = [
  'horizon',
  'aurora',
  'nebula',
  'tunnel',
  'pixel',
  'rain',
  'liquid',
  'ocean',
  'lasers',
  'orbit',
  'kaleido',
  'contour',
  'bloom',
];
await mkdir(folder, { recursive: true });
const scenes = only.length ? only : all;
const shoot = async (viewport, name) => {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (error) => console.error(error.message));
  page.on('console', (message) => message.type() === 'error' && console.error(message.text()));
  await page.goto(`http://localhost:${server.httpServer.address().port}/tools/lab/scenes.html`);
  await page.waitForFunction(() => 'show' in window);
  const images = [];
  for (const scene of scenes) images.push(await page.evaluate((scene) => window.show(scene), scene));
  const columns = name === 'wide' ? 2 : 5;
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await sheet.setContent(
    `<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${columns},1fr);gap:6px;font:14px sans-serif;color:#fff}figure{margin:0}img{width:100%;display:block}</style>` +
      images.map((src, i) => `<figure><img src="${src}">${scenes[i]}</figure>`).join(''),
  );
  await sheet.screenshot({ path: `${folder}/${name}.png`, fullPage: true });
};
await Promise.all([shoot({ width: 900, height: 520 }, 'wide'), shoot({ width: 390, height: 700 }, 'tall')]);
await browser.close();
await server.close();
