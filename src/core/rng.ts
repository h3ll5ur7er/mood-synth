/** Deterministic randomness. The same seed always yields the same music, on every device. */
export type Rng = () => number;

/** Hash a string into a mulberry32 generator returning floats in [0, 1). */
export function createRng(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error('pick() needs a non-empty list');
  return item;
}

export const randomInt = (rng: Rng, min: number, max: number): number =>
  min + Math.floor(rng() * (max - min + 1));

const SEED_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base 32: no look-alikes

export const createSeed = (rng: Rng = Math.random): string =>
  Array.from({ length: 6 }, () => pick(rng, [...SEED_ALPHABET])).join('');

export const isSeed = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9A-Z]{4,12}$/.test(value);
