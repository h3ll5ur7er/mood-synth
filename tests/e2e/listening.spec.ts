import { expect, test } from './app';

test('plays, moves through the song and makes sound', async ({ app, page }) => {
  await app.open();
  await app.play();
  const mix = await app.panel('Mix');
  // The meters read the real audio signal of every channel.
  await expect
    .poll(() =>
      mix
        .locator('.meter div')
        .evaluateAll((bars) =>
          Math.max(...bars.map((bar) => new DOMMatrix(getComputedStyle(bar).transform).d)),
        ),
    )
    .toBeGreaterThan(0.2);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('dragging across the picture changes the music', async ({ app, page }) => {
  await app.open();
  const puck = app.knob('Mood');
  const field = await page.locator('.map').boundingBox();
  if (!field) throw new Error('The mood field is missing');
  const at = (x: number, y: number) => [field.x + field.width * x, field.y + field.height * (1 - y)] as const;

  await page.mouse.move(...at(0.52, 0.06));
  await page.mouse.down();
  await page.mouse.move(...at(0.7, 0.5), { steps: 5 });
  await page.mouse.move(...at(0.97, 0.97), { steps: 5 });
  await page.mouse.up();

  await expect(puck).toHaveAttribute('aria-valuetext', /Energy 9[5-9], Euphoria 9[5-9], near Sugar rush/);
  // The puck must stay under the finger, so the map may not move while title and key change.
  expect(await page.locator('.map').boundingBox()).toEqual(field);
  await page.waitForTimeout(600); // The title takes a moment to grow.
  const words = await app.title
    .locator('span')
    .evaluateAll((spans) => spans.map((span) => span.getClientRects()[0]?.right ?? 0));
  const save = await page.getByRole('button', { name: 'Save this track' }).boundingBox();
  expect(Math.max(...words)).toBeLessThan(save?.x ?? 0);
  await puck.press('ArrowLeft');
  await expect(puck).toHaveAttribute('aria-valuetext', /Euphoria 9[3-7]/);
});

test('picks moods and genres', async ({ app, page }) => {
  await app.open();
  const title = await app.title.textContent();

  const moods = await app.panel('Moods');
  await moods.getByRole('button', { name: 'Slow Sunday' }).click();
  await expect(app.genreLink('Bossa nova')).toBeVisible();
  await expect(app.title).not.toHaveText(title ?? '');

  // A genre keeps the track and dresses it differently.
  const bossa = await app.title.textContent();
  const genres = await app.panel('Genres');
  await genres.getByRole('searchbox').fill('drum and');
  await genres.getByRole('button', { name: /Drum and bass/ }).click();
  await expect(app.genreLink('Drum and bass')).toBeVisible();
  await expect(app.title).toHaveText(bossa ?? '');
  await expect(page.getByText('174 BPM')).toBeVisible();
});

test('goes to a new track and back', async ({ app, page }) => {
  await app.open();
  const first = (await app.title.textContent()) ?? '';
  await expect(page.getByRole('button', { name: 'Previous track' })).toBeDisabled();
  await page.getByRole('button', { name: 'New track', exact: true }).click();
  await expect(app.title).not.toHaveText(first);
  await page.getByRole('button', { name: 'Previous track' }).click();
  await expect(app.title).toHaveText(first);
});

test('jumps to another section while playing', async ({ app, page }) => {
  await app.open();
  await app.play();
  const sections = page.getByRole('navigation', { name: 'Song sections' });
  await sections.getByRole('button', { name: /^Drop/ }).first().click();
  await expect(sections.getByRole('button', { name: /^Drop/ }).first()).toHaveAttribute(
    'aria-current',
    'true',
  );
});

test('keeps playing while the page is hidden', async ({ app, page }) => {
  await app.open();
  await app.play();
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  await page.waitForTimeout(3000);
  await hide(false);
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  const meters = (await app.panel('Mix')).locator('.meter div');
  await expect
    .poll(() =>
      meters.evaluateAll((bars) =>
        Math.max(...bars.map((bar) => new DOMMatrix(getComputedStyle(bar).transform).d)),
      ),
    )
    .toBeGreaterThan(0.1);
  expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('playing');
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe(
    await app.title.textContent(),
  );
});

test('travels along a journey and falls asleep on time', async ({ app, page }) => {
  await app.open();
  const moods = await app.panel('Moods');
  await moods.getByRole('button', { name: /Wind down/ }).click();
  await expect(app.genreLink('Chillwave')).toBeVisible({ timeout: 20_000 });
  await expect(app.knob('Mood')).toHaveAttribute('aria-valuetext', /Energy 5[0-2], Euphoria 6[3-4]/);
  await moods.getByRole('button', { name: 'Stop here' }).click();

  await moods.getByRole('button', { name: '30', exact: true }).click();
  await expect(moods.getByText(/^(30:00|29:5\d)$/)).toBeVisible();
  await moods.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText(/^29:5\d$/)).toBeHidden();
});

test('pauses when the system pauses it, as with unplugged headphones', async ({ app, page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      Object.assign(window, { lastPlayed: this });
      return play.call(this);
    };
  });
  await app.open();
  await app.play();
  await page.evaluate(() => (window as unknown as { lastPlayed: HTMLMediaElement }).lastPlayed.pause());
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});
