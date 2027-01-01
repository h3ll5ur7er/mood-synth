/**
 * Tiny text notations for rhythms, so genres read like tracker rows. One character is one
 * sixteenth note. Spaces and bars `|` are ignored. Patterns are 16 or 32 steps long.
 *
 * Drums   X accent   x normal   o soft   g ghost   . rest
 *         ? only when Complexity is up          , ghost only when Complexity is up
 *         2 3 4 6 rolls: that many hits squeezed into the step
 *
 * Notes   R root   T third   F fifth   S seventh   O octave   L fifth below   A walk to the next chord
 *         X the whole chord
 *         lower case: only when Complexity is up    - hold    . rest
 */
export const STEPS_PER_BAR = 16;

/** Complexity above which optional notes appear. */
const OPTIONAL_THRESHOLD = 0.42;

export interface DrumHit {
  velocity: number;
  /** Complexity needed for this hit to sound. */
  threshold: number;
  /** Number of evenly spaced hits inside the step. */
  ratchet: number;
}

export type DrumPattern = readonly (DrumHit | null)[];

const DRUM_SYMBOLS: Record<string, DrumHit> = {
  X: { velocity: 1, threshold: 0, ratchet: 1 },
  x: { velocity: 0.78, threshold: 0, ratchet: 1 },
  o: { velocity: 0.52, threshold: 0, ratchet: 1 },
  g: { velocity: 0.28, threshold: 0, ratchet: 1 },
  '?': { velocity: 0.62, threshold: OPTIONAL_THRESHOLD, ratchet: 1 },
  ',': { velocity: 0.28, threshold: OPTIONAL_THRESHOLD, ratchet: 1 },
  '2': { velocity: 0.62, threshold: 0, ratchet: 2 },
  '3': { velocity: 0.62, threshold: 0, ratchet: 3 },
  '4': { velocity: 0.58, threshold: 0, ratchet: 4 },
  '6': { velocity: 0.52, threshold: 0, ratchet: 6 },
};

const clean = (source: string): string => source.replace(/[\s|]/g, '');

function assertLength(source: string, steps: string): void {
  if (steps.length !== 16 && steps.length !== 32) {
    throw new Error(`Pattern "${source}" has ${steps.length} steps, expected 16 or 32`);
  }
}

export function parseDrums(source: string): DrumPattern {
  const steps = clean(source);
  assertLength(source, steps);
  return [...steps].map((symbol) => {
    if (symbol === '.') return null;
    const hit = DRUM_SYMBOLS[symbol];
    if (!hit) throw new Error(`Unknown drum symbol "${symbol}" in "${source}"`);
    return hit;
  });
}

/** Turn a row of velocities, as edited in the step grid, into a pattern. */
export const drumsFromVelocities = (row: readonly number[]): DrumPattern =>
  row.map((velocity) => (velocity > 0 ? { velocity, threshold: 0, ratchet: 1 } : null));

export type ChordTone = 'root' | 'third' | 'fifth' | 'seventh' | 'octave' | 'lowFifth' | 'approach';

export interface NoteCell {
  step: number;
  /** Length in steps. */
  length: number;
  tone: ChordTone;
  threshold: number;
  /** True when the pattern explicitly holds the note. */
  held: boolean;
}

export interface NotePattern {
  steps: number;
  cells: readonly NoteCell[];
}

const TONES: Record<string, ChordTone> = {
  R: 'root',
  X: 'root',
  T: 'third',
  F: 'fifth',
  S: 'seventh',
  O: 'octave',
  L: 'lowFifth',
  A: 'approach',
};

export function parseNotes(source: string): NotePattern {
  const steps = clean(source);
  assertLength(source, steps);
  const cells: NoteCell[] = [];
  for (let i = 0; i < steps.length; i++) {
    const symbol = steps[i] as string;
    if (symbol === '.' || symbol === '-') continue;
    const tone = TONES[symbol.toUpperCase()];
    if (!tone) throw new Error(`Unknown note symbol "${symbol}" in "${source}"`);
    let length = 1;
    while (steps[i + length] === '-') length++;
    cells.push({
      step: i,
      length,
      tone,
      threshold: symbol === symbol.toLowerCase() ? OPTIONAL_THRESHOLD : 0,
      held: length > 1,
    });
  }
  return { steps: steps.length, cells };
}

/** Steps with a melody onset. `X` is structural, `x` optional. */
export interface RhythmOnset {
  step: number;
  optional: boolean;
}

export function parseRhythm(source: string): readonly RhythmOnset[] {
  const steps = clean(source);
  if (steps.length !== 16) throw new Error(`Rhythm "${source}" has ${steps.length} steps, expected 16`);
  return [...steps].flatMap((symbol, step) => {
    if (symbol === '.') return [];
    if (symbol !== 'X' && symbol !== 'x') throw new Error(`Unknown rhythm symbol "${symbol}"`);
    return [{ step, optional: symbol === 'x' }];
  });
}
