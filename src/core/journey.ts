import type { GenreId } from '../catalog/genres';
import { clamp01, lerp } from './math';
import type { FieldPoint } from './mood-field';

/** A route across the mood field. The puck glides along it while the music follows. */
export interface Journey {
  name: string;
  hint?: string;
  minutes: number;
  /** Start over at the end instead of stopping there. */
  loop: boolean;
  stops: readonly JourneyStop[];
}

export interface JourneyStop extends FieldPoint {
  /** Position in time, 0-1. */
  at: number;
  /** Genre to switch to when this stop is reached. */
  genre?: GenreId;
}

const stop = (at: number, euphoria: number, energy: number, genre?: GenreId): JourneyStop => ({
  at,
  x: euphoria / 100,
  y: energy / 100,
  ...(genre && { genre }),
});

export const JOURNEYS = {
  tides: {
    name: 'Tides',
    hint: 'Wanders forever and never strays far',
    minutes: 16,
    loop: true,
    stops: [
      stop(0, 45, 35),
      stop(0.2, 62, 48),
      stop(0.4, 76, 62),
      stop(0.6, 58, 74),
      stop(0.8, 34, 52),
      stop(1, 45, 35),
    ],
  },
  'deep-work': {
    name: 'Deep work',
    hint: 'Settle in, hold steady, ease out',
    minutes: 50,
    loop: false,
    stops: [
      stop(0, 56, 44, 'lo-fi'),
      stop(0.12, 42, 38, 'dub-techno'),
      stop(0.45, 50, 46, 'berlin-school'),
      stop(0.72, 58, 52, 'deep-house'),
      stop(0.92, 64, 36, 'lo-fi'),
      stop(1, 66, 26),
    ],
  },
  workout: {
    name: 'Workout',
    hint: 'Warm up, peak twice, cool down',
    minutes: 40,
    loop: false,
    stops: [
      stop(0, 60, 48, 'nu-disco'),
      stop(0.15, 74, 70, 'progressive-house'),
      stop(0.35, 82, 92, 'happy-hardstyle'),
      stop(0.5, 44, 74, 'drum-and-bass'),
      stop(0.7, 30, 96, 'hardcore'),
      stop(0.86, 62, 56, 'liquid-dnb'),
      stop(1, 70, 24, 'chillwave'),
    ],
  },
  'wind-down': {
    name: 'Wind down',
    hint: 'From a loud day to a quiet pillow',
    minutes: 30,
    loop: false,
    stops: [
      stop(0, 64, 52, 'chillwave'),
      stop(0.25, 60, 36, 'lo-fi'),
      stop(0.5, 62, 20, 'solo-piano'),
      stop(0.75, 58, 12, 'ambient'),
      stop(1, 52, 5, 'deep-sleep'),
    ],
  },
  'slow-sunrise': {
    name: 'Slow sunrise',
    hint: 'Wakes you one layer at a time',
    minutes: 25,
    loop: false,
    stops: [
      stop(0, 50, 6, 'ambient'),
      stop(0.3, 66, 24, 'solo-piano'),
      stop(0.6, 78, 46, 'bossa-nova'),
      stop(0.85, 84, 64, 'tropical'),
      stop(1, 88, 72, 'progressive-house'),
    ],
  },
  'night-out': {
    name: 'Night out',
    hint: 'Rooftop, club, basement, taxi home',
    minutes: 90,
    loop: false,
    stops: [
      stop(0, 70, 48, 'amapiano'),
      stop(0.2, 76, 64, 'afro-house'),
      stop(0.42, 66, 78, 'trance'),
      stop(0.62, 16, 84, 'techno'),
      stop(0.78, 26, 90, 'acid'),
      stop(0.92, 44, 54, 'uk-garage'),
      stop(1, 42, 30, 'trip-hop'),
    ],
  },
} as const satisfies Record<string, Journey>;

export type JourneyId = keyof typeof JOURNEYS;

const ease = (t: number): number => t * t * (3 - 2 * t);

export interface JourneyState extends FieldPoint {
  /** Genre of the last stop that named one. */
  genre: GenreId | null;
  finished: boolean;
}

/** Where a journey is after a share of its time. */
export function journeyAt(journey: Journey, share: number): JourneyState {
  const t = journey.loop ? share % 1 : clamp01(share);
  const { stops } = journey;
  const first = stops[0];
  if (!first) throw new Error('A journey needs at least one stop');
  let genre: GenreId | null = null;
  for (const s of stops) if (s.at <= t && s.genre) genre = s.genre;
  const nextIndex = stops.findIndex((s) => s.at > t);
  const next = nextIndex === -1 ? stops.at(-1) : stops[nextIndex];
  const from = stops[nextIndex === -1 ? stops.length - 1 : Math.max(0, nextIndex - 1)];
  const a = from ?? first;
  const b = next ?? first;
  const local = b.at > a.at ? ease(clamp01((t - a.at) / (b.at - a.at))) : 1;
  return {
    x: lerp(a.x, b.x, local),
    y: lerp(a.y, b.y, local),
    genre,
    finished: !journey.loop && share >= 1,
  };
}

/** Turn a hand-drawn line into a journey: evenly timed by distance, thinned to a few stops. */
export function journeyFromPath(path: readonly FieldPoint[], minutes: number, name = 'My route'): Journey {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as FieldPoint;
    const b = path[i] as FieldPoint;
    lengths.push((lengths[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths.at(-1) || 1;
  const count = Math.min(Math.max(2, Math.round(total * 12)), 24);
  const stops = Array.from({ length: count }, (_, i): JourneyStop => {
    const at = i / (count - 1);
    const index = lengths.findIndex((length) => length >= at * total - 1e-9);
    const point = path[index === -1 ? path.length - 1 : index] ?? { x: 0.5, y: 0.5 };
    return { at, x: clamp01(point.x), y: clamp01(point.y) };
  });
  return { name, minutes, loop: false, stops };
}
