import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ATMOSPHERE_IDS } from '../../src/catalog/atmospheres';
import { GENRE_IDS } from '../../src/catalog/genres';
import { KIT_IDS } from '../../src/catalog/kits';
import { MOOD_IDS } from '../../src/catalog/moods';
import { PALETTE_IDS } from '../../src/catalog/palettes';
import { PATCH_IDS } from '../../src/catalog/patches';
import { SCENE_IDS } from '../../src/catalog/scenes';

it('the README counts correctly', () => {
  const readme = readFileSync('README.md', 'utf8').replaceAll(/\s+/g, ' ');
  for (const claim of [
    `${GENRE_IDS.length} genres`,
    `${MOOD_IDS.length} moods`,
    `${PATCH_IDS.length} instruments`,
    `${KIT_IDS.length} drum kits`,
    `${ATMOSPHERE_IDS.length} soundscapes`,
    `${SCENE_IDS.length} living pictures`,
    `${PALETTE_IDS.length} colour schemes`,
  ]) {
    expect.soft(readme).toContain(claim);
  }
});
