import type { MelodicChannel } from '../core/channels';
import type { SampleId } from './samples';

export type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square' | 'pulse25' | 'pulse12';

interface LayerBase {
  level: number;
  /** Semitones above the played note. */
  semitones?: number;
}
export interface OscLayer extends LayerBase {
  type: 'osc';
  wave: Wave;
  cents?: number;
  pan?: number;
}
/** Two-operator FM: a sine carrier bent by a sine modulator whose depth decays. */
export interface FmLayer extends LayerBase {
  type: 'fm';
  ratio: number;
  index: number;
  decay: number;
  /** Share of the index that stays while the note is held. */
  sustain: number;
}
export interface SampleLayer extends LayerBase {
  type: 'sample';
  sample: SampleId;
}
export interface NoiseLayer extends LayerBase {
  type: 'noise';
  /** Band centre in Hz. */
  tone: number;
  decay: number;
}
export type Layer = OscLayer | FmLayer | SampleLayer | NoiseLayer;

export interface Patch {
  name: string;
  /** Channels that offer this patch first. Any patch can still play anywhere. */
  roles: readonly MelodicChannel[];
  layers: readonly Layer[];
  filter: {
    cutoff: number;
    q: number;
    /** Octaves the filter opens at note start. */
    env: number;
    decay: number;
    /** 1 makes the cutoff follow the pitch fully. */
    track: number;
  };
  amp: { attack: number; decay: number; sustain: number; release: number };
  /** Low-frequency movement. `rate` is in Hz, or in steps per cycle when `synced`. */
  lfo?: { target: 'filter' | 'amp' | 'pitch'; rate: number; synced?: boolean; depth: number };
  vibrato?: number;
  drive?: number;
  /** Seconds to slide from the previous note of the same channel. */
  glide?: number;
  /** Cycle through the chord quickly, the way old sound chips fake harmony. */
  chipChord?: boolean;
}

const osc = (wave: Wave, level: number, more: Partial<OscLayer> = {}): OscLayer => ({
  type: 'osc',
  wave,
  level,
  ...more,
});
const fm = (
  ratio: number,
  index: number,
  decay: number,
  level: number,
  more: Partial<FmLayer> = {},
): FmLayer => ({
  type: 'fm',
  ratio,
  index,
  decay,
  level,
  sustain: 0.2,
  ...more,
});
const sample = (id: SampleId, level = 1, semitones = 0): SampleLayer => ({
  type: 'sample',
  sample: id,
  level,
  semitones,
});
const noise = (tone: number, decay: number, level: number): NoiseLayer => ({
  type: 'noise',
  tone,
  decay,
  level,
});
const filter = (cutoff: number, q = 0.8, env = 0, decay = 0.15, track = 0.3): Patch['filter'] => ({
  cutoff,
  q,
  env,
  decay,
  track,
});
const amp = (attack: number, decay: number, sustain: number, release: number): Patch['amp'] => ({
  attack,
  decay,
  sustain,
  release,
});
const detuned = (wave: Wave, level: number, cents: number): OscLayer[] => [
  osc(wave, level, { cents: -cents, pan: -0.5 }),
  osc(wave, level, { cents, pan: 0.5 }),
];

const BASS: readonly MelodicChannel[] = ['bass'];
const KEYS: readonly MelodicChannel[] = ['chords', 'arp', 'lead'];
const PAD: readonly MelodicChannel[] = ['pad', 'chords'];
const STAB: readonly MelodicChannel[] = ['chords'];
const PLUCK: readonly MelodicChannel[] = ['arp', 'lead', 'chords'];
const LEAD: readonly MelodicChannel[] = ['lead', 'arp'];

