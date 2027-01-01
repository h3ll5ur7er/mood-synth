import { describe, expect, it } from 'vitest';
import { GENRES, GENRE_IDS } from '../../src/catalog/genres';
import { PALETTES, PALETTE_IDS } from '../../src/catalog/palettes';
import { contrast, hexToOklch, oklchToHex } from '../../src/visuals/color';
import { createTheme } from '../../src/visuals/theme';

describe('colour maths', () => {
  it('survives the round trip through OKLCH', () => {
    for (const hex of ['#ff6b4a', '#0c4d54', '#ffffff', '#000000', '#7ff2e8']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it('knows the contrast of black on white', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });
});

describe.each(['dark', 'light'] as const)('%s theme', (appearance) => {
  it.each(PALETTE_IDS)('%s is readable', (id) => {
    const theme = createTheme(PALETTES[id], appearance);
    for (const surface of ['bg', 'panel', 'raised', 'well'] as const) {
      expect(contrast(theme.ink, theme[surface]), `ink on ${surface}`).toBeGreaterThan(7);
      expect(contrast(theme.soft, theme[surface]), `soft on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(theme['on-accent'], theme.accent), 'button text').toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme['on-lit'], theme.lit), 'text on lit').toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.accent, theme.panel), 'button edge').toBeGreaterThanOrEqual(3);
    expect(contrast(theme.lit, theme.well), 'active labels').toBeGreaterThanOrEqual(4.5);
  });
});

it('genres do not share palettes unless they are close relatives', () => {
  const used = GENRE_IDS.map((id) => GENRES[id].palette);
  expect(new Set(used).size).toBeGreaterThanOrEqual(GENRE_IDS.length - 2);
});
