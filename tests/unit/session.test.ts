import { describe, expect, it } from 'vitest';
import { MOODS, MOOD_IDS, type Mood } from '../../src/catalog/moods';
import { compose } from '../../src/core/compose';
import { journeyAt, journeyFromPath, JOURNEYS } from '../../src/core/journey';
import { MACROS } from '../../src/core/macros';
import { songToMidi } from '../../src/core/midi';
import { blendMacros, dragMacros, fieldPoint, nearestMood } from '../../src/core/mood-field';
import { createPerformance } from '../../src/core/perform';
import { sanitizeSession } from '../../src/core/sanitize';
import { createSession, isAudible } from '../../src/core/session';
import { decodeSession, encodeSession } from '../../src/core/share';

describe('sharing', () => {
  it('round-trips a heavily edited session', async () => {
    const session = createSession({ seed: 'SHARE1', genre: 'jungle', mood: 'rainforest' });
    session.macros.energy = 0.913;
    session.mix.lead.mute = true;
    session.shape.bass.tone = -0.5;
    session.atmosphere = { rain: 0.4 };
    session.locks = ['tempo', 'fx'];
    session.overrides = {
      tempo: 161,
      key: 4,
      scale: 'hirajoshi',
      progression: [0, 3, 5],
      drums: { kick: Array.from({ length: 16 }, (_, i) => (i % 4 ? 0 : 1)) },
      bassline: 'R... R... R... R...',
      instruments: { lead: 'koto' },
      fx: { reverb: 0.8, delayTime: '1/4' },
      form: [{ kind: 'drop', bars: 8, rests: ['pad'] }],
      scene: 'rain',
      palette: 'acid',
    };
    expect(await decodeSession(await encodeSession(session))).toEqual(session);
  });

  it('keeps plain tracks short and accepts whole links', async () => {
    const session = createSession({ seed: 'SHORT1' });
    const code = await encodeSession(session);
    expect(code.length).toBeLessThan(120);
    expect(await decodeSession(`https://example.org/app/#t=${code}`)).toEqual(session);
  });

  it.each(['', 'nonsense', '<script>', 'AAAA', 'a'.repeat(30_000)])('rejects %s', async (code) => {
    expect(await decodeSession(code)).toBeNull();
  });
});

describe('sanitising', () => {
  it('refuses what is not a session', () => {
    for (const value of [null, 42, [], {}, { seed: 'x' }, { seed: 'ABCDEF', genre: 'polka' }]) {
      expect(sanitizeSession(value)).toBeNull();
    }
  });

  it('clamps numbers and drops the unknown', () => {
    const clean = sanitizeSession({
      seed: 'CLEAN1',
      genre: 'techno',
      evil: '<img onerror=alert(1)>',
      macros: { energy: 99, euphoria: 'high', space: Number.NaN },
      mix: { drums: { level: -4, pan: 7, mute: 'yes' } },
      overrides: {
        tempo: 9000,
        drums: { kick: [1, 2, 3], snare: Array(16).fill(5), bazooka: [] },
        instruments: { lead: 'bagpipe' },
        bassline: 'DROP TABLE',
        form: [{ kind: 'drop', bars: 1e9 }, { kind: 'party' }],
      },
      locks: ['tempo', 'door'],
    });
    expect(clean).not.toBeNull();
    expect(clean).not.toHaveProperty('evil');
    expect(clean?.macros.energy).toBe(1);
    expect(clean?.macros.euphoria).toBe(0.5);
    expect(clean?.mix.drums).toEqual({ level: 0, pan: 1, mute: false, solo: false });
    expect(clean?.overrides).toEqual({
      tempo: 220,
      drums: { snare: Array(16).fill(1) },
      form: [{ kind: 'drop', bars: 64 }],
    });
    expect(clean?.locks).toEqual(['tempo']);
  });
});

