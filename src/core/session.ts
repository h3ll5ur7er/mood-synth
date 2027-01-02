import type { AtmosphereId } from '../catalog/atmospheres';
import type { ArpStyle, GenreId } from '../catalog/genres';
import type { KitId } from '../catalog/kits';
import type { PaletteId } from '../catalog/palettes';
import type { PatchId } from '../catalog/patches';
import type { SceneId } from '../catalog/scenes';
import type { SectionSpec } from './arrangement';
import { CHANNELS, MELODIC_CHANNELS, type ChannelId, type DrumVoice, type MelodicChannel } from './channels';
import type { FxSettings } from './fx';
import { DEFAULT_MACROS, type Macros } from './macros';
import { createSeed } from './rng';
import type { ChordColor, ScaleId } from './theory';

export interface ChannelMix {
  /** 0-1, where 0.7 is the calibrated level. */
  level: number;
  /** -1 left, 1 right. */
  pan: number;
  mute: boolean;
  solo: boolean;
}

/** Hands-on changes to the sound of a channel. Zero always means "as designed". */
export interface ChannelShape {
  /** Filter cutoff in octaves. */
  tone: number;
  resonance: number;
  attack: number;
  release: number;
  drive: number;
  octave: number;
  /** Adds to or takes away from Complexity for this channel only. */
  density: number;
  reverb: number;
  delay: number;
}

export type ShapeKnob = Exclude<keyof ChannelShape, 'octave'>;

/** Parts of a song that can be re-rolled on their own. */
export const INGREDIENTS = ['beat', 'bass', 'chords', 'arp', 'melody', 'harmony', 'instruments'] as const;
export type Ingredient = (typeof INGREDIENTS)[number];

/**
 * Everything the listener decided themselves. A missing value means "auto": the genre, the seed and
 * the macros decide, and the interface shows what they chose.
 */
export interface Overrides {
  /** How often an ingredient was re-rolled. Everything else stays as the seed made it. */
  rolls?: Partial<Record<Ingredient, number>>;
  tempo?: number;
  swing?: number;
  key?: number;
  scale?: ScaleId;
  progression?: number[];
  barsPerChord?: number;
  color?: ChordColor;
  kit?: KitId;
  /** Velocities per step, 16 or 32 per voice. */
  drums?: Partial<Record<DrumVoice, number[]>>;
  bassline?: string;
  chordRhythm?: string;
  arpStyle?: ArpStyle;
  arpRate?: 1 | 2;
  instruments?: Partial<Record<MelodicChannel, PatchId>>;
  fx?: Partial<FxSettings>;
  form?: SectionSpec[];
  scene?: SceneId;
  palette?: PaletteId;
}

/** Groups of overrides that can be kept while changing genre or mood. */
export const LOCKS = [
  'tempo',
  'harmony',
  'beat',
  'sound',
  'arrangement',
  'fx',
  'look',
  'atmosphere',
] as const;
export type LockId = (typeof LOCKS)[number];

export const LOCKED_OVERRIDES: Record<LockId, readonly (keyof Overrides)[]> = {
  tempo: ['tempo'],
  harmony: ['key', 'scale', 'progression', 'barsPerChord', 'color'],
  beat: ['kit', 'drums', 'bassline', 'chordRhythm', 'arpStyle', 'arpRate', 'swing'],
  sound: ['instruments'],
  arrangement: ['form'],
  fx: ['fx'],
  look: ['scene', 'palette'],
  atmosphere: [],
};

export interface MasterSettings {
  volume: number;
  /** Equaliser bands, -1 to 1. */
  low: number;
  mid: number;
  high: number;
}

/** The complete, serialisable state of a piece of music. */
export interface Session {
  seed: string;
  genre: GenreId;
  /** Id of the mood that was picked, if nothing changed since. */
  mood: string | null;
  macros: Macros;
  overrides: Overrides;
  mix: Record<ChannelId, ChannelMix>;
  shape: Record<MelodicChannel, ChannelShape>;
  atmosphere: Partial<Record<AtmosphereId, number>>;
  master: MasterSettings;
  locks: LockId[];
  /** Repeat the current section. */
  hold: boolean;
  /** Compose a new track when this one ends. */
  endless: boolean;
}

/** The session for another song with the same settings. Re-rolls belong to one song only. */
export function followUp(session: Session, seed: string): Session {
  const { rolls: _, ...overrides } = session.overrides;
  return { ...session, seed, overrides };
}

export const NEUTRAL_LEVEL = 0.7;

export const neutralMix = (): ChannelMix => ({ level: NEUTRAL_LEVEL, pan: 0, mute: false, solo: false });
export const neutralShape = (): ChannelShape => ({
  tone: 0,
  resonance: 0,
  attack: 0,
  release: 0,
  drive: 0,
  octave: 0,
  density: 0,
  reverb: 0,
  delay: 0,
});
export const neutralMaster = (): MasterSettings => ({ volume: 0.85, low: 0, mid: 0, high: 0 });

const record = <K extends string, V>(keys: readonly K[], make: () => V): Record<K, V> =>
  Object.fromEntries(keys.map((key) => [key, make()])) as Record<K, V>;

export function createSession(overrides: Partial<Session> = {}): Session {
  return {
    seed: createSeed(),
    genre: 'synthwave',
    mood: null,
    macros: { ...DEFAULT_MACROS },
    overrides: {},
    mix: record(CHANNELS, neutralMix),
    shape: record(MELODIC_CHANNELS, neutralShape),
    atmosphere: {},
    master: neutralMaster(),
    locks: [],
    hold: false,
    endless: true,
    ...overrides,
  };
}

/** Is a channel audible, taking mute and solo of all channels into account? */
export function isAudible(mix: Session['mix'], channel: ChannelId): boolean {
  const anySolo = CHANNELS.some((id) => mix[id].solo);
  return !mix[channel].mute && (!anySolo || mix[channel].solo);
}
