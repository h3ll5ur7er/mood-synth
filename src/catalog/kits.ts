import type { DrumVoice } from '../core/channels';

/** Recipes for synthesised drums. See `src/audio/dsp/drums.ts` for what the numbers do. */
export interface KickSpec {
  type: 'kick';
  from: number;
  to: number;
  /** Seconds for the pitch to fall. */
  bend: number;
  decay: number;
  click: number;
  drive: number;
}
export interface SnareSpec {
  type: 'snare';
  tone: number;
  body: number;
  bodyDecay: number;
  noise: number;
  noiseDecay: number;
  /** Centre of the noise band in Hz. */
  color: number;
}
export interface ClapSpec {
  type: 'clap';
  color: number;
  decay: number;
  spread: number;
}
export interface MetalSpec {
  type: 'metal';
  /** High-pass corner in Hz. */
  color: number;
  decay: number;
  /** 0 is pure noise, 1 is pure ringing metal. */
  ring: number;
  pitch: number;
}
export interface DrumSkinSpec {
  type: 'skin';
  pitch: number;
  bend: number;
  decay: number;
  slap: number;
}
export interface ShakerSpec {
  type: 'shaker';
  color: number;
  attack: number;
  decay: number;
}
export interface ClickSpec {
  type: 'click';
  pitch: number;
  decay: number;
  wood: number;
}
export interface CowbellSpec {
  type: 'cowbell';
  pitch: number;
  decay: number;
}
export type DrumSpec =
  KickSpec | SnareSpec | ClapSpec | MetalSpec | DrumSkinSpec | ShakerSpec | ClickSpec | CowbellSpec;

export interface Kit {
  name: string;
  voices: Record<DrumVoice, DrumSpec>;
  /** Bit and sample-rate reduction, 0-1. */
  crush?: number;
  /** Rolls off the highs like an old record, 0-1. */
  dust?: number;
  /** Short room around every hit, 0-1. */
  room?: number;
  /** The kick is tuned to the chord, so it doubles as a bass note. */
  tunedKick?: boolean;
}

const kick = (from: number, to: number, bend: number, decay: number, click = 0.3, drive = 0): KickSpec => ({
  type: 'kick',
  from,
  to,
  bend,
  decay,
  click,
  drive,
});
const snare = (
  tone: number,
  body: number,
  bodyDecay: number,
  noise: number,
  noiseDecay: number,
  color: number,
): SnareSpec => ({ type: 'snare', tone, body, bodyDecay, noise, noiseDecay, color });
const clap = (color: number, decay: number, spread = 0.011): ClapSpec => ({
  type: 'clap',
  color,
  decay,
  spread,
});
const metal = (color: number, decay: number, ring: number, pitch = 1): MetalSpec => ({
  type: 'metal',
  color,
  decay,
  ring,
  pitch,
});
const skin = (pitch: number, bend: number, decay: number, slap: number): DrumSkinSpec => ({
  type: 'skin',
  pitch,
  bend,
  decay,
  slap,
});
const shaker = (color: number, attack: number, decay: number): ShakerSpec => ({
  type: 'shaker',
  color,
  attack,
  decay,
});
const click = (pitch: number, decay: number, wood: number): ClickSpec => ({
  type: 'click',
  pitch,
  decay,
  wood,
});
const cowbell = (pitch: number, decay: number): CowbellSpec => ({ type: 'cowbell', pitch, decay });

const STANDARD: Record<DrumVoice, DrumSpec> = {
  kick: kick(260, 49, 0.03, 0.26, 0.35, 0.2),
  snare: snare(190, 0.6, 0.07, 0.75, 0.13, 2600),
  clap: clap(1500, 0.13),
  hat: metal(8200, 0.028, 0.45),
  open: metal(7600, 0.2, 0.5),
  ride: metal(5600, 0.42, 0.8, 1.15),
  crash: metal(4200, 1, 0.35, 0.9),
  tom: skin(118, 0.5, 0.22, 0.25),
  rim: click(1750, 0.02, 0.5),
  shaker: shaker(6800, 0.018, 0.05),
  conga: skin(245, 0.16, 0.16, 0.5),
  bongo: skin(390, 0.14, 0.09, 0.6),
  cowbell: cowbell(560, 0.16),
};

