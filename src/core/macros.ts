/** The eight big knobs. All run from 0 to 1. */
export const MACROS = [
  'energy',
  'euphoria',
  'brightness',
  'warmth',
  'space',
  'complexity',
  'groove',
  'retro',
] as const;
export type MacroId = (typeof MACROS)[number];
export type Macros = Record<MacroId, number>;

export const MACRO_INFO: Record<MacroId, { name: string; low: string; high: string }> = {
  energy: { name: 'Energy', low: 'calm', high: 'wild' },
  euphoria: { name: 'Euphoria', low: 'dark', high: 'happy' },
  brightness: { name: 'Brightness', low: 'muffled', high: 'sharp' },
  warmth: { name: 'Warmth', low: 'clean', high: 'saturated' },
  space: { name: 'Space', low: 'dry', high: 'vast' },
  complexity: { name: 'Complexity', low: 'simple', high: 'busy' },
  groove: { name: 'Groove', low: 'on the grid', high: 'loose' },
  retro: { name: 'Retro', low: 'modern', high: '8-bit' },
};

export const DEFAULT_MACROS: Macros = {
  energy: 0.5,
  euphoria: 0.5,
  brightness: 0.5,
  warmth: 0.35,
  space: 0.5,
  complexity: 0.4,
  groove: 0.35,
  retro: 0.1,
};

/** Build a macro set from percentages in `MACROS` order. Keeps the mood catalog readable. */
export function macros(...percent: [number, number, number, number, number, number, number, number]): Macros {
  return Object.fromEntries(MACROS.map((id, i) => [id, (percent[i] as number) / 100])) as Macros;
}
