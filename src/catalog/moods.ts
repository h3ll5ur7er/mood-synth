import { macros, type Macros } from '../core/macros';
import type { AtmosphereId } from './atmospheres';
import type { GenreId } from './genres';

export const MOOD_GROUPS = {
  focus: 'Focus',
  unwind: 'Unwind',
  dream: 'Dream',
  sleep: 'Sleep',
  move: 'Move',
  party: 'Party',
  dark: 'After dark',
  play: 'Play',
  roam: 'Roam',
} as const;
export type MoodGroup = keyof typeof MOOD_GROUPS;

/**
 * A mood is a place on the mood field. Euphoria is its horizontal and Energy its vertical position,
 * the other six macros are blended with the neighbours while the puck travels.
 */
export interface Mood {
  name: string;
  group: MoodGroup;
  genre: GenreId;
  macros: Macros;
  atmosphere?: Partial<Record<AtmosphereId, number>>;
}

type Percentages = Parameters<typeof macros>;
const mood = (
  name: string,
  group: MoodGroup,
  genre: GenreId,
  percent: Percentages,
  atmosphere?: Mood['atmosphere'],
): Mood => ({ name, group, genre, macros: macros(...percent), ...(atmosphere && { atmosphere }) });

/* Percentages: energy, euphoria, brightness, warmth, space, complexity, groove, retro */
export const MOODS = {
  'deep-focus': mood('Deep focus', 'focus', 'dub-techno', [34, 38, 32, 30, 62, 24, 30, 6]),
  'night-study': mood('Night study', 'focus', 'lo-fi', [40, 46, 34, 48, 44, 36, 48, 18]),
  'code-flow': mood('Code flow', 'focus', 'berlin-school', [46, 52, 48, 30, 58, 46, 20, 14]),
  'clear-desk': mood('Clear desk', 'focus', 'solo-piano', [30, 62, 46, 22, 46, 34, 34, 0]),
  'library-rain': mood('Library rain', 'focus', 'jazz-hop', [36, 54, 38, 44, 40, 40, 56, 6], { rain: 0.35 }),
  'steady-hands': mood('Steady hands', 'focus', 'deep-house', [50, 58, 42, 36, 46, 36, 44, 4]),

  'slow-sunday': mood('Slow Sunday', 'unwind', 'bossa-nova', [32, 74, 48, 30, 42, 42, 46, 0]),
  hammock: mood('Hammock', 'unwind', 'tropical', [44, 84, 56, 26, 46, 36, 44, 2], { waves: 0.3 }),
  'warm-bath': mood('Warm bath', 'unwind', 'chillwave', [28, 68, 34, 50, 74, 26, 36, 14]),
  'porch-light': mood('Porch light', 'unwind', 'lo-fi', [26, 66, 40, 46, 42, 28, 50, 12], { crickets: 0.35 }),
  'long-exhale': mood('Long exhale', 'unwind', 'ambient', [14, 60, 40, 24, 82, 20, 30, 0]),
  'roots-breeze': mood('Roots breeze', 'unwind', 'dub', [42, 64, 44, 44, 64, 38, 54, 8]),

  float: mood('Float', 'dream', 'ambient', [20, 72, 50, 18, 90, 30, 30, 4]),
  'cloud-nine': mood('Cloud nine', 'dream', 'future-bass', [58, 88, 66, 28, 58, 50, 36, 10]),
  'dead-mall': mood('Dead mall', 'dream', 'vaporwave', [28, 50, 40, 56, 74, 30, 40, 34], { tape: 0.3 }),
  daydream: mood('Daydream', 'dream', 'liquid-dnb', [54, 70, 52, 24, 66, 44, 40, 4]),
  'paper-lanterns': mood('Paper lanterns', 'dream', 'zen-garden', [22, 56, 52, 18, 72, 32, 34, 0]),
  stargazing: mood('Stargazing', 'dream', 'berlin-school', [34, 44, 42, 24, 80, 38, 24, 8], {
    crickets: 0.2,
  }),

  'drift-off': mood('Drift off', 'sleep', 'deep-sleep', [6, 54, 22, 26, 88, 10, 24, 0], { brown: 0.3 }),
  'blanket-fort': mood('Blanket fort', 'sleep', 'solo-piano', [12, 70, 28, 30, 62, 18, 40, 0], {
    fire: 0.35,
  }),
  'night-train': mood('Night train', 'sleep', 'ambient', [10, 36, 24, 34, 70, 18, 28, 6], { train: 0.45 }),
  'rain-on-tent': mood('Rain on a tent', 'sleep', 'deep-sleep', [8, 42, 26, 24, 76, 14, 26, 0], {
    rain: 0.55,
  }),

  'morning-run': mood('Morning run', 'move', 'progressive-house', [74, 82, 66, 24, 48, 44, 24, 4]),
  'heavy-lift': mood('Heavy lift', 'move', 'phonk', [88, 20, 58, 66, 34, 46, 24, 12]),
  sprint: mood('Sprint', 'move', 'drum-and-bass', [90, 42, 66, 34, 40, 56, 26, 6]),
  'open-water': mood('Open water', 'move', 'trance', [70, 68, 62, 20, 70, 42, 18, 2]),
  'city-bike': mood('City bike', 'move', 'nu-disco', [64, 76, 58, 42, 34, 54, 46, 8]),
  'full-throttle': mood('Full throttle', 'move', 'hardcore', [97, 34, 74, 64, 34, 54, 16, 10]),

  'hands-up': mood('Hands up', 'party', 'happy-hardstyle', [94, 90, 80, 36, 42, 58, 18, 12]),
  nineties: mood('Nineties', 'party', 'eurodance', [82, 78, 70, 30, 40, 50, 24, 30]),
  'disco-nap': mood('Disco nap over', 'party', 'nu-disco', [72, 86, 62, 48, 38, 60, 48, 10]),
  'block-party': mood('Block party', 'party', 'reggaeton', [72, 72, 60, 38, 36, 50, 42, 4]),
  rooftop: mood('Rooftop', 'party', 'afro-house', [62, 64, 52, 34, 50, 54, 50, 2]),
  'sugar-rush': mood('Sugar rush', 'party', 'hyperpop', [92, 96, 86, 46, 34, 72, 22, 42]),
  'golden-hour': mood('Golden hour', 'party', 'amapiano', [54, 74, 50, 32, 50, 52, 56, 0]),

  warehouse: mood('Warehouse', 'dark', 'techno', [80, 14, 50, 50, 56, 52, 20, 8]),
  'night-drive': mood('Night drive', 'dark', 'synthwave', [60, 36, 50, 36, 56, 40, 20, 28]),
  'boss-fight': mood('Boss fight', 'dark', 'cinematic', [90, 10, 66, 40, 62, 56, 18, 4]),
  'acid-rain': mood('Acid rain', 'dark', 'acid', [76, 24, 60, 64, 40, 62, 30, 18]),
  'smoke-break': mood('Smoke break', 'dark', 'trip-hop', [44, 20, 34, 58, 52, 36, 52, 12]),
  undertow: mood('Undertow', 'dark', 'dubstep', [82, 8, 54, 56, 50, 46, 26, 8]),
  'gold-teeth': mood('Gold teeth', 'dark', 'trap', [70, 16, 56, 46, 46, 50, 30, 4]),
  'haunted-house': mood('Haunted house', 'dark', 'cinematic', [26, 4, 30, 34, 84, 30, 34, 10], { wind: 0.4 }),

  'pixel-holiday': mood('Pixel holiday', 'play', 'retro-game', [66, 94, 70, 20, 30, 50, 16, 88]),
  'boss-level': mood('Final level', 'play', 'retro-game', [86, 26, 76, 30, 26, 74, 14, 92]),
  'robot-skate': mood('Robot skate', 'play', 'electro', [68, 40, 62, 40, 40, 56, 32, 44]),
  'toy-box': mood('Toy box', 'play', 'synthpop', [56, 92, 68, 22, 32, 46, 30, 56]),
  arcade: mood('Rainy arcade', 'play', 'synthwave', [48, 24, 36, 40, 74, 36, 22, 70], { rain: 0.3 }),

  riviera: mood('Riviera', 'roam', 'italo-disco', [66, 62, 60, 34, 46, 46, 24, 22]),
  'night-bus': mood('Night bus', 'roam', 'uk-garage', [60, 48, 50, 34, 46, 48, 62, 4], { city: 0.2 }),
  rainforest: mood('Rainforest', 'roam', 'jungle', [78, 50, 56, 40, 56, 64, 46, 6], {
    rain: 0.25,
    birds: 0.2,
  }),
  'desert-rave': mood('Desert rave', 'roam', 'psytrance', [86, 54, 66, 36, 54, 68, 20, 8]),
  'first-snow': mood('First snow', 'roam', 'cinematic', [38, 66, 56, 18, 78, 36, 30, 0], { wind: 0.15 }),
} as const satisfies Record<string, Mood>;

export type MoodId = keyof typeof MOODS;
export const MOOD_IDS = Object.keys(MOODS) as MoodId[];
