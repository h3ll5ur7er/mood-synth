import { mod } from './math';

/**
 * All harmony lives inside one seven-note parent scale and is expressed in scale degrees (0-6).
 * That is what lets every knob, pattern and override be combined freely without leaving the key.
 */
export interface Scale {
  name: string;
  /** Semitones above the tonic for each of the seven degrees. */
  steps: readonly [number, number, number, number, number, number, number];
  /** Degrees a melody may use. Pentatonic and folk scales are subsets of their parent. */
  melodic: readonly number[];
  /** Four-chord loops, ordered from dark to euphoric. */
  progressions: readonly (readonly number[])[];
}

const ALL = [0, 1, 2, 3, 4, 5, 6] as const;

const AEOLIAN = [0, 2, 3, 5, 7, 8, 10] as const;
const IONIAN = [0, 2, 4, 5, 7, 9, 11] as const;
const DORIAN = [0, 2, 3, 5, 7, 9, 10] as const;
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10] as const;

const MINOR_LOOPS = [
  [0, 0, 5, 6],
  [0, 3, 5, 4],
  [0, 5, 3, 6],
  [0, 6, 5, 6],
  [0, 5, 2, 6],
  [5, 6, 0, 0],
  [5, 6, 0, 2],
  [0, 2, 6, 5],
  [5, 2, 6, 0],
  [2, 6, 0, 5],
  [5, 6, 2, 0],
  [2, 0, 5, 6],
  [2, 5, 0, 6],
  [2, 6, 5, 6],
] as const;

const MAJOR_LOOPS = [
  [5, 3, 1, 4],
  [5, 2, 3, 4],
  [1, 4, 2, 5],
  [3, 2, 1, 5],
  [5, 3, 0, 4],
  [0, 5, 1, 4],
  [3, 0, 4, 5],
  [0, 2, 3, 4],
  [0, 5, 3, 4],
  [3, 4, 5, 0],
  [0, 4, 5, 3],
  [3, 0, 3, 4],
] as const;

const DORIAN_LOOPS = [
  [0, 0, 6, 3],
  [0, 1, 0, 3],
  [0, 3, 0, 3],
  [0, 6, 3, 0],
  [0, 3, 6, 3],
  [0, 2, 3, 6],
  [2, 3, 0, 6],
  [2, 6, 0, 3],
  [6, 3, 2, 3],
] as const;

const PHRYGIAN_LOOPS = [
  [0, 1, 0, 1],
  [0, 0, 1, 6],
  [0, 6, 1, 0],
  [0, 1, 2, 1],
  [0, 5, 1, 0],
  [5, 1, 0, 2],
  [2, 1, 5, 0],
] as const;

const HARMONIC_LOOPS = [
  [0, 3, 4, 0],
  [0, 5, 4, 0],
  [0, 0, 3, 4],
  [0, 3, 5, 4],
  [5, 4, 0, 3],
  [5, 3, 0, 4],
] as const;

const LYDIAN_LOOPS = [
  [5, 1, 0, 6],
  [0, 6, 5, 1],
  [0, 1, 0, 1],
  [0, 1, 5, 4],
  [0, 4, 1, 0],
  [0, 4, 5, 1],
] as const;

const MIXOLYDIAN_LOOPS = [
  [5, 6, 0, 3],
  [0, 4, 3, 6],
  [0, 6, 3, 0],
  [0, 3, 6, 3],
  [3, 6, 0, 0],
  [0, 6, 0, 3],
] as const;

export const SCALES = {
  aeolian: { name: 'Minor', steps: AEOLIAN, melodic: ALL, progressions: MINOR_LOOPS },
  dorian: { name: 'Dorian', steps: DORIAN, melodic: ALL, progressions: DORIAN_LOOPS },
  phrygian: { name: 'Phrygian', steps: PHRYGIAN, melodic: ALL, progressions: PHRYGIAN_LOOPS },
  harmonic: {
    name: 'Harmonic minor',
    steps: [0, 2, 3, 5, 7, 8, 11],
    melodic: ALL,
    progressions: HARMONIC_LOOPS,
  },
  ionian: { name: 'Major', steps: IONIAN, melodic: ALL, progressions: MAJOR_LOOPS },
  lydian: { name: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11], melodic: ALL, progressions: LYDIAN_LOOPS },
  mixolydian: {
    name: 'Mixolydian',
    steps: [0, 2, 4, 5, 7, 9, 10],
    melodic: ALL,
    progressions: MIXOLYDIAN_LOOPS,
  },
  spanish: {
    name: 'Phrygian dominant',
    steps: [0, 1, 4, 5, 7, 8, 10],
    melodic: ALL,
    progressions: [
      [0, 1, 0, 1],
      [0, 0, 1, 6],
      [0, 3, 1, 0],
      [3, 1, 0, 6],
    ],
  },
  byzantine: {
    name: 'Double harmonic',
    steps: [0, 1, 4, 5, 7, 8, 11],
    melodic: ALL,
    progressions: [
      [0, 1, 0, 1],
      [0, 3, 1, 0],
      [0, 1, 3, 2],
    ],
  },
  minorPentatonic: {
    name: 'Minor pentatonic',
    steps: AEOLIAN,
    melodic: [0, 2, 3, 4, 6],
    progressions: MINOR_LOOPS,
  },
  majorPentatonic: {
    name: 'Major pentatonic',
    steps: IONIAN,
    melodic: [0, 1, 2, 4, 5],
    progressions: MAJOR_LOOPS,
  },
  hirajoshi: {
    name: 'Hirajoshi',
    steps: AEOLIAN,
    melodic: [0, 1, 2, 4, 5],
    progressions: MINOR_LOOPS,
  },
  insen: { name: 'In-sen', steps: PHRYGIAN, melodic: [0, 1, 3, 4, 6], progressions: PHRYGIAN_LOOPS },
  yo: { name: 'Yo', steps: DORIAN, melodic: [0, 1, 3, 4, 5], progressions: DORIAN_LOOPS },
} as const satisfies Record<string, Scale>;

