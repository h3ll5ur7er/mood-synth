import type { Page } from '@playwright/test';
import { expect, test } from './app';

const SCENES: Record<string, string> = {
  Horizon: 'horizon',
  Aurora: 'aurora',
  Nebula: 'nebula',
  Tunnel: 'tunnel',
  'Pixel world': 'pixel',
  'Rainy window': 'rain',
  Lava: 'liquid',
  Ocean: 'ocean',
  Lasers: 'lasers',
  Orbit: 'orbit',
  Kaleidoscope: 'kaleido',
  Contours: 'contour',
  Bloom: 'bloom',
};

/**
 * How many different colours the picture shows in a coarse sample. A blank canvas has one. Reads the
 * canvas right after a frame was drawn, because screenshots take ages without a graphics card.
 */
const countColors = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          const picture = document.querySelector<HTMLCanvasElement>('.stage canvas');
          const context = new OffscreenCanvas(32, 18).getContext('2d');
          if (!picture || !context) return resolve(0);
          context.drawImage(picture, 0, 0, 32, 18);
          const { data } = context.getImageData(0, 0, 32, 18);
          const colors = new Set<number>();
          for (let i = 0; i < data.length; i += 4) {
            const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3);
            colors.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
          }
          resolve(colors.size);
        });
      }),
  );

/* A shader that does not compile throws, and the fixture fails on any error in the console. */
const names = Object.keys(SCENES);
for (const part of [names.slice(0, 5), names.slice(5, 9), names.slice(9)]) {
  test(`draws ${part.join(', ')}`, async ({ app, page }) => {
    await app.open();
    const panel = await app.panel('Scene');
    for (const name of part) {
      await panel.getByRole('button', { name, exact: true }).click();
      await expect(page.locator('.stage canvas')).toHaveAttribute('data-scene', SCENES[name] ?? '');
      await expect.poll(() => countColors(page), { message: name }).toBeGreaterThan(12);
    }
  });
}
