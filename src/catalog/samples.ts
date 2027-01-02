/**
 * Recipes for the sampled half of the sound engine. Nothing is downloaded: every recipe is rendered
 * once by the DSP code in `src/audio/dsp` and cached, so a note costs one buffer source.
 */
export type SpectrumId =
  'saw' | 'softSaw' | 'strings' | 'ah' | 'ooh' | 'organ' | 'glass' | 'brass' | 'hollow';

/** Several detuned voices of one waveform, looped without a seam. */
export interface EnsembleSpec {
  kind: 'ensemble';
  spectrum: SpectrumId;
  voices: number;
  /** Detune of the outermost voices in cents. */
  spread: number;
  /** Vibrato depth in cents, different in every voice. */
  vibrato: number;
  roots: readonly number[];
}

/** A struck object: decaying partials plus a short strike noise. */
export interface ModalSpec {
  kind: 'modal';
  /** [frequency ratio, level, decay in seconds] */
  partials: readonly (readonly [number, number, number])[];
  /** Level of the strike noise. */
  strike: number;
  /** Low-pass for the strike noise in Hz. */
  strikeTone: number;
  /** How much faster high notes decay. 0 keeps all notes equally long. */
  damping: number;
  seconds: number;
  roots: readonly number[];
}

/** A plucked string (Karplus-Strong). */
export interface StringSpec {
  kind: 'string';
  /** Brightness of the pluck, 0-1. */
  brightness: number;
  /** Time for the string to fade by 60 dB at the lowest root, in seconds. */
  ring: number;
  /** Pluck position along the string, 0-0.5. */
  position: number;
  /** Damping of high partials, 0-1. */
  damping: number;
  seconds: number;
  roots: readonly number[];
}

/**
 * Electric pianos: sines bent by other sines. Live FM is among the most expensive things a browser can
 * synthesise, and a keyboard player uses ten fingers, so these are rendered once.
 */
export interface FmSpec {
  kind: 'fm';
  /** [modulator ratio, depth, depth decay in seconds, depth that stays, level] */
  pairs: readonly (readonly [number, number, number, number, number])[];
  /** Time constant of the natural decay at middle C, in seconds. */
  decay: number;
  seconds: number;
  roots: readonly number[];
}

export type SampleSpec = EnsembleSpec | ModalSpec | StringSpec | FmSpec;

const WIDE = [33, 45, 57, 69, 81] as const;
const MID = [45, 57, 69, 81] as const;
const HIGH = [57, 69, 81, 93] as const;
const LOW = [28, 36, 44] as const;

/** Harmonic partials with the slight stretch of stiff piano strings. */
function pianoPartials(count: number, tilt: number, decay: number): [number, number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    return [n * Math.sqrt(1 + 0.00038 * n * n), 1 / n ** tilt, decay / (1 + 0.32 * i)];
  });
}

