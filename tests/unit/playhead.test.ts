import { describe, expect, it } from 'vitest';
import { GENRE_IDS } from '../../src/catalog/genres';
import { compose } from '../../src/core/compose';
import { createPerformance, performStep } from '../../src/core/perform';
import { endOfStretch, nextBar, samePlace, startsChord, type Playhead } from '../../src/core/playhead';
import { createSession, followUp, type Session } from '../../src/core/session';

function playhead(bar: number, more: Partial<Session> = {}): Playhead {
  const session = createSession({ seed: 'HEAD01', genre: 'trance', ...more });
  return { session, song: compose(session.seed, session.genre, session.overrides), bar };
}

describe('moving on', () => {
  it('walks through the song and continues with a new one', () => {
    const last = playhead(0).song.bars - 1;
    expect(nextBar(playhead(3), 'NEXT01').bar).toBe(4);
    const next = nextBar(playhead(last), 'NEXT01');
    expect(next).toMatchObject({ bar: 0, session: { seed: 'NEXT01' }, song: { seed: 'NEXT01' } });
  });

  it('starts the same song over when it is not endless', () => {
    const last = playhead(0).song.bars - 1;
    expect(nextBar(playhead(last, { endless: false }), 'NEXT01')).toMatchObject({
      bar: 0,
      song: { seed: 'HEAD01' },
    });
  });

  it('repeats a section on hold', () => {
    const { sections } = playhead(0).song;
    const drop = sections.find((section) => section.kind === 'drop');
    if (!drop) throw new Error('no drop');
    expect(nextBar(playhead(drop.start + drop.bars - 1, { hold: true }), 'NEXT01').bar).toBe(drop.start);
  });

  it('leaves re-rolls behind with the old song', () => {
    const session = createSession({ overrides: { rolls: { bass: 2 }, key: 4 } });
    expect(followUp(session, 'NEXT01').overrides).toEqual({ key: 4 });
  });
});

describe('recording in stretches', () => {
  it.each(GENRE_IDS)('covers %s without gaps, cutting only between chords', (genre) => {
    const session = createSession({ seed: 'CUTS01', genre });
    const song = compose(session.seed, genre);
    let bar = 0;
    while (bar < song.bars) {
      const end = endOfStretch({ session, song, bar }, 8);
      expect(end).toBeGreaterThan(bar);
      expect(end - bar).toBeLessThanOrEqual(8);
      if (end < song.bars) expect(startsChord(song, end)).toBe(true);
      bar = end;
    }
    expect(bar).toBe(song.bars);
  });

  it('keeps long chords in one piece and stops where a held section repeats', () => {
    const long = playhead(0, { overrides: { barsPerChord: 4 } });
    expect(endOfStretch(long, 1)).toBe(4);
    const drop = long.song.sections.find((section) => section.kind === 'drop');
    if (!drop) throw new Error('no drop');
    expect(endOfStretch(playhead(drop.start + 4, { hold: true }), 64)).toBe(drop.start + drop.bars);
  });
});

describe('joining in the middle', () => {
  it('finds the matching section of a song with another shape', () => {
    const club = playhead(0).song;
    const tape = compose('OTHER1', 'lo-fi');
    const drop = club.sections.find((section) => section.kind === 'drop');
    const there = tape.sections.find((section) => section.kind === 'drop');
    expect(samePlace(club, (drop?.start ?? 0) + 2, tape)).toBe((there?.start ?? 0) + 2);
    expect(samePlace(club, 7, club)).toBe(7);
  });

  it('brings in the pad that should already be sounding', () => {
    const { session, song } = playhead(0, { overrides: { barsPerChord: 4 } });
    const performance = createPerformance(song, session);
    const pads = (resume: boolean) =>
      performStep(performance, 1, 8, resume).notes.filter((n) => n.channel === 'pad');
    expect(pads(false)).toHaveLength(0);
    expect(pads(true).length).toBeGreaterThan(2);
    expect(pads(true)[0]?.length).toBeCloseTo(40 * 0.98);
  });
});
