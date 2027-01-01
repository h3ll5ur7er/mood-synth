import { readFile } from 'node:fs/promises';
import { expect, test } from './app';

test('edits a beat, remembers it, and takes it back', async ({ app, page }) => {
  await app.open();
  let beat = await app.panel('Beat');
  const step = () => beat.getByRole('button', { name: /^Kick step 2:/ });
  await expect(step()).toHaveAccessibleName('Kick step 2: off');
  await step().click();
  await expect(step()).toHaveAccessibleName('Kick step 2: on');
  await step().click();
  await expect(step()).toHaveAccessibleName('Kick step 2: accent');

  await page.waitForTimeout(400); // Saving is debounced.
  await page.reload();
  beat = await app.panel('Beat');
  await expect(step()).toHaveAccessibleName('Kick step 2: accent');

  await beat.getByRole('group', { name: 'Drums' }).getByRole('button', { name: 'Auto' }).click();
  await expect(step()).toHaveAccessibleName('Kick step 2: off');
  await page.keyboard.press('Control+z');
  await expect(step()).toHaveAccessibleName('Kick step 2: accent');
  await page.keyboard.press('Control+Shift+z');
  await expect(step()).toHaveAccessibleName('Kick step 2: off');
});

test('locks survive a change of genre, other edits do not', async ({ app }) => {
  await app.open();
  const harmony = await app.panel('Harmony');
  await harmony.getByRole('button', { name: 'Hirajoshi' }).click();
  await harmony.getByRole('button', { name: /^Keep key/ }).click();
  const beat = await app.panel('Beat');
  await beat.getByLabel('Drum kit').selectOption('chip');

  const genres = await app.panel('Genres');
  await genres.getByRole('button', { name: /^Techno/ }).click();
  await expect(app.page.getByText(/hirajoshi/).first()).toBeVisible();
  await expect((await app.panel('Beat')).getByLabel('Drum kit')).toHaveValue('');
});

test('turns knobs by mouse, wheel and keyboard', async ({ app, page }) => {
  await app.open();
  const space = app.knob('Space');
  await space.press('Home');
  await expect(space).toHaveAttribute('aria-valuenow', '0');
  await space.press('PageUp');
  await expect(space).toHaveAttribute('aria-valuenow', '10');
  const box = await space.boundingBox();
  if (!box) throw new Error('no knob');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 60, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number(await space.getAttribute('aria-valuenow'))).toBeGreaterThan(45);
  await space.dblclick();
  await expect(space).toHaveAttribute('aria-valuenow', '50');
});

test('a shared link opens the same track elsewhere', async ({ app, browser, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await app.open('?mood=rainforest');
  await expect(app.genreLink('Jungle')).toBeVisible();
  await app.knob('Retro').press('End');
  const title = (await app.title.textContent()) ?? '';
  const library = await app.panel('Library');
  await library.getByRole('button', { name: 'Copy link' }).click();
  await expect(library.getByLabel('Link or code of a track')).not.toHaveValue('');
  const link = await library.getByLabel('Link or code of a track').inputValue();

  const elsewhere = await browser.newContext();
  const page = await elsewhere.newPage();
  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(page.locator('.stage').getByRole('button', { name: 'Jungle', exact: true })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Retro' })).toHaveAttribute('aria-valuenow', '100');
  await elsewhere.close();
});

test('keeps a library of tracks and moods', async ({ app, page }) => {
  await app.open();
  const title = (await app.title.textContent()) ?? '';
  await page.keyboard.press('s');
  const library = await app.panel('Library');
  await expect(library.getByRole('button', { name: title }).first()).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept('Sunday rave'));
  await (await app.panel('Moods')).getByRole('button', { name: 'Save current' }).click();
  await expect(page.locator('.stage').getByRole('button', { name: 'Sunday rave' })).toBeAttached();

  await page.reload();
  await expect((await app.panel('Library')).getByRole('button', { name: title }).first()).toBeVisible();
  await expect(page.locator('.stage').getByRole('button', { name: 'Sunday rave' })).toBeAttached();
});

test('exports audio and notes', async ({ app, page }) => {
  await app.open();
  const arrange = await app.panel('Arrange');
  while (await arrange.getByLabel('Kind of section 2').isVisible()) {
    await arrange.getByRole('button', { name: 'Edit section 1' }).click();
    await arrange.getByRole('button', { name: 'Delete section' }).click();
  }
  await arrange.getByLabel('Kind of section 1').selectOption('drop');
  for (let i = 0; i < 3; i++) {
    const shorter = arrange.getByRole('button', { name: 'Shorter' });
    if (await shorter.isEnabled()) await shorter.click();
  }

  const library = await app.panel('Library');
  const [wav] = await Promise.all([
    page.waitForEvent('download'),
    library.getByRole('button', { name: 'WAV audio' }).click(),
  ]);
  expect(wav.suggestedFilename()).toMatch(/^[a-z-]+\.wav$/);
  const audio = await readFile(await wav.path());
  expect(audio.subarray(0, 4).toString()).toBe('RIFF');
  const samples = new Int16Array(audio.buffer, audio.byteOffset + 44, (audio.length - 44) >> 1);
  expect(samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeGreaterThan(8000);

  const [midi] = await Promise.all([
    page.waitForEvent('download'),
    library.getByRole('button', { name: 'MIDI notes' }).click(),
  ]);
  expect((await readFile(await midi.path())).subarray(0, 4).toString()).toBe('MThd');
});

test('obeys the keyboard', async ({ app, page }) => {
  await app.open();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const title = (await app.title.textContent()) ?? '';
  await page.keyboard.press('n');
  await expect(app.title).not.toHaveText(title);
  await page.keyboard.press('f');
  await expect(app.title).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(app.title).toBeVisible();
});