export const SAMPLES = {
  supersaw: { kind: 'ensemble', spectrum: 'saw', voices: 7, spread: 15, vibrato: 0, roots: WIDE },
  wideSaw: { kind: 'ensemble', spectrum: 'softSaw', voices: 7, spread: 26, vibrato: 3, roots: WIDE },
  strings: { kind: 'ensemble', spectrum: 'strings', voices: 7, spread: 11, vibrato: 9, roots: WIDE },
  choir: { kind: 'ensemble', spectrum: 'ah', voices: 7, spread: 13, vibrato: 16, roots: MID },
  ooh: { kind: 'ensemble', spectrum: 'ooh', voices: 6, spread: 10, vibrato: 14, roots: MID },
  organ: { kind: 'ensemble', spectrum: 'organ', voices: 3, spread: 4, vibrato: 5, roots: WIDE },
  glass: { kind: 'ensemble', spectrum: 'glass', voices: 5, spread: 9, vibrato: 4, roots: MID },
  brass: { kind: 'ensemble', spectrum: 'brass', voices: 5, spread: 9, vibrato: 4, roots: WIDE },
  hollow: { kind: 'ensemble', spectrum: 'hollow', voices: 4, spread: 12, vibrato: 7, roots: WIDE },
  grand: {
    kind: 'modal',
    partials: pianoPartials(22, 1.25, 2.6),
    strike: 0.1,
    strikeTone: 2600,
    damping: 0.55,
    seconds: 3.6,
    roots: [36, 48, 60, 72, 84],
  },
  felt: {
    kind: 'modal',
    partials: pianoPartials(9, 2.1, 2.9),
    strike: 0.16,
    strikeTone: 700,
    damping: 0.5,
    seconds: 3.6,
    roots: [36, 48, 60, 72, 84],
  },
  tines: {
    kind: 'fm',
    pairs: [
      [1, 1.1, 0.5, 0.13, 0.62],
      [14, 0.5, 0.07, 0, 0.12],
    ],
    decay: 1.9,
    seconds: 3.6,
    roots: [36, 48, 60, 72, 84],
  },
  reeds: {
    kind: 'fm',
    pairs: [
      [2, 1.5, 0.3, 0.45, 0.5],
      [3, 0.4, 0.2, 0.1, 0.16],
    ],
    decay: 1.4,
    seconds: 3,
    roots: [36, 48, 60, 72, 84],
  },
  marimba: {
    kind: 'modal',
    partials: [
      [1, 1, 0.5],
      [3.93, 0.28, 0.13],
      [9.24, 0.1, 0.05],
    ],
    strike: 0.12,
    strikeTone: 1800,
    damping: 0.6,
    seconds: 1.4,
    roots: MID,
  },
  kalimba: {
    kind: 'modal',
    partials: [
      [1, 1, 0.9],
      [2.01, 0.06, 0.5],
      [5.42, 0.16, 0.16],
      [8.9, 0.07, 0.07],
    ],
    strike: 0.2,
    strikeTone: 3200,
    damping: 0.5,
    seconds: 1.8,
    roots: HIGH,
  },
  bell: {
    kind: 'modal',
    partials: [
      [0.5, 0.3, 2.6],
      [1, 1, 2.2],
      [1.19, 0.34, 1.4],
      [1.5, 0.22, 1.1],
      [2, 0.55, 1.4],
      [2.76, 0.24, 0.8],
      [4.07, 0.16, 0.5],
      [5.4, 0.1, 0.3],
    ],
    strike: 0.04,
    strikeTone: 6000,
    damping: 0.3,
    seconds: 3.4,
    roots: HIGH,
  },
  glock: {
    kind: 'modal',
    partials: [
      [1, 1, 1.1],
      [2.76, 0.4, 0.5],
      [5.4, 0.22, 0.24],
      [8.93, 0.1, 0.1],
    ],
    strike: 0.08,
    strikeTone: 9000,
    damping: 0.3,
    seconds: 2,
    roots: HIGH,
  },
  vibes: {
    kind: 'modal',
    partials: [
      [1, 1, 1.9],
      [3.99, 0.2, 0.6],
      [10.2, 0.05, 0.12],
    ],
    strike: 0.05,
    strikeTone: 1600,
    damping: 0.4,
    seconds: 3,
    roots: MID,
  },
  steelDrum: {
    kind: 'modal',
    partials: [
      [1, 1, 0.6],
      [2, 0.7, 0.42],
      [3.02, 0.42, 0.3],
      [4.1, 0.22, 0.2],
      [5.35, 0.14, 0.12],
    ],
    strike: 0.07,
    strikeTone: 4200,
    damping: 0.4,
    seconds: 1.6,
    roots: HIGH,
  },
  log: {
    kind: 'modal',
    partials: [
      [1, 1, 0.34],
      [2.02, 0.5, 0.14],
      [3.1, 0.34, 0.07],
      [5.2, 0.2, 0.035],
    ],
    strike: 0.14,
    strikeTone: 900,
    damping: 0.2,
    seconds: 1.5,
    roots: LOW,
  },
  nylon: {
    kind: 'string',
    brightness: 0.42,
    ring: 3.2,
    position: 0.28,
    damping: 0.42,
    seconds: 2.4,
    roots: WIDE,
  },
  steel: { kind: 'string', brightness: 0.8, ring: 5, position: 0.14, damping: 0.18, seconds: 3, roots: WIDE },
  harp: { kind: 'string', brightness: 0.55, ring: 5, position: 0.42, damping: 0.3, seconds: 3, roots: MID },
  koto: {
    kind: 'string',
    brightness: 0.9,
    ring: 2.6,
    position: 0.08,
    damping: 0.24,
    seconds: 2.2,
    roots: MID,
  },
  muted: {
    kind: 'string',
    brightness: 0.5,
    ring: 0.5,
    position: 0.12,
    damping: 0.6,
    seconds: 0.7,
    roots: WIDE,
  },
  upright: {
    kind: 'string',
    brightness: 0.3,
    ring: 2.2,
    position: 0.3,
    damping: 0.66,
    seconds: 2,
    roots: LOW,
  },
  picked: {
    kind: 'string',
    brightness: 0.75,
    ring: 3.4,
    position: 0.1,
    damping: 0.36,
    seconds: 2.4,
    roots: LOW,
  },
} as const satisfies Record<string, SampleSpec>;

export type SampleId = keyof typeof SAMPLES;
