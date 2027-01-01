import { describe, expect, it } from 'vitest';
import { mod } from '../../src/core/math';
import {
  chordName,
  degreeToMidi,
  SCALES,
  SCALE_IDS,
  triadQuality,
  voiceProgression,
} from '../../src/core/theory';

describe('scales', () => {
  it.each(SCALE_IDS)('%s has seven ascending steps inside an octave', (id) => {
    const { steps, melodic } = SCALES[id];
    expect(steps).toHaveLength(7);
    expect([...steps]).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps).size).toBe(7);
    expect(Math.max(...steps)).toBeLessThan(12);
    expect(melodic.every((degree) => degree >= 0 && degree < 7)).toBe(true);
    expect(melodic).toContain(0);
  });

  it.each(SCALE_IDS)('%s only offers loops with stable chords', (id) => {
    for (const loop of SCALES[id].progressions) {
      expect(loop).toHaveLength(4);
      for (const degree of loop) {
        expect(['major', 'minor'], `degree ${degree} of ${loop.join()}`).toContain(
          triadQuality(SCALES[id], degree),
        );
      }
    }
  });

  it('wraps degrees into octaves', () => {
    expect(degreeToMidi(60, SCALES.ionian, 7)).toBe(72);
    expect(degreeToMidi(60, SCALES.ionian, -1)).toBe(59);
    expect(degreeToMidi(60, SCALES.aeolian, 9)).toBe(75);
  });

  it('names chords the way musicians do', () => {
    expect(chordName(0, SCALES.ionian, 5)).toEqual({ name: 'Am', numeral: 'vi' });
    expect(chordName(9, SCALES.aeolian, 5)).toEqual({ name: 'F', numeral: 'VI' });
  });
});

describe('voice leading', () => {
  it('keeps the chord tones and moves less than an octave', () => {
    const chords = [0, 5, 3, 4].map((root) =>
      [0, 2, 4].map((n) => degreeToMidi(48, SCALES.aeolian, root + n)),
    );
    const voiced = voiceProgression(chords, 53);
    voiced.forEach((notes, i) => {
      const expected = new Set((chords[i] as number[]).map((n) => mod(n, 12)));
      expect(new Set(notes.map((n) => mod(n, 12)))).toEqual(expected);
      expect(Math.min(...notes)).toBeGreaterThanOrEqual(53);
      expect(Math.max(...notes)).toBeLessThan(53 + 24);
    });
    for (let i = 1; i < voiced.length; i++) {
      const [a, b] = [voiced[i - 1] as number[], voiced[i] as number[]];
      const movement = b.map((n) => Math.min(...a.map((m) => Math.abs(m - n))));
      expect(Math.max(...movement)).toBeLessThanOrEqual(4);
    }
  });
});
