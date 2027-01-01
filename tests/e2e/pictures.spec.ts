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

/** How many different colours the picture shows in a coarse sample. A blank canvas has one. */
async function countColors(page: Page): Promise<number> {
  const stage = await page.locator('.stage canvas').boundingBox();
  if (!stage) throw new Error('There is no picture');
  const clip = {
    x: stage.x + stage.width / 2 - 160,
    y: stage.y + stage.height / 2 - 90,
    width: 320,
    height: 180,
  };
  const shot = await page.screenshot({ clip, type: 'png', scale: 'css' });
  return page.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)]));
      const canvas = new OffscreenCanvas(32, 18);
      const context = canvas.getContext('2d');
      context?.drawImage(image, 0, 0, 32, 18);
      const data = context?.getImageData(0, 0, 32, 18).data ?? [];
      const colors = new Set<string>();
      for (let i = 0; i < data.length; i += 4)
        colors.add(`${data[i]! >> 3},${data[i + 1]! >> 3},${data[i + 2]! >> 3}`);
      return colors.size;
    },
    [...shot],
  );
}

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