export const PATCHES = {
  // Bass ------------------------------------------------------------------------------------------
  'sub-bass': {
    name: 'Sub',
    roles: BASS,
    layers: [osc('sine', 0.85), osc('triangle', 0.3)],
    filter: filter(420),
    amp: amp(0.008, 0.3, 0.9, 0.07),
  },
  'round-bass': {
    name: 'Round',
    roles: BASS,
    layers: [osc('triangle', 0.6), osc('sine', 0.5), osc('sawtooth', 0.1)],
    filter: filter(520, 1, 1.4, 0.12),
    amp: amp(0.006, 0.25, 0.7, 0.07),
  },
  'saw-bass': {
    name: 'Analog saw',
    roles: BASS,
    layers: [osc('sawtooth', 0.5), osc('sine', 0.55)],
    filter: filter(380, 2, 2.3, 0.1),
    amp: amp(0.003, 0.12, 0.62, 0.035),
  },
  'square-bass': {
    name: 'Square',
    roles: BASS,
    layers: [osc('square', 0.34), osc('sine', 0.5)],
    filter: filter(420, 1.6, 2, 0.1),
    amp: amp(0.003, 0.12, 0.65, 0.035),
  },
  'rolling-bass': {
    name: 'Rolling',
    roles: BASS,
    layers: [osc('sawtooth', 0.48), osc('sine', 0.6)],
    filter: filter(300, 4, 2.6, 0.05),
    amp: amp(0.002, 0.07, 0.4, 0.02),
  },
  'reese-bass': {
    name: 'Reese',
    roles: BASS,
    layers: [...detuned('sawtooth', 0.3, 17), osc('sine', 0.7)],
    filter: filter(480, 1.5, 0.7, 0.3),
    amp: amp(0.01, 0.3, 0.92, 0.06),
    lfo: { target: 'filter', rate: 0.35, depth: 0.5 },
  },
  'acid-bass': {
    name: 'Acid',
    roles: ['bass', 'arp'],
    layers: [osc('sawtooth', 0.6)],
    filter: filter(260, 13, 3, 0.11, 0.5),
    amp: amp(0.002, 0.14, 0.5, 0.025),
    drive: 1.4,
    glide: 0.045,
  },
  'fm-bass': {
    name: 'FM',
    roles: BASS,
    layers: [fm(1, 3.2, 0.14, 0.7), osc('sine', 0.4)],
    filter: filter(2600),
    amp: amp(0.002, 0.25, 0.6, 0.05),
  },
  'pluck-bass': {
    name: 'Pluck',
    roles: BASS,
    layers: [osc('sawtooth', 0.45), osc('triangle', 0.4)],
    filter: filter(260, 1.4, 3.2, 0.07),
    amp: amp(0.002, 0.16, 0.3, 0.05),
  },
  'slap-bass': {
    name: 'Slap',
    roles: BASS,
    layers: [sample('picked', 0.9), fm(2, 2.4, 0.05, 0.3), osc('sine', 0.25)],
    filter: filter(2400, 1.2, 1.2, 0.08),
    amp: amp(0.002, 0.4, 0.6, 0.05),
  },
  'upright-bass': {
    name: 'Upright',
    roles: BASS,
    layers: [sample('upright', 1), osc('sine', 0.28)],
    filter: filter(1300),
    amp: amp(0.004, 0.6, 0.55, 0.1),
  },
  'bass-808': {
    name: '808',
    roles: BASS,
    layers: [osc('sine', 0.95), osc('triangle', 0.12)],
    filter: filter(900),
    amp: amp(0.003, 0.9, 0.5, 0.12),
    drive: 1.5,
    glide: 0.07,
  },
  'wobble-bass': {
    name: 'Wobble',
    roles: BASS,
    layers: [...detuned('sawtooth', 0.34, 11), osc('square', 0.2, { semitones: -12 }), osc('sine', 0.5)],
    filter: filter(620, 5, 0),
    amp: amp(0.006, 0.3, 0.95, 0.04),
    lfo: { target: 'filter', rate: 4, synced: true, depth: 1.7 },
    drive: 2,
  },
  'growl-bass': {
    name: 'Growl',
    roles: BASS,
    layers: [fm(1.005, 5.5, 0.6, 0.5, { sustain: 0.8 }), osc('sawtooth', 0.2), osc('sine', 0.5)],
    filter: filter(900, 6, 0),
    amp: amp(0.005, 0.3, 0.95, 0.04),
    lfo: { target: 'filter', rate: 3, synced: true, depth: 1.3 },
    drive: 2.4,
  },
  'organ-bass': {
    name: 'House organ',
    roles: BASS,
    layers: [osc('sine', 0.7), osc('sine', 0.4, { semitones: 12 }), osc('triangle', 0.22, { semitones: 19 })],
    filter: filter(1500, 0.8, 0.8, 0.06),
    amp: amp(0.002, 0.14, 0.45, 0.04),
  },
  'log-drum': {
    name: 'Log drum',
    roles: BASS,
    layers: [sample('log', 1), osc('sine', 0.3)],
    filter: filter(2200, 1.2, 0.8, 0.05),
    amp: amp(0.002, 0.45, 0.4, 0.09),
    drive: 1.7,
    glide: 0.03,
  },
  'hard-bass': {
    name: 'Hard',
    roles: BASS,
    layers: [osc('sawtooth', 0.5), osc('square', 0.24), osc('sine', 0.5)],
    filter: filter(620, 2, 2.4, 0.08),
    amp: amp(0.002, 0.1, 0.6, 0.025),
    drive: 1.8,
  },
  'chip-bass': {
    name: 'Chip triangle',
    roles: BASS,
    layers: [osc('triangle', 0.95)],
    filter: filter(9000),
    amp: amp(0.002, 0.1, 0.9, 0.015),
  },

  // Keys ------------------------------------------------------------------------------------------
  grand: {
    name: 'Grand piano',
    roles: KEYS,
    layers: [sample('grand')],
    filter: filter(5200, 0.5, 0.6, 0.3, 0.5),
    amp: amp(0.002, 2.4, 0.5, 0.22),
  },
  felt: {
    name: 'Felt piano',
    roles: KEYS,
    layers: [sample('felt'), noise(900, 0.02, 0.03)],
    filter: filter(2200, 0.5, 0.4, 0.3, 0.5),
    amp: amp(0.006, 2.4, 0.5, 0.34),
  },
  'e-piano': {
    name: 'Electric piano',
    roles: KEYS,
    layers: [fm(1, 1.1, 0.5, 0.62, { sustain: 0.12 }), fm(14, 0.5, 0.07, 0.12, { sustain: 0 })],
    filter: filter(3800),
    amp: amp(0.003, 1.3, 0.3, 0.18),
    lfo: { target: 'amp', rate: 4.6, depth: 0.14 },
  },
  wurli: {
    name: 'Reed piano',
    roles: KEYS,
    layers: [fm(2, 1.5, 0.3, 0.5, { sustain: 0.3 }), osc('triangle', 0.16)],
    filter: filter(2400, 1, 0.6, 0.2),
    amp: amp(0.003, 0.9, 0.34, 0.12),
    lfo: { target: 'amp', rate: 5.4, depth: 0.2 },
    drive: 0.8,
  },
  'house-piano': {
    name: 'House piano',
    roles: KEYS,
    layers: [sample('grand', 0.9), osc('sawtooth', 0.05, { semitones: 12 })],
    filter: filter(7600, 0.6, 0.5, 0.1, 0.5),
    amp: amp(0.002, 0.5, 0.35, 0.09),
  },
  organ: {
    name: 'Organ',
    roles: ['chords', 'pad'],
    layers: [sample('organ')],
    filter: filter(3600),
    amp: amp(0.008, 0.2, 0.9, 0.06),
  },
  clav: {
    name: 'Clav',
    roles: KEYS,
    layers: [osc('pulse12', 0.5), osc('sawtooth', 0.14)],
    filter: filter(1500, 3, 1.8, 0.06, 0.5),
    amp: amp(0.002, 0.24, 0.25, 0.03),
  },
  harpsichord: {
    name: 'Harpsichord',
    roles: KEYS,
    layers: [sample('koto', 0.8), sample('koto', 0.35, 12)],
    filter: filter(9000),
    amp: amp(0.002, 1, 0.5, 0.06),
  },
  vibes: {
    name: 'Vibraphone',
    roles: KEYS,
    layers: [sample('vibes')],
    filter: filter(5200),
    amp: amp(0.003, 2, 0.5, 0.45),
    lfo: { target: 'amp', rate: 5, depth: 0.24 },
  },

  // Chord stabs -----------------------------------------------------------------------------------
  'saw-stab': {
    name: 'Supersaw stab',
    roles: STAB,
    layers: [sample('supersaw')],
    filter: filter(3200, 0.9, 1.1, 0.16),
    amp: amp(0.003, 0.18, 0.5, 0.06),
  },
  'rave-stab': {
    name: 'Rave stab',
    roles: STAB,
    layers: [sample('supersaw', 0.7), osc('square', 0.14, { semitones: 7 })],
    filter: filter(2100, 3, 2.2, 0.1),
    amp: amp(0.002, 0.16, 0.34, 0.05),
  },
  'dub-chord': {
    name: 'Dub chord',
    roles: STAB,
    layers: [...detuned('sawtooth', 0.3, 9), osc('square', 0.1)],
    filter: filter(620, 4, 1.6, 0.09),
    amp: amp(0.004, 0.15, 0.24, 0.1),
  },
  'brass-stab': {
    name: 'Synth brass',
    roles: STAB,
    layers: [sample('brass'), ...detuned('sawtooth', 0.1, 8)],
    filter: filter(1500, 1, 1.5, 0.24),
    amp: amp(0.025, 0.3, 0.7, 0.12),
  },
  'future-chord': {
    name: 'Future chord',
    roles: STAB,
    layers: [sample('wideSaw'), osc('square', 0.06, { semitones: 12 })],
    filter: filter(5200, 0.7, 0.4, 0.3),
    amp: amp(0.02, 0.3, 0.85, 0.12),
    lfo: { target: 'amp', rate: 2, synced: true, depth: 0.5 },
  },
  'glass-stab': {
    name: 'Glass stab',
    roles: STAB,
    layers: [fm(3.01, 1.4, 0.18, 0.4), sample('glass', 0.5)],
    filter: filter(5200),
    amp: amp(0.003, 0.35, 0.28, 0.16),
  },
  'chip-chord': {
    name: 'Chip chord',
    roles: STAB,
    layers: [osc('pulse12', 0.4)],
    filter: filter(9000),
    amp: amp(0.002, 0.1, 0.8, 0.02),
    chipChord: true,
  },

  // Pads ------------------------------------------------------------------------------------------
  'saw-pad': {
    name: 'Supersaw pad',
    roles: PAD,
    layers: [sample('supersaw')],
    filter: filter(1500, 0.7),
    amp: amp(0.12, 0.8, 0.85, 0.35),
  },
  'warm-pad': {
    name: 'Warm pad',
    roles: PAD,
    layers: [sample('wideSaw', 0.8), osc('triangle', 0.16)],
    filter: filter(880, 0.7),
    amp: amp(0.35, 1, 0.9, 0.7),
    lfo: { target: 'filter', rate: 0.13, depth: 0.45 },
  },
  'glass-pad': {
    name: 'Glass pad',
    roles: PAD,
    layers: [sample('glass')],
    filter: filter(4200, 0.5),
    amp: amp(0.5, 1, 0.9, 1),
  },
  choir: {
    name: 'Choir',
    roles: ['pad', 'chords', 'lead'],
    layers: [sample('choir')],
    filter: filter(4200, 0.5),
    amp: amp(0.22, 1, 0.9, 0.6),
  },
  'ooh-pad': {
    name: 'Soft voices',
    roles: PAD,
    layers: [sample('ooh')],
    filter: filter(2600, 0.5),
    amp: amp(0.3, 1, 0.9, 0.7),
  },
  strings: {
    name: 'Strings',
    roles: ['pad', 'chords', 'lead'],
    layers: [sample('strings')],
    filter: filter(3400, 0.5),
    amp: amp(0.16, 1, 0.9, 0.4),
  },
  'air-pad': {
    name: 'Air',
    roles: PAD,
    layers: [
      sample('ooh', 0.5),
      osc('sine', 0.3),
      osc('sine', 0.12, { semitones: 12 }),
      noise(3200, 4, 0.05),
    ],
    filter: filter(3000, 0.5),
    amp: amp(0.8, 1, 0.9, 1.4),
  },
  'tape-pad': {
    name: 'Worn tape',
    roles: PAD,
    layers: [sample('hollow', 0.8), sample('strings', 0.3)],
    filter: filter(1200, 0.8),
    amp: amp(0.2, 1, 0.85, 0.5),
    lfo: { target: 'pitch', rate: 0.7, depth: 9 },
  },
  'dark-pad': {
    name: 'Dark drone',
    roles: PAD,
    layers: [sample('hollow', 0.7), sample('wideSaw', 0.4, -12)],
    filter: filter(520, 1.6),
    amp: amp(0.6, 1, 0.95, 1),
    lfo: { target: 'filter', rate: 0.09, depth: 0.8 },
  },
  'brass-pad': {
    name: 'Brass pad',
    roles: PAD,
    layers: [sample('brass')],
    filter: filter(980, 0.8, 0.6, 0.9),
    amp: amp(0.28, 1, 0.9, 0.4),
  },
  'chip-pad': {
    name: 'Chip pad',
    roles: PAD,
    layers: [osc('pulse25', 0.3)],
    filter: filter(3600),
    amp: amp(0.01, 0.5, 0.7, 0.05),
  },

  // Plucks and bells ------------------------------------------------------------------------------
  'saw-pluck': {
    name: 'Saw pluck',
    roles: PLUCK,
    layers: [osc('sawtooth', 0.5)],
    filter: filter(900, 2.5, 2.2, 0.07),
    amp: amp(0.002, 0.1, 0.22, 0.05),
  },
  'trance-pluck': {
    name: 'Trance pluck',
    roles: PLUCK,
    layers: [sample('supersaw')],
    filter: filter(1200, 2.2, 2.2, 0.08),
    amp: amp(0.002, 0.12, 0.2, 0.06),
  },
  sequence: {
    name: 'Sequencer',
    roles: PLUCK,
    layers: [osc('sawtooth', 0.35), osc('square', 0.2, { cents: 6 })],
    filter: filter(700, 5, 1.9, 0.09, 0.6),
    amp: amp(0.002, 0.13, 0.35, 0.05),
    lfo: { target: 'filter', rate: 0.07, depth: 0.9 },
  },
  'acid-line': {
    name: 'Acid line',
    roles: PLUCK,
    layers: [osc('sawtooth', 0.5)],
    filter: filter(480, 12, 2.3, 0.09, 0.5),
    amp: amp(0.002, 0.12, 0.35, 0.03),
    lfo: { target: 'filter', rate: 0.05, depth: 1.1 },
    drive: 1.2,
    glide: 0.03,
  },
  blip: {
    name: 'Sine blip',
    roles: PLUCK,
    layers: [osc('sine', 0.6), osc('triangle', 0.14, { semitones: 12 })],
    filter: filter(6000),
    amp: amp(0.002, 0.1, 0.16, 0.12),
  },
  marimba: {
    name: 'Marimba',
    roles: PLUCK,
    layers: [sample('marimba')],
    filter: filter(6000),
    amp: amp(0.002, 0.8, 0.6, 0.3),
  },
  kalimba: {
    name: 'Kalimba',
    roles: PLUCK,
    layers: [sample('kalimba')],
    filter: filter(7000),
    amp: amp(0.002, 1, 0.6, 0.5),
  },
  bell: {
    name: 'Bell',
    roles: PLUCK,
    layers: [sample('bell')],
    filter: filter(8000),
    amp: amp(0.002, 2, 0.6, 0.9),
  },
  glock: {
    name: 'Glockenspiel',
    roles: PLUCK,
    layers: [sample('glock')],
    filter: filter(12000),
    amp: amp(0.002, 1, 0.6, 0.6),
  },
  'steel-drum': {
    name: 'Steel drum',
    roles: PLUCK,
    layers: [sample('steelDrum')],
    filter: filter(7000),
    amp: amp(0.004, 1, 0.6, 0.3),
  },
  harp: {
    name: 'Harp',
    roles: PLUCK,
    layers: [sample('harp')],
    filter: filter(7000),
    amp: amp(0.002, 2, 0.7, 0.7),
  },
  nylon: {
    name: 'Nylon guitar',
    roles: PLUCK,
    layers: [sample('nylon')],
    filter: filter(5200),
    amp: amp(0.002, 1.5, 0.7, 0.16),
  },
  'steel-guitar': {
    name: 'Steel guitar',
    roles: PLUCK,
    layers: [sample('steel')],
    filter: filter(7600),
    amp: amp(0.002, 1.5, 0.7, 0.18),
  },
  'muted-guitar': {
    name: 'Muted guitar',
    roles: PLUCK,
    layers: [sample('muted', 1)],
    filter: filter(3600, 1.4),
    amp: amp(0.002, 0.3, 0.5, 0.05),
  },
  koto: {
    name: 'Koto',
    roles: PLUCK,
    layers: [sample('koto')],
    filter: filter(8000),
    amp: amp(0.002, 1.5, 0.7, 0.3),
  },
  'chip-pulse': {
    name: 'Chip pulse',
    roles: PLUCK,
    layers: [osc('pulse12', 0.4)],
    filter: filter(10000),
    amp: amp(0.002, 0.06, 0.35, 0.02),
  },

  // Leads -----------------------------------------------------------------------------------------
  'super-lead': {
    name: 'Supersaw lead',
    roles: LEAD,
    layers: [sample('supersaw')],
    filter: filter(4200, 0.9, 0.8, 0.2),
    amp: amp(0.004, 0.25, 0.65, 0.09),
  },
  'saw-lead': {
    name: 'Saw lead',
    roles: LEAD,
    layers: detuned('sawtooth', 0.3, 7),
    filter: filter(2200, 1.5, 0.9, 0.25),
    amp: amp(0.01, 0.25, 0.72, 0.1),
    vibrato: 14,
  },
  'square-lead': {
    name: 'Square lead',
    roles: LEAD,
    layers: [osc('square', 0.26), osc('square', 0.14, { cents: 9 })],
    filter: filter(2400, 1.2, 0.7, 0.2),
    amp: amp(0.008, 0.25, 0.7, 0.1),
    vibrato: 16,
  },
  'sine-lead': {
    name: 'Sine whistle',
    roles: LEAD,
    layers: [osc('sine', 0.55), osc('sine', 0.05, { semitones: 12 }), noise(3000, 0.05, 0.02)],
    filter: filter(6000),
    amp: amp(0.03, 0.4, 0.8, 0.16),
    vibrato: 22,
    glide: 0.06,
  },
  'triangle-lead': {
    name: 'Soft triangle',
    roles: LEAD,
    layers: [osc('triangle', 0.5), osc('sine', 0.12, { semitones: 12 })],
    filter: filter(3200),
    amp: amp(0.005, 0.5, 0.4, 0.22),
    vibrato: 8,
  },
  flute: {
    name: 'Flute',
    roles: LEAD,
    layers: [
      osc('sine', 0.5),
      osc('triangle', 0.18),
      osc('sine', 0.06, { semitones: 19 }),
      noise(2600, 0.12, 0.07),
    ],
    filter: filter(4200),
    amp: amp(0.05, 0.3, 0.85, 0.14),
    vibrato: 18,
  },
  trumpet: {
    name: 'Muted trumpet',
    roles: LEAD,
    layers: [osc('sawtooth', 0.34), osc('pulse25', 0.12)],
    filter: filter(1500, 2.2, 0.7, 0.14, 0.6),
    amp: amp(0.025, 0.2, 0.78, 0.09),
    vibrato: 16,
  },
  'vox-lead': {
    name: 'Voice lead',
    roles: LEAD,
    layers: [sample('choir', 0.8), osc('triangle', 0.1)],
    filter: filter(5200),
    amp: amp(0.03, 0.4, 0.85, 0.16),
    glide: 0.04,
  },
  hoover: {
    name: 'Hoover',
    roles: LEAD,
    layers: [sample('wideSaw', 0.8), osc('pulse25', 0.2, { semitones: -12 })],
    filter: filter(3200, 1.5),
    amp: amp(0.02, 0.3, 0.85, 0.1),
    glide: 0.09,
    drive: 1,
  },
  theremin: {
    name: 'Theremin',
    roles: LEAD,
    layers: [osc('sine', 0.5), osc('triangle', 0.08)],
    filter: filter(5000),
    amp: amp(0.09, 0.5, 0.9, 0.24),
    vibrato: 34,
    glide: 0.14,
  },
  'phonk-bell': {
    name: 'Cowbell lead',
    roles: LEAD,
    layers: [osc('square', 0.34), osc('square', 0.24, { semitones: 6.8 })],
    filter: filter(2600, 2.4, 0.6, 0.06, 0.7),
    amp: amp(0.002, 0.16, 0.16, 0.08),
    drive: 1.2,
  },
  'lead-guitar': {
    name: 'Lead guitar',
    roles: LEAD,
    layers: [sample('steel', 0.9), osc('sawtooth', 0.14), osc('square', 0.06, { semitones: 7 })],
    filter: filter(2800, 1.2, 0.4, 0.3),
    amp: amp(0.006, 0.8, 0.75, 0.12),
    drive: 3,
    vibrato: 16,
  },
  'talk-lead': {
    name: 'Talking synth',
    roles: LEAD,
    layers: detuned('sawtooth', 0.28, 5),
    filter: filter(900, 9, 1.4, 0.18, 0.5),
    amp: amp(0.006, 0.2, 0.75, 0.08),
    lfo: { target: 'filter', rate: 3, synced: true, depth: 0.9 },
    drive: 1,
  },
  'chip-lead': {
    name: 'Chip lead',
    roles: LEAD,
    layers: [osc('pulse25', 0.34)],
    filter: filter(12000),
    amp: amp(0.002, 0.14, 0.7, 0.02),
    vibrato: 20,
  },
} as const satisfies Record<string, Patch>;

export type PatchId = keyof typeof PATCHES;
export const PATCH_IDS = Object.keys(PATCHES) as PatchId[];

/** What each channel turns into as Retro goes up. */
export const CHIP_PATCH: Record<MelodicChannel, PatchId> = {
  bass: 'chip-bass',
  chords: 'chip-chord',
  pad: 'chip-pad',
  arp: 'chip-pulse',
  lead: 'chip-lead',
};
