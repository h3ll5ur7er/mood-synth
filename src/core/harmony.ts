import type { Song } from './compose';
import { clamp, mod } from './math';
import { realizePhrase, type MelodyNote } from './melody';
import { CHORD_COLORS, degreeToMidi, SCALES, voiceProgression, type Scale, type ScaleId } from './theory';

/** The harmony that sounds right now: a scale, a loop of chords and everything voiced from it. */
export interface Harmony {
  scaleId: ScaleId;
  scale: Scale;
  /** Chord roots as scale degrees. */
  progression: readonly number[];
  /** Full chords for the chord channel, one list of MIDI notes per entry of the progression. */
  voicings: readonly (readonly number[])[];
  /** Plain chords for arpeggios. */
  triads: readonly (readonly number[])[];
  /** Melody notes per bar. Loops. */
  melody: readonly (readonly MelodyNote[])[];
}

/** Builds and breaks use a sister progression, so the drop has somewhere to come home from. */
export type Part = 0 | 1;

const CHORD_FLOOR = 53;
const cache = new WeakMap<Song, Map<string, Harmony>>();

export function pickScale(song: Song, euphoria: number): ScaleId {
  const index = clamp(Math.floor(euphoria * song.scales.length), 0, song.scales.length - 1);
  return song.scales[index] as ScaleId;
}

export function pickProgression(song: Song, scale: Scale, euphoria: number, part: Part): readonly number[] {
  if (song.progression) return song.progression;
  const loops = scale.progressions;
  const spread = Math.max(loops.length - 2, 1);
  const index = Math.round(euphoria * spread + song.jitter[part] * 1.6 - 0.3);
  return loops[clamp(index, 0, loops.length - 1)] as readonly number[];
}

export function resolveHarmony(song: Song, euphoria: number, complexity: number, part: Part): Harmony {
  const scaleId = pickScale(song, euphoria);
  const scale: Scale = SCALES[scaleId];
  const progression = pickProgression(song, scale, euphoria, part);
  const detail = Math.round(complexity * 16) / 16;
  const extended = complexity > 0.68 && song.color === 'triad';

  const cacheKey = `${scaleId}|${progression.join()}|${detail}|${extended}`;
  let bySong = cache.get(song);
  if (!bySong) cache.set(song, (bySong = new Map()));
  const known = bySong.get(cacheKey);
  if (known) return known;

  const note = (degree: number): number => degreeToMidi(song.base, scale, degree);
  const stack: readonly number[] = CHORD_COLORS[extended ? 'seventh' : song.color].stack;
  // Five notes in one octave turn to mud. The bass has the root, so the chord can let it go.
  const voiced = stack.length > 4 ? stack.slice(1) : stack;
  const chordAt = (bar: number): number =>
    progression[mod(Math.floor(bar / song.barsPerChord), progression.length)] as number;
  const phraseBars = song.phrase.length;
  const cycles = Math.max(1, Math.ceil((progression.length * song.barsPerChord) / phraseBars));

  const harmony: Harmony = {
    scaleId,
    scale,
    progression,
    voicings: voiceProgression(
      progression.map((root) => voiced.map((offset) => note(root + offset))),
      CHORD_FLOOR,
    ),
    triads: voiceProgression(
      progression.map((root) => stack.slice(0, 4).map((offset) => note(root + offset))),
      CHORD_FLOOR,
    ),
    melody: Array.from({ length: cycles }, (_, cycle) =>
      realizePhrase(song.phrase, scale, (bar) => chordAt(cycle * phraseBars + bar), detail),
    ).flat(),
  };
  bySong.set(cacheKey, harmony);
  return harmony;
}
