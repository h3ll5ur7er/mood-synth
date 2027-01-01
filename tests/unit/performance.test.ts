import { describe, expect, it } from 'vitest';
import { GENRES, GENRE_IDS } from '../../src/catalog/genres';
import { layOut, locate, matchSection } from '../../src/core/arrangement';
import { compose } from '../../src/core/compose';
import { mod } from '../../src/core/math';
import { performSong, type Performance } from '../../src/core/perform';
import { degreeToMidi } from '../../src/core/theory';
import { perform } from './helpers';

describe('composing', () => {
  it('is deterministic', () => {
    const once = [...performSong(perform('trance', 'SAME01'))];
    const again = [...performSong(perform('trance', 'SAME01'))];
    expect(JSON.stringify(again)).toBe(JSON.stringify(once));
  });

  it('gives different seeds different music', () => {
    const a = JSON.stringify([...performSong(perform('trance', 'AAAA'))].map((e) => e.notes));
    const b = JSON.stringify([...performSong(perform('trance', 'BBBB'))].map((e) => e.notes));
    expect(a).not.toBe(b);
  });

  it('re-rolls a single ingredient', () => {
    const plain = compose('ROLL01', 'trance');
    const rolled = compose('ROLL01', 'trance', { rolls: { melody: 3 } });
    expect(rolled.phrase).not.toEqual(plain.phrase);
    expect({ ...rolled, phrase: null, arp: null }).toEqual({ ...plain, phrase: null, arp: null });
  });

  it('keeps the rest of the song when one ingredient is overridden', () => {
    const plain = compose('KEEPME', 'techno');
    const edited = compose('KEEPME', 'techno', { bassline: 'R... R... R... R...' });
    expect(edited.bass).not.toEqual(plain.bass);
    expect(edited.phrase).toEqual(plain.phrase);
    expect(edited.drums).toEqual(plain.drums);
    expect(edited.key).toBe(plain.key);
  });
});

describe('macros', () => {
  const count = (performance: Performance, what: 'notes' | 'drums'): number =>
    [...performSong(performance)].reduce((sum, events) => sum + events[what].length, 0);

  it('energy brings in the drums', () => {
    const quiet = count(perform('deep-house', 'E1E1E1', { energy: 0.05 }), 'drums');
    const loud = count(perform('deep-house', 'E1E1E1', { energy: 0.9 }), 'drums');
    expect(loud).toBeGreaterThan(quiet * 3);
  });

  it('complexity adds notes', () => {
    const simple = count(perform('trance', 'C1C1C1', { complexity: 0 }), 'notes');
    const busy = count(perform('trance', 'C1C1C1', { complexity: 1 }), 'notes');
    expect(busy).toBeGreaterThan(simple * 1.3);
  });

  it('floating genres keep their drums away until energy is high', () => {
    expect(count(perform('ambient', 'FLOAT1', { energy: 0.3 }), 'drums')).toBe(0);
    expect(count(perform('ambient', 'FLOAT1', { energy: 0.9 }), 'drums')).toBeGreaterThan(0);
  });

  it('euphoria moves from minor to major where the genre allows it', () => {
    const dark = [...performSong(perform('synthwave', 'EU1111', { euphoria: 0.05 }))][0];
    const bright = [...performSong(perform('synthwave', 'EU1111', { euphoria: 0.98 }))][0];
    expect(dark?.harmony.scaleId).toBe('aeolian');
    expect(bright?.harmony.scaleId).toBe('ionian');
  });

  it('retro replaces instruments except hand-picked ones', () => {
    const chip = [...performSong(perform('trance', 'RETRO1', { retro: 1 }))].flatMap((e) => e.notes);
    expect(chip.filter((n) => n.channel === 'lead').every((n) => n.patch === 'chip-lead')).toBe(true);
    const pinned = [
      ...performSong(
        perform('trance', 'RETRO1', { retro: 1 }, { overrides: { instruments: { lead: 'flute' } } }),
      ),
    ].flatMap((e) => e.notes);
    expect(pinned.filter((n) => n.channel === 'lead').every((n) => n.patch === 'flute')).toBe(true);
  });
});

describe('melody', () => {
  it('puts strong beats on chord tones', () => {
    const performance = perform('trance', 'MELODY', { complexity: 0.3 });
    const { song } = performance;
    let strong = 0;
    for (const { notes, harmony, chord, step, transpose } of performSong(performance)) {
      if (step !== 0 && step !== 8) continue;
      const root = harmony.progression[chord] as number;
      const tones = [0, 2, 4].map((n) =>
        mod(degreeToMidi(song.base + transpose, harmony.scale, root + n), 12),
      );
      for (const note of notes.filter((n) => n.channel === 'lead')) {
        strong++;
        expect(tones).toContain(mod(note.midi, 12));
      }
    }
    expect(strong).toBeGreaterThan(10);
  });
});

describe('arrangement', () => {
  const { sections, bars } = layOut([
    { kind: 'intro', bars: 4 },
    { kind: 'drop', bars: 8, rests: ['lead'] },
    { kind: 'outro', bars: 4 },
  ]);

  it('locates bars', () => {
    expect(bars).toBe(16);
    expect(locate(sections, 0)).toMatchObject({ index: 0, bar: 0 });
    expect(locate(sections, 4)).toMatchObject({ index: 1, bar: 0 });
    expect(locate(sections, 15)).toMatchObject({ index: 2, bar: 3 });
  });

  it('finds a similar place in another song shape', () => {
    expect(matchSection(sections, 'drop').start).toBe(4);
    expect(matchSection(sections, 'build').start).toBe(0);
  });

  it('lets channels rest per section', () => {
    const form = [{ kind: 'drop' as const, bars: 4, rests: ['lead' as const] }];
    const events = [...performSong(perform('trance', 'RESTS1', {}, { overrides: { form } }))];
    expect(events.flatMap((e) => e.notes).some((n) => n.channel === 'lead')).toBe(false);
    expect(events.flatMap((e) => e.notes).some((n) => n.channel === 'bass')).toBe(true);
  });

  it('every genre uses a known shape', () => {
    for (const id of GENRE_IDS) expect(compose('X1X1', id).bars).toBeGreaterThan(30);
    expect(GENRES.trance.form).toBe('club');
  });
});
