import { MOODS, type Mood } from '../catalog/moods';
import { clamp01 } from './math';
import { MACROS, type MacroId, type Macros } from './macros';

/*
 * The mood field is the plane spanned by Euphoria (x) and Energy (y). Moods are fixed points on it.
 * Between them the remaining macros are blended by distance, so dragging the puck morphs one mood
 * into the next without ever jumping.
 */

export interface FieldPoint {
  x: number;
  y: number;
}

export const fieldPoint = (macros: Macros): FieldPoint => ({ x: macros.euphoria, y: macros.energy });

const BLENDED = MACROS.filter((id) => id !== 'euphoria' && id !== 'energy');

/** Inverse-distance weighting. Close moods dominate and a mood's own position returns it exactly. */
export function blendMacros(point: FieldPoint, moods: readonly Mood[] = Object.values(MOODS)): Macros {
  const weights = moods.map((mood) => {
    const dx = mood.macros.euphoria - point.x;
    const dy = mood.macros.energy - point.y;
    return 1 / (dx * dx + dy * dy + 0.0004) ** 2;
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const blended = Object.fromEntries(
    BLENDED.map((id) => [
      id,
      clamp01(moods.reduce((sum, mood, i) => sum + mood.macros[id] * (weights[i] as number), 0) / total),
    ]),
  ) as Record<Exclude<MacroId, 'euphoria' | 'energy'>, number>;
  return { ...blended, euphoria: clamp01(point.x), energy: clamp01(point.y) };
}

/** Id of the closest mood, and how far away it is. */
export function nearestMood<K extends string>(
  point: FieldPoint,
  moods: Record<K, Mood>,
): { id: K; distance: number } | null {
  let best: { id: K; distance: number } | null = null;
  for (const id of Object.keys(moods) as K[]) {
    const { euphoria, energy } = moods[id].macros;
    const distance = Math.hypot(euphoria - point.x, energy - point.y);
    if (!best || distance < best.distance) best = { id, distance };
  }
  return best;
}

/**
 * Move the puck while respecting what the listener dialled in by hand: their personal offset from
 * the blend travels along and fades as the puck gets further from where the drag began.
 */
export function dragMacros(start: Macros, to: FieldPoint, moods?: readonly Mood[]): Macros {
  const origin = fieldPoint(start);
  const before = blendMacros(origin, moods);
  const after = blendMacros(to, moods);
  const keep = Math.exp(-Math.hypot(to.x - origin.x, to.y - origin.y) * 4);
  const result = { ...after };
  for (const id of BLENDED) result[id] = clamp01(after[id] + (start[id] - before[id]) * keep);
  return result;
}
