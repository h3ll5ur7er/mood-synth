import type { FormId, SectionKind } from '../../core/arrangement';
import type { ChannelId, DrumVoice, MelodicChannel } from '../../core/channels';
import type { FxSettings } from '../../core/fx';
import type { ChordColor, ScaleId } from '../../core/theory';
import type { AtmosphereId } from '../atmospheres';
import type { KitId } from '../kits';
import type { PaletteId } from '../palettes';
import type { PatchId } from '../patches';
import type { SceneId } from '../scenes';

export const FAMILIES = {
  retro: 'Synth and retro',
  rave: 'Trance and rave',
  house: 'House and disco',
  techno: 'Techno and electro',
  bass: 'Bass and breaks',
  chill: 'Chill and beats',
  world: 'Sun and roots',
  ambient: 'Ambient and score',
} as const;
export type FamilyId = keyof typeof FAMILIES;

/** Order in which an arpeggio walks over the chord tones. Values past the chord climb an octave. */
export const ARP_STYLES = {
  up: { name: 'Up', order: [0, 1, 2, 3] },
  down: { name: 'Down', order: [3, 2, 1, 0] },
  upDown: { name: 'Up and down', order: [0, 1, 2, 3, 2, 1] },
  climb: { name: 'Climb', order: [0, 1, 2, 3, 4, 5, 4, 3] },
  broken: { name: 'Broken', order: [0, 2, 1, 3] },
  wide: { name: 'Wide', order: [0, 2, 4, 1, 3, 2] },
  pedal: { name: 'Pedal', order: [0, 3, 0, 2, 0, 4, 0, 1] },
  threes: { name: 'Threes', order: [0, 1, 2] },
} as const satisfies Record<string, { name: string; order: readonly number[] }>;
export type ArpStyle = keyof typeof ARP_STYLES;
export const ARP_STYLE_IDS = Object.keys(ARP_STYLES) as ArpStyle[];

/** Drum rows in the notation of `src/core/notation.ts`. */
export type Beat = Partial<Record<DrumVoice, string>>;

/**
 * driving   builds with snare rolls, hard stops before the drop
 * laidback  softer dynamics, no rolls
 * floating  drums only appear when Energy is high
 */
export type Feel = 'driving' | 'laidback' | 'floating';

export interface Genre {
  name: string;
  family: FamilyId;
  blurb: string;
  bpm: number;
  bpmRange: readonly [number, number];
  /** Delay of every second sixteenth, as a share of a step. */
  swing: number;
  feel: Feel;
  /** From dark to bright. Euphoria walks along this list. */
  scales: readonly ScaleId[];
  barsPerChord: readonly number[];
  color: ChordColor;
  kit: KitId;
  /** Main grooves. Every seed picks one. */
  beats: readonly Beat[];
  /** Hand percussion layered on top. */
  percussion: readonly Beat[];
  /** Extra layer for drops at high energy. */
  lift: Beat;
  bass: readonly string[];
  chords: readonly string[];
  /** Delay between the notes of a chord, as a share of a step. */
  strum?: number;
  arp: {
    styles: readonly ArpStyle[];
    /** 1 plays sixteenths, 2 plays eighths. */
    rate: 1 | 2;
    density: number;
    /** Octaves above the chord. Defaults to 1. */
    octave?: number;
  };
  melody: { rhythms: readonly string[]; phrasing: 'dense' | 'open' };
  patches: Record<MelodicChannel, readonly PatchId[]>;
  /** Level offsets in dB on top of the shared balance. */
  mix?: Partial<Record<ChannelId, number>>;
  fx: Partial<FxSettings>;
  form: FormId;
  /** Names for sections where the default does not fit. */
  labels?: Partial<Record<SectionKind, string>>;
  palette: PaletteId;
  scene: SceneId;
  atmosphere?: Partial<Record<AtmosphereId, number>>;
}