export type ScaleId = keyof typeof SCALES;
export const SCALE_IDS = Object.keys(SCALES) as ScaleId[];

export const KEY_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;

/** Chord colours as stacks of scale degrees above the chord root. */
export const CHORD_COLORS = {
  triad: { name: 'Triad', stack: [0, 2, 4] },
  seventh: { name: 'Seventh', stack: [0, 2, 4, 6] },
  ninth: { name: 'Ninth', stack: [0, 2, 4, 6, 8] },
  add9: { name: 'Add 9', stack: [0, 2, 4, 8] },
  sus2: { name: 'Sus 2', stack: [0, 1, 4] },
  sus4: { name: 'Sus 4', stack: [0, 3, 4] },
  power: { name: 'Power', stack: [0, 4, 7] },
} as const satisfies Record<string, { name: string; stack: readonly number[] }>;

export type ChordColor = keyof typeof CHORD_COLORS;
export const CHORD_COLOR_IDS = Object.keys(CHORD_COLORS) as ChordColor[];

/** MIDI note of a scale degree. Degrees outside 0-6 wrap into other octaves. */
export const degreeToMidi = (base: number, scale: Scale, degree: number): number =>
  base + scale.steps[mod(degree, 7) as 0] + 12 * Math.floor(degree / 7);

export type TriadQuality = 'major' | 'minor' | 'diminished' | 'augmented' | 'other';

export function triadQuality(scale: Scale, degree: number): TriadQuality {
  const root = degreeToMidi(0, scale, degree);
  const third = degreeToMidi(0, scale, degree + 2) - root;
  const fifth = degreeToMidi(0, scale, degree + 4) - root;
  if (fifth === 7) return third === 4 ? 'major' : third === 3 ? 'minor' : 'other';
  if (third === 3 && fifth === 6) return 'diminished';
  if (third === 4 && fifth === 8) return 'augmented';
  return 'other';
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const QUALITY_SUFFIX: Record<TriadQuality, string> = {
  major: '',
  minor: 'm',
  diminished: 'dim',
  augmented: 'aug',
  other: '♭5',
};

/** Human names for a chord, such as `Am` and `vi`. */
export function chordName(key: number, scale: Scale, degree: number): { name: string; numeral: string } {
  const quality = triadQuality(scale, degree);
  const numeral = NUMERALS[mod(degree, 7)] ?? '';
  const root = KEY_NAMES[mod(key + degreeToMidi(0, scale, degree), 12)] ?? '';
  return {
    name: root + QUALITY_SUFFIX[quality],
    numeral: quality === 'minor' || quality === 'diminished' ? numeral.toLowerCase() : numeral,
  };
}

/**
 * Voice a sequence of chords so that neighbouring chords share or barely move their notes.
 * Returns ascending MIDI notes per chord, kept inside [low, low + 16).
 */
export function voiceProgression(chords: readonly (readonly number[])[], low: number): number[][] {
  let previous: number[] | null = null;
  return chords.map((notes) => {
    const inversions: number[][] = [];
    for (let start = low; start < low + 12; start++) {
      if (!notes.some((n) => mod(n - start, 12) === 0)) continue;
      const voiced = notes.map((n) => start + mod(n - start, 12)).sort((a, b) => a - b);
      inversions.push([...new Set(voiced)]);
    }
    const target = previous ?? [low + 3, low + 7, low + 11];
    const center = target.reduce((a, b) => a + b, 0) / target.length;
    const distance = (v: number[]): number => {
      const leading = v.reduce((sum, n) => sum + Math.min(...target.map((t) => Math.abs(t - n))), 0);
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      return leading + Math.abs(mean - center) * 0.8;
    };
    const best = inversions.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    previous = best;
    return best;
  });
}