describe('mixing', () => {
  it('solo silences the others, mute wins over solo', () => {
    const { mix } = createSession();
    expect(isAudible(mix, 'bass')).toBe(true);
    mix.lead.solo = true;
    expect(isAudible(mix, 'bass')).toBe(false);
    expect(isAudible(mix, 'lead')).toBe(true);
    mix.lead.mute = true;
    expect(isAudible(mix, 'lead')).toBe(false);
  });
});

describe('the mood field', () => {
  it('returns a mood exactly at its own position', () => {
    for (const id of MOOD_IDS) {
      const mood: Mood = MOODS[id];
      const blended = blendMacros(fieldPoint(mood.macros), [mood]);
      for (const macro of MACROS) expect(blended[macro]).toBeCloseTo(mood.macros[macro], 5);
    }
  });

  it('spreads the moods out', () => {
    for (const id of MOOD_IDS) {
      const others = Object.fromEntries(Object.entries(MOODS).filter(([key]) => key !== id));
      const nearest = nearestMood(fieldPoint(MOODS[id].macros), others);
      expect(nearest?.distance, `${id} sits on ${nearest?.id}`).toBeGreaterThan(0.02);
    }
  });

  it('moves smoothly', () => {
    let previous = blendMacros({ x: 0, y: 0.5 });
    for (let x = 0.01; x <= 1; x += 0.01) {
      const next = blendMacros({ x, y: 0.5 });
      for (const macro of MACROS) expect(Math.abs(next[macro] - previous[macro])).toBeLessThan(0.2);
      previous = next;
    }
  });

  it('keeps personal settings close to where the drag began', () => {
    const start = { ...blendMacros({ x: 0.4, y: 0.4 }), retro: 1 };
    expect(dragMacros(start, { x: 0.4, y: 0.4 }).retro).toBeCloseTo(1);
    expect(dragMacros(start, { x: 1, y: 1 }).retro).toBeLessThan(0.6);
  });
});

describe('journeys', () => {
  it('starts and ends where it says', () => {
    for (const journey of Object.values(JOURNEYS)) {
      const first = journey.stops[0];
      const last = journey.stops.at(-1);
      expect(journeyAt(journey, 0)).toMatchObject({ x: first?.x, y: first?.y });
      const end = journeyAt(journey, journey.loop ? 0.99999 : 1);
      expect(end.x).toBeCloseTo(last?.x ?? 0, 2);
      expect(end.y).toBeCloseTo(last?.y ?? 0, 2);
      expect(journeyAt(journey, 5).finished).toBe(!journey.loop);
    }
  });

  it('switches genre on the way', () => {
    expect(journeyAt(JOURNEYS.workout, 0.1).genre).toBe('nu-disco');
    expect(journeyAt(JOURNEYS.workout, 0.75).genre).toBe('hardcore');
  });

  it('turns a drawing into evenly timed stops', () => {
    const path = Array.from({ length: 200 }, (_, i) => ({ x: i / 199, y: 0.5 }));
    const journey = journeyFromPath(path, 10);
    expect(journey.stops[0]).toMatchObject({ x: 0, at: 0 });
    expect(journey.stops.at(-1)).toMatchObject({ x: 1, at: 1 });
    expect(journey.stops.length).toBeLessThan(30);
    expect(journeyAt(journey, 0.5).x).toBeCloseTo(0.5, 1);
  });
});

describe('MIDI export', () => {
  it('writes a well-formed file', () => {
    const session = createSession({ seed: 'MIDI01', genre: 'trance' });
    const bytes = songToMidi(createPerformance(compose('MIDI01', 'trance'), session), 136);
    const ascii = (from: number, length: number): string =>
      String.fromCharCode(...bytes.slice(from, from + length));
    expect(ascii(0, 4)).toBe('MThd');
    const view = new DataView(bytes.buffer);
    const trackCount = view.getUint16(10);
    let offset = 14;
    for (let i = 0; i < trackCount; i++) {
      expect(ascii(offset, 4)).toBe('MTrk');
      offset += 8 + view.getUint32(offset + 4);
    }
    expect(offset).toBe(bytes.length);
  });
});
