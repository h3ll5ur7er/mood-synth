import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './app';

const PANELS = [
  'Moods',
  'Genres',
  'Sound',
  'Beat',
  'Harmony',
  'Arrange',
  'Mix',
  'Scene',
  'Library',
  'Settings',
];

/**
 * Mood pins on the map and the sixteen steps of a bar are where they have to be, which WCAG calls
 * essential. Every mood is also a full-size button, and touch screens get wider steps.
 */
const IN_FIXED_PLACE = /^<button class="(mark|step) /;

for (const appearance of ['dark', 'light'] as const) {
  test(`has no accessibility violations in ${appearance} mode`, async ({ app, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((value) => {
      const preferences = { quality: 'low', welcomed: true, appearance: value };
      localStorage.setItem('mood-synth:preferences', JSON.stringify(preferences));
    }, appearance);
    await app.open();
    for (const [i, name] of PANELS.entries()) {
      await app.panel(name);
      // The frame around the panels is the same every time, so one look at it is enough.
      const scope = i === 0 ? 'body' : `.panel[aria-label="${name}"]`;
      const { violations } = await new AxeBuilder({ page })
        .include(scope)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const problems = violations.flatMap(({ id, nodes }) =>
        nodes
          .filter((node) => id !== 'target-size' || !IN_FIXED_PLACE.test(node.html))
          .map((node) => `${id}: ${node.target.join(' ')}`),
      );
      expect(problems, name).toEqual([]);
    }
  });
}
