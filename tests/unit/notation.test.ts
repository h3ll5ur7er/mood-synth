import { describe, expect, it } from 'vitest';
import { GENRES, GENRE_IDS } from '../../src/catalog/genres';
import { drumsFromVelocities, parseDrums, parseNotes, parseRhythm } from '../../src/core/notation';

describe('drum notation', () => {
  it('reads accents, ghosts, optional hits and rolls', () => {
    const row = parseDrums('X.g. ?... 3... ....');
    expect(row).toHaveLength(16);
    expect(row[0]).toMatchObject({ velocity: 1, threshold: 0 });
    expect(row[1]).toBeNull();
    expect(row[2]?.velocity).toBeLessThan(0.4);
    expect(row[4]?.threshold).toBeGreaterThan(0);
    expect(row[8]?.ratchet).toBe(3);
  });

  it('rejects wrong lengths and unknown symbols', () => {
    expect(() => parseDrums('X...')).toThrow(/expected 16 or 32/);
    expect(() => parseDrums('X... .... .... ...Q')).toThrow(/Unknown/);
  });

  it('accepts rows from the step grid', () => {
    expect(drumsFromVelocities([1, 0, 0.5]).map((hit) => hit?.velocity ?? 0)).toEqual([1, 0, 0.5]);
  });
});

describe('note notation', () => {
  it('measures held notes', () => {
    const { cells, steps } = parseNotes('R--- ..f- ---- O...');
    expect(steps).toBe(16);
    expect(cells.map(({ step, length, tone }) => [step, length, tone])).toEqual([
      [0, 4, 'root'],
      [6, 6, 'fifth'],
      [12, 1, 'octave'],
    ]);
    expect(cells[1]?.threshold).toBeGreaterThan(0);
  });
});

describe('the genre catalog', () => {
  it.each(GENRE_IDS)('%s only contains readable patterns', (id) => {
    const genre = GENRES[id];
    for (const beat of [...genre.beats, ...genre.percussion, genre.lift])
      Object.values(beat).forEach(parseDrums);
    genre.bass.forEach(parseNotes);
    genre.chords.forEach(parseNotes);
    genre.melody.rhythms.forEach(parseRhythm);
    expect(genre.bpm).toBeGreaterThanOrEqual(genre.bpmRange[0]);
    expect(genre.bpm).toBeLessThanOrEqual(genre.bpmRange[1]);
  });

  it('is large and every genre has its own name', () => {
    expect(GENRE_IDS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(GENRE_IDS.map((id) => GENRES[id].name)).size).toBe(GENRE_IDS.length);
  });
});
