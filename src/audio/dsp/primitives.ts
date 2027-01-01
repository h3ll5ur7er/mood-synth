import { createRng, type Rng } from '../../core/rng';

/** Mono or stereo audio as plain numbers. */
export type Channels = Float32Array<ArrayBuffer>[];

export const seconds = (duration: number, sampleRate: number): Float32Array<ArrayBuffer> =>
  new Float32Array(Math.max(1, Math.ceil(duration * sampleRate)));

/** White noise in [-1, 1) that is the same on every device. */
export function noiseSource(seed: string): () => number {
  const rng: Rng = createRng(`noise:${seed}`);
  return () => rng() * 2 - 1;
}

export type FilterType = 'lowpass' | 'highpass' | 'bandpass';

/** Second-order filter after the Audio EQ Cookbook. Returns a function that processes one sample. */
export function biquad(
  type: FilterType,
  frequency: number,
  q: number,
  sampleRate: number,
): (x: number) => number {
  const w = (2 * Math.PI * Math.min(frequency, sampleRate * 0.47)) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  let b0: number;
  let b1: number;
  let b2: number;
  if (type === 'lowpass') {
    b1 = 1 - cos;
    b0 = b2 = b1 / 2;
  } else if (type === 'highpass') {
    b1 = -(1 + cos);
    b0 = b2 = -b1 / 2;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const [B0, B1, B2, A1, A2] = [b0 / a0, b1 / a0, b2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = B0 * x + B1 * x1 + B2 * x2 - A1 * y1 - A2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** One-pole low-pass whose corner can move while it runs. */
export function onePole(sampleRate: number): (x: number, frequency: number) => number {
  let y = 0;
  return (x, frequency) => {
    y += (1 - Math.exp((-2 * Math.PI * frequency) / sampleRate)) * (x - y);
    return y;
  };
}

export function peakOf(channels: Channels): number {
  let peak = 0;
  for (const data of channels)
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] as number));
  return peak;
}

export function rmsOf(channels: Channels): number {
  let sum = 0;
  let count = 0;
  for (const data of channels) {
    for (let i = 0; i < data.length; i++) sum += (data[i] as number) ** 2;
    count += data.length;
  }
  return Math.sqrt(sum / count);
}

export function scale(channels: Channels, factor: number): Channels {
  for (const data of channels) for (let i = 0; i < data.length; i++) (data[i] as number) *= factor;
  return channels;
}

export const normalizePeak = (channels: Channels, target = 1): Channels =>
  scale(channels, target / (peakOf(channels) || 1));
export const normalizeRms = (channels: Channels, target: number): Channels =>
  scale(channels, target / (rmsOf(channels) || 1));

/** Short fades at the edges, so one-shots never click. */
export function fadeEdges(channels: Channels, sampleRate: number, fadeIn = 0.0004, fadeOut = 0.02): Channels {
  const rise = Math.floor(fadeIn * sampleRate);
  const fall = Math.floor(fadeOut * sampleRate);
  for (const data of channels) {
    for (let i = 0; i < rise; i++) (data[i] as number) *= i / rise;
    for (let i = 0; i < fall; i++) (data[data.length - 1 - i] as number) *= i / fall;
  }
  return channels;
}

/**
 * Turn a recording that is longer than the wanted loop into a seamless one, by fading the overhang
 * into the beginning.
 */
export function closeLoop(channels: Channels, loopLength: number): Channels {
  return channels.map((data) => {
    const overhang = data.length - loopLength;
    const loop = data.slice(0, loopLength);
    for (let i = 0; i < overhang; i++) {
      const t = i / overhang;
      loop[i] = (data[i] as number) * Math.sqrt(t) + (data[loopLength + i] as number) * Math.sqrt(1 - t);
    }
    return loop;
  });
}

/** Equal-power gains for a position between -1 and 1. */
export const panGains = (position: number): [number, number] => {
  const angle = ((position + 1) * Math.PI) / 4;
  return [Math.cos(angle), Math.sin(angle)];
};