export const KITS = {
  club: { name: 'Club 909', voices: STANDARD },
  boom: {
    name: 'Boom 808',
    voices: {
      ...STANDARD,
      kick: kick(150, 44, 0.022, 0.62, 0.18, 0.3),
      snare: snare(178, 0.7, 0.09, 0.5, 0.1, 3400),
      clap: clap(1150, 0.16, 0.012),
      hat: metal(9000, 0.022, 0.75, 1.05),
      open: metal(8200, 0.24, 0.8, 1.05),
      tom: skin(95, 0.25, 0.36, 0.1),
      rim: click(1850, 0.012, 0.3),
      cowbell: cowbell(540, 0.22),
    },
  },
  eighties: {
    name: 'Gated eighties',
    room: 0.75,
    voices: {
      ...STANDARD,
      kick: kick(210, 54, 0.02, 0.2, 0.55, 0.3),
      snare: snare(205, 0.75, 0.1, 0.9, 0.17, 2100),
      clap: clap(1350, 0.17, 0.013),
      tom: skin(135, 0.7, 0.3, 0.3),
      hat: metal(7600, 0.03, 0.3),
    },
  },
  dusty: {
    name: 'Dusty vinyl',
    dust: 0.75,
    crush: 0.22,
    room: 0.2,
    voices: {
      ...STANDARD,
      kick: kick(150, 52, 0.026, 0.2, 0.22, 0.55),
      snare: snare(178, 0.65, 0.08, 0.75, 0.11, 1700),
      hat: metal(6200, 0.03, 0.2),
      open: metal(5600, 0.15, 0.25),
      rim: click(1250, 0.022, 0.8),
    },
  },
  chip: {
    name: 'Console',
    crush: 1,
    voices: {
      ...STANDARD,
      kick: kick(300, 46, 0.045, 0.14, 0, 0.9),
      snare: snare(240, 0.2, 0.04, 1, 0.09, 2600),
      clap: clap(2200, 0.08, 0.008),
      hat: metal(6000, 0.02, 0),
      open: metal(5200, 0.1, 0),
      ride: metal(5000, 0.14, 0.2),
      crash: metal(3000, 0.5, 0),
      tom: skin(170, 1.1, 0.14, 0),
    },
  },
  hard: {
    name: 'Distorted',
    tunedKick: true,
    voices: {
      ...STANDARD,
      kick: kick(480, 49, 0.03, 0.34, 0.6, 1),
      snare: snare(230, 0.5, 0.05, 0.95, 0.12, 3000),
      clap: clap(1900, 0.12),
      hat: metal(9000, 0.026, 0.4),
      open: metal(8200, 0.16, 0.4),
    },
  },
  breaks: {
    name: 'Breakbeat',
    room: 0.35,
    dust: 0.12,
    voices: {
      ...STANDARD,
      kick: kick(210, 58, 0.022, 0.14, 0.5, 0.45),
      snare: snare(212, 0.8, 0.07, 0.85, 0.11, 3200),
      hat: metal(7200, 0.03, 0.3, 1.1),
      open: metal(6400, 0.16, 0.4, 1.1),
      ride: metal(5000, 0.34, 0.7, 1.25),
      rim: click(2100, 0.018, 0.6),
    },
  },
  minimal: {
    name: 'Minimal',
    voices: {
      ...STANDARD,
      kick: kick(170, 47, 0.024, 0.24, 0.12, 0.15),
      snare: snare(320, 0.3, 0.03, 0.5, 0.05, 4200),
      clap: clap(1800, 0.08, 0.008),
      hat: metal(10000, 0.014, 0.6, 1.2),
      open: metal(9000, 0.1, 0.6, 1.2),
      rim: click(2400, 0.009, 0.2),
      shaker: shaker(8600, 0.012, 0.03),
    },
  },
  organic: {
    name: 'Hand percussion',
    room: 0.25,
    voices: {
      ...STANDARD,
      kick: kick(150, 50, 0.03, 0.24, 0.16, 0.15),
      snare: snare(240, 0.5, 0.05, 0.5, 0.07, 2300),
      clap: clap(1250, 0.1, 0.014),
      hat: metal(7800, 0.024, 0.2),
      open: metal(7200, 0.14, 0.2),
      rim: click(1500, 0.026, 0.9),
      shaker: shaker(6200, 0.026, 0.06),
      conga: skin(215, 0.14, 0.22, 0.45),
      bongo: skin(345, 0.12, 0.12, 0.55),
    },
  },
  brushes: {
    name: 'Brushes',
    room: 0.3,
    dust: 0.25,
    voices: {
      ...STANDARD,
      kick: kick(120, 54, 0.03, 0.18, 0.1, 0.05),
      snare: snare(200, 0.25, 0.05, 0.6, 0.15, 3600),
      hat: metal(7000, 0.022, 0.35),
      open: metal(6400, 0.18, 0.5),
      ride: metal(4800, 0.55, 0.85, 1.05),
      rim: click(1680, 0.03, 1),
      shaker: shaker(5600, 0.03, 0.06),
    },
  },
  crisp: {
    name: 'Crisp trap',
    voices: {
      ...STANDARD,
      kick: kick(220, 46, 0.024, 0.34, 0.5, 0.5),
      snare: snare(210, 0.55, 0.06, 0.9, 0.12, 4200),
      clap: clap(1700, 0.16, 0.013),
      hat: metal(9800, 0.018, 0.65, 1.15),
      open: metal(8600, 0.22, 0.7, 1.15),
      rim: click(2000, 0.016, 0.5),
    },
  },
  industrial: {
    name: 'Industrial',
    room: 0.5,
    crush: 0.3,
    voices: {
      ...STANDARD,
      kick: kick(230, 45, 0.032, 0.34, 0.4, 0.8),
      snare: snare(155, 0.6, 0.09, 0.9, 0.16, 1500),
      clap: clap(950, 0.15, 0.015),
      hat: metal(6800, 0.03, 0.9, 0.8),
      open: metal(5600, 0.22, 0.9, 0.8),
      ride: metal(3600, 0.5, 1, 0.7),
      rim: click(900, 0.04, 0.6),
    },
  },
  cinematic: {
    name: 'Cinematic',
    room: 1,
    voices: {
      ...STANDARD,
      kick: kick(110, 38, 0.05, 0.8, 0.12, 0.25),
      snare: snare(120, 0.8, 0.16, 0.5, 0.2, 1300),
      clap: clap(800, 0.24, 0.018),
      hat: metal(8600, 0.03, 0.3),
      tom: skin(74, 0.35, 0.5, 0.35),
      conga: skin(120, 0.25, 0.34, 0.4),
      bongo: skin(185, 0.2, 0.24, 0.45),
      rim: click(1100, 0.035, 1),
    },
  },
} as const satisfies Record<string, Kit>;

export type KitId = keyof typeof KITS;
export const KIT_IDS = Object.keys(KITS) as KitId[];
