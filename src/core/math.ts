export const clamp = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x));
export const clamp01 = (x: number): number => clamp(x, 0, 1);
export const mod = (a: number, n: number): number => ((a % n) + n) % n;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 below `from`, 1 above `to`, straight line in between. */
export const ramp = (x: number, from: number, to: number): number => clamp01((x - from) / (to - from));

export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const dbToGain = (db: number): number => 10 ** (db / 20);
