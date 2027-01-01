import { clamp, mod } from './math';
import type { RhythmOnset } from './notation';
import { parseRhythm } from './notation';
import { pick, type Rng } from './rng';
import type { Scale } from './theory';

/** One bar of melodic gesture: rhythm and movement, no fixed pitches yet. */
export interface Motif {
  start: number;
  notes: readonly MotifNote[];
}
interface MotifNote {
  step: number;
  /** Scale steps relative to the previous structural note. */
  move: number;
  /** Complexity needed for this note. */
  threshold: number;
  /** Decorations do not pull the line away from its path. */
  ornament: boolean;
}

export interface MelodyNote {
  step: number;
  length: number;
  degree: number;
}

/** Eight bars, built from up to four motifs. `null` is a bar of rest. */
export type Phrase = readonly (Motif | null)[];

const DENSE_FORMS = [
  [0, 1, 0, 2, 0, 1, 0, 3],
  [0, 0, 1, 2, 0, 0, 1, 3],
  [0, 1, 2, 1, 0, 1, 2, 3],
  [0, 1, 0, 1, 2, 1, 2, 3],
] as const;
const OPEN_FORMS = [
  [0, null, 1, null, 0, null, 2, 3],
  [0, 1, 0, null, 0, 1, 2, null],
  [0, null, 0, 1, 0, null, 0, 3],
  [0, 1, null, 2, 0, 1, null, 3],
  [0, 1, 0, 2, 0, 1, 0, 3],
] as const;

function createMotif(rng: Rng, rhythm: readonly RhythmOnset[]): Motif {
  const notes: MotifNote[] = [];
  let previous = 0;
  rhythm.forEach(({ step, optional }, i) => {
    let move = 0;
    if (i > 0) {
      // Small steps off the beat, larger gestures on it. A leap is answered by a step back.
      if (Math.abs(previous) >= 3) move = -Math.sign(previous);
      else move = pick(rng, step % 4 ? [-1, -1, 1, 1, 0, 2] : [-2, -1, 1, 2, 3, -3]);
    }
    previous = move;
    const threshold = optional || (i > 0 && step % 4 && rng() < 0.35) ? 0.25 : 0;
    notes.push({ step, move, threshold, ornament: false });
  });
  const used = new Set(rhythm.map((r) => r.step));
  for (let step = 1; step < 16; step++) {
    if (used.has(step) || rng() > 0.35) continue;
    notes.push({ step, move: pick(rng, [-1, 1, 1, 0]), threshold: 0.52 + rng() * 0.45, ornament: true });
  }
  return { start: 4 + Math.floor(rng() * 5), notes: notes.sort((a, b) => a.step - b.step) };
}

export function createPhrase(rng: Rng, rhythms: readonly string[], phrasing: 'dense' | 'open'): Phrase {
  const motifs = Array.from({ length: 4 }, () => createMotif(rng, parseRhythm(pick(rng, rhythms))));
  const form = pick<readonly (number | null)[]>(rng, phrasing === 'dense' ? DENSE_FORMS : OPEN_FORMS);
  return form.map((i) => (i === null ? null : (motifs[i] ?? null)));
}

const LOWEST = 1;
const HIGHEST = 12;

function nearest(from: number, accept: (degree: number) => boolean): number {
  for (let distance = 0; distance <= 4; distance++) {
    for (const candidate of [from - distance, from + distance]) {
      if (candidate >= LOWEST && candidate <= HIGHEST && accept(candidate)) return candidate;
    }
  }
  return from;
}

/**
 * Give a phrase its pitches. Strong beats land on chord tones and everything else on notes of the
 * scale, which is why the melody follows any chord progression, including hand-made ones.
 */
export function realizePhrase(
  phrase: Phrase,
  scale: Scale,
  chordOfBar: (bar: number) => number,
  complexity: number,
): MelodyNote[][] {
  const inScale = (degree: number): boolean => scale.melodic.includes(mod(degree, 7));
  return phrase.map((motif, bar) => {
    if (!motif) return [];
    const chord = chordOfBar(bar);
    const isChordTone = (degree: number): boolean => [0, 2, 4].includes(mod(degree - chord, 7));
    const lastBar = bar === phrase.length - 1;
    let current = motif.start;
    const notes: { step: number; degree: number }[] = [];
    for (const note of motif.notes) {
      if (note.threshold > complexity + 0.1) continue;
      let degree = current + note.move;
      if (degree > 11) degree = 22 - degree;
      if (degree < 2) degree = 4 - degree;
      const strong = !note.ornament && (note.step % 4 === 0 || note.step >= 11 || note.step === 6);
      degree = nearest(degree, strong ? (d) => isChordTone(d) && inScale(d) : inScale);
      if (!inScale(degree)) degree = nearest(degree, inScale);
      degree = clamp(degree, LOWEST, HIGHEST);
      if (!note.ornament) current = degree;
      notes.push({ step: note.step, degree });
    }
    // The phrase ends on a longer note, so it breathes before it starts over.
    if (lastBar) while (notes.length > 1 && (notes.at(-1)?.step ?? 0) > 12) notes.pop();
    return notes.map((note, i) => ({ ...note, length: (notes[i + 1]?.step ?? 16) - note.step }));
  });
}
