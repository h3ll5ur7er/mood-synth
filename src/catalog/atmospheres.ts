/** Environmental sound beds, all synthesised. Recipes live in `src/audio/dsp/atmospheres.ts`. */
export const ATMOSPHERES = {
  rain: { name: 'Rain' },
  thunder: { name: 'Far thunder' },
  waves: { name: 'Waves' },
  stream: { name: 'Stream' },
  wind: { name: 'Wind' },
  fire: { name: 'Fireplace' },
  crickets: { name: 'Crickets' },
  birds: { name: 'Birds' },
  vinyl: { name: 'Vinyl' },
  tape: { name: 'Tape hiss' },
  city: { name: 'City at night' },
  train: { name: 'Night train' },
  cabin: { name: 'Spaceship cabin' },
  brown: { name: 'Brown noise' },
} as const satisfies Record<string, { name: string }>;

export type AtmosphereId = keyof typeof ATMOSPHERES;
export const ATMOSPHERE_IDS = Object.keys(ATMOSPHERES) as AtmosphereId[];
