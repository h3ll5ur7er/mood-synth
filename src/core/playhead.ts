import { locate, matchSection } from './arrangement';
import { compose, type Song } from './compose';
import { followUp, type Session } from './session';

/** A bar in a song, together with the session it is played from. */
export interface Playhead {
  session: Session;
  song: Song;
  bar: number;
}

/**
 * The bar that follows. Sections repeat on Hold, and an endless session continues with a new song
 * made from `nextSeed`. Live playback and the recorder both walk this way, so they always agree.
 */
export function nextBar(head: Playhead, nextSeed: string): Playhead {
  const { session, song, bar } = head;
  const { section } = locate(song.sections, bar);
  if (session.hold && bar === section.start + section.bars - 1) return { ...head, bar: section.start };
  if (bar + 1 < song.bars) return { ...head, bar: bar + 1 };
  if (!session.endless) return { ...head, bar: 0 };
  const next = followUp(session, nextSeed);
  return { session: next, song: compose(next.seed, next.genre, next.overrides), bar: 0 };
}

/** Do all long notes end before this bar? Then it is a good place for a cut. */
export function startsChord(song: Song, bar: number): boolean {
  return locate(song.sections, bar).bar % song.barsPerChord === 0;
}

/**
 * Where a recording that starts here should end (exclusive): after at least one chord, at most
 * about `bars` later, always on the edge of a chord, and never past a repeat or the end of the song.
 */
export function endOfStretch({ session, song, bar }: Playhead, bars: number): number {
  const { section } = locate(song.sections, bar);
  const limit = session.hold ? section.start + section.bars : song.bars;
  let end = bar + 1;
  for (let candidate = bar + 1; candidate <= limit; candidate++) {
    const isEdge = candidate === limit || startsChord(song, candidate);
    if (!isEdge) continue;
    if (end > bar + 1 && candidate - bar > bars) break;
    end = candidate;
  }
  return end;
}

const shapeOf = (song: Song): string => song.sections.map((x) => `${x.kind}${x.bars}`).join();

/** The matching bar of another song. Songs can have different shapes, so stay in the same section. */
export function samePlace(song: Song, bar: number, other: Song): number {
  if (shapeOf(song) === shapeOf(other)) return bar;
  const here = locate(song.sections, bar);
  const there = matchSection(other.sections, here.section.kind);
  return there.start + Math.min(here.bar, there.bars - 1);
}
