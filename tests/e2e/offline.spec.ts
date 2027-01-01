import { expect, test } from './app';

test('works without a network after the first visit', async ({ app, context, page }) => {
  await app.open();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    // The first visit is only controlled once the worker has claimed or the page reloads.
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(app.title).toBeVisible();
  await (await app.panel('Genres')).getByRole('button', { name: /^Deep house/ }).click();
  await app.play();
});

test('can be installed', async ({ app, page }) => {
  await app.open();
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const url = new URL(href ?? '', page.url());
  const manifest = await (await page.request.get(url.href)).json();
  expect(manifest).toMatchObject({ name: 'Mood Synth', display: 'standalone', start_url: './', scope: './' });
  for (const { src } of [...manifest.icons, ...manifest.screenshots]) {
    const response = await page.request.get(new URL(src, url).href);
    expect(response.headers()['content-type'], src).toMatch(/^image\//);
  }
});
