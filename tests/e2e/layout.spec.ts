import { expect, test } from './app';

const SCREENS = [
  { name: 'small phone', width: 320, height: 568, panels: 0 },
  { name: 'phone', width: 390, height: 844, panels: 0 },
  { name: 'phone on its side', width: 844, height: 390, panels: 1 },
  { name: 'tablet', width: 820, height: 1180, panels: 0 },
  { name: 'tablet on its side', width: 1180, height: 820, panels: 1 },
  { name: 'laptop', width: 1440, height: 900, panels: 1 },
  { name: 'desktop', width: 1920, height: 1080, panels: 2 },
  { name: 'wide desktop', width: 2560, height: 1440, panels: 3 },
  { name: '4K wall', width: 3840, height: 2160, panels: 4 },
];

for (const { name, width, height, panels } of SCREENS) {
  test(`fits a ${name}`, async ({ app, page }) => {
    await page.setViewportSize({ width, height });
    await app.open();
    await expect(page.locator('.panel')).toHaveCount(panels);
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(app.title).toBeInViewport();
    const stage = await page.locator('.stage').boundingBox();
    expect(stage?.width).toBeGreaterThan(width * 0.3);
    expect(stage?.height).toBeGreaterThan(height * 0.4);
    const overflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - innerWidth,
      y: document.documentElement.scrollHeight - innerHeight,
    }));
    expect(overflow).toEqual({ x: 0, y: 0 });
  });
}
