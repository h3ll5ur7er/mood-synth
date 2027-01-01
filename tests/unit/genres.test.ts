import { describe, expect, it } from 'vitest';
import { GENRE_IDS } from '../../src/catalog/genres';
import type { Macros } from '../../src/core/macros';
import { mod } from '../../src/core/math';
import { performSong } from '../../src/core/perform';
import { perform } from './helpers';

const SEEDS = ['7K2QXA', 'ZZTOP1', 'M00D42'];
const EXTREMES: Partial<Macros>[] = [
  {},
  { energy: 1, euphoria: 0, complexity: 1, groove: 1, retro: 1 },
  { energy: 0, euphoria: 1, complexity: 0, groove: 0, retro: 0 },
];

/* Hundreds of thousands of notes are checked here, so problems are collected and asserted once. */
describe.concurrent.each(GENRE_IDS)('%s', (genre) => {
  it('stays in key and in range, whatever the knobs say', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const seed of SEEDS) {
      for (const macros of EXTREMES) {
        const performance = perform(genre, seed, macros);
        const { base } = performance.song;
        for (const { notes, harmony, transpose, songStep } of performSong(performance)) {
          for (const note of notes) {
            checked++;
            const inKey = harmony.scale.steps.some(
              (step) => mod(base + step + transpose - note.midi, 12) === 0,
            );
            const sane =
              note.midi >= 21 &&
              note.midi <= 108 &&
              note.velocity > 0 &&
              note.velocity <= 1.05 &&
              note.length > 0 &&
              note.at >= 0;
            if (!inKey || !sane) problems.push(`${seed} step ${songStep}: ${JSON.stringify(note)}`);
          }
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
    expect(checked).toBeGreaterThan(300);
  });

  it('fills every section with sound', () => {
    const performance = perform(genre, 'FULL01', { energy: 0.6, complexity: 0.5 });
    const sounding = new Set<number>();
    for (const { position, notes, drums } of performSong(performance)) {
      if (notes.length + drums.length > 0) sounding.add(position.index);
    }
    expect(sounding.size).toBe(performance.song.sections.length);
  });

  it('never asks for an unreasonable number of voices at once', () => {
    let notesPeak = 0;
    let drumsPeak = 0;
    for (const { notes, drums } of performSong(
      perform(genre, 'BUSY01', { energy: 1, complexity: 1, retro: 0.5 }),
    )) {
      notesPeak = Math.max(notesPeak, notes.length);
      drumsPeak = Math.max(drumsPeak, drums.length);
    }
    expect(notesPeak).toBeLessThanOrEqual(36);
    expect(drumsPeak).toBeLessThanOrEqual(24);
  });
});
