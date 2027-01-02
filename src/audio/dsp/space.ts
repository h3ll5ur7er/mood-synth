import { lerp } from '../../core/math';
import { noiseSource, seconds, type Channels } from './primitives';

/**
 * Length of the reverb tail for a room size between 0 and 1. Convolution costs time in proportion,
 * and beyond four seconds phones start to struggle while the ear hardly notices.
 */
export const reverbSeconds = (size: number): number => lerp(0.4, 3.6, size ** 1.4);
export const LONGEST_REVERB = reverbSeconds(1);

/**
 * Impulse response of a room that does not exist: a few early reflections, then diffuse noise whose
 * highs die first.
 */
export function renderImpulse(size: number, sampleRate: number): Channels {
  const duration = reverbSeconds(size);
  const attack = lerp(0.004, 0.03, size);
  return [0, 1].map((side) => {
    const data = seconds(duration, sampleRate);
    const noise = noiseSource(`impulse:${side}`);
    let low = 0;
    let energy = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const time = i / sampleRate;
      const openness = lerp(0.82, 0.1, Math.sqrt(t));
      low += openness * (noise() - low);
      const value = low * Math.exp(-4.4 * t) * (1 - t) * Math.min(1, time / attack);
      data[i] = value;
      energy += value * value;
    }
    const level = 1 / Math.sqrt(energy);
    for (let i = 0; i < data.length; i++) (data[i] as number) *= level * 0.9;
    for (let tap = 1; tap <= 6; tap++) {
      const at = Math.round((0.006 + tap * 0.0067 * (1 + size * 2) + side * 0.0019 * tap) * sampleRate);
      if (at < data.length) (data[at] as number) += (tap % 2 ? 0.16 : -0.13) * (1 - tap / 9);
    }
    return data;
  });
}
