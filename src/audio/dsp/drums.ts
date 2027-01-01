import type {
  ClapSpec,
  ClickSpec,
  CowbellSpec,
  DrumSkinSpec,
  DrumSpec,
  KickSpec,
  Kit,
  MetalSpec,
  ShakerSpec,
  SnareSpec,
} from '../../catalog/kits';
import type { DrumVoice } from '../../core/channels';
import { lerp } from '../../core/math';
import { biquad, fadeEdges, noiseSource, normalizePeak, seconds, type Channels } from './primitives';

type Mono = Float32Array<ArrayBuffer>;
const TAU = 2 * Math.PI;

const fill = (duration: number, sampleRate: number, at: (t: number, i: number) => number): Mono => {
  const data = seconds(duration, sampleRate);
  for (let i = 0; i < data.length; i++) data[i] = at(i / sampleRate, i);
  return data;
};

function kick(spec: KickSpec, sampleRate: number): Mono {
  const noise = noiseSource('kick');
  const tick = biquad('highpass', 1800, 0.7, sampleRate);
  const push = 1 + spec.drive * 7;
  const squash = Math.tanh(push);
  let phase = 0;
  return fill(Math.min(1.6, spec.decay * 4.5 + 0.1), sampleRate, (t) => {
    const frequency =
      spec.to +
      (spec.from - spec.to) * (0.75 * Math.exp(-t / spec.bend) + 0.25 * Math.exp(-t / (spec.bend * 0.25)));
    phase += (TAU * frequency) / sampleRate;
    const level = t < 0.018 ? 1 : Math.exp(-(t - 0.018) / (spec.decay * 0.62));
    const body = Math.tanh(Math.sin(phase) * push * (0.35 + 0.65 * level)) / squash;
    const click = tick(noise()) * Math.exp(-t / 0.0035) * spec.click;
    return body * level + click;
  });
}

function snare(spec: SnareSpec, sampleRate: number): Mono {
  const noise = noiseSource('snare');
  const band = biquad('bandpass', spec.color, 0.55, sampleRate);
  const air = biquad('highpass', spec.color * 1.9, 0.7, sampleRate);
  let low = 0;
  let high = 0;
  return fill(spec.noiseDecay * 6 + 0.08, sampleRate, (t) => {
    const bend = 1 + 0.55 * Math.exp(-t / 0.012);
    low += (TAU * spec.tone * bend) / sampleRate;
    high += (TAU * spec.tone * 1.63 * bend) / sampleRate;
    const body = (Math.sin(low) + 0.45 * Math.sin(high)) * Math.exp(-t / spec.bodyDecay) * spec.body;
    const white = noise();
    const wires = (band(white) * 1.7 + air(white) * 0.5) * spec.noise;
    const crack = Math.exp(-t / 0.006) * 0.5;
    return body + wires * (Math.exp(-t / spec.noiseDecay) * 0.85 + crack);
  });
}

function clap(spec: ClapSpec, sampleRate: number): Mono {
  const noise = noiseSource('clap');
  const band = biquad('bandpass', spec.color, 0.9, sampleRate);
  const body = biquad('highpass', spec.color * 0.5, 0.7, sampleRate);
  const hands = [0, 1, 2.1].map((n) => n * spec.spread);
  const last = hands.at(-1) ?? 0;
  return fill(last + spec.decay * 6, sampleRate, (t) => {
    let level = 0;
    for (const start of hands) if (t >= start) level = Math.max(level, Math.exp(-(t - start) / 0.0052));
    if (t >= last) level = Math.max(level, 0.8 * Math.exp(-(t - last) / spec.decay));
    return body(band(noise())) * level;
  });
}

/** Ratios of the six square oscillators inside a famous drum machine's cymbal circuit. */
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

function metal(spec: MetalSpec, sampleRate: number): Mono {
  const noise = noiseSource('metal');
  const high = biquad('highpass', spec.color, 0.75, sampleRate);
  const higher = biquad('highpass', spec.color * 0.8, 0.75, sampleRate);
  const body = biquad('bandpass', spec.color * 0.75, 1.1, sampleRate);
  const phases = METAL.map((_, i) => i * 0.137);
  const long = spec.decay > 0.3;
  return fill(Math.min(3.2, spec.decay * 5 + 0.03), sampleRate, (t) => {
    let ring = 0;
    for (let i = 0; i < METAL.length; i++) {
      const phase = ((phases[i] as number) + ((METAL[i] as number) * 1.55 * spec.pitch) / sampleRate) % 1;
      phases[i] = phase;
      ring += phase < 0.5 ? 1 : -1;
    }
    const source = noise() * (1 - spec.ring) * 0.9 + (ring / 6) * spec.ring * 1.6;
    const level =
      Math.exp(-t / spec.decay) + (long ? 0.6 * Math.exp(-t / 0.03) : 0.25 * Math.exp(-t / 0.006));
    return (higher(high(source)) + body(source) * 0.25) * level;
  });
}

function skin(spec: DrumSkinSpec, sampleRate: number): Mono {
  const noise = noiseSource('skin');
  const slap = biquad('bandpass', spec.pitch * 7, 0.8, sampleRate);
  let phase = 0;
  let second = 0;
  return fill(spec.decay * 6, sampleRate, (t) => {
    const frequency = spec.pitch * (1 + spec.bend * Math.exp(-t / 0.035));
    phase += (TAU * frequency) / sampleRate;
    second += (TAU * frequency * 1.59) / sampleRate;
    const tone =
      Math.sin(phase) * Math.exp(-t / spec.decay) +
      0.32 * Math.sin(second) * Math.exp(-t / (spec.decay * 0.35));
    return tone + slap(noise()) * spec.slap * 1.8 * Math.exp(-t / 0.008);
  });
}

function shaker(spec: ShakerSpec, sampleRate: number): Mono {
  const noise = noiseSource('shaker');
  const high = biquad('highpass', spec.color, 0.8, sampleRate);
  const band = biquad('bandpass', spec.color * 1.15, 0.9, sampleRate);
  return fill(spec.attack + spec.decay * 5, sampleRate, (t) => {
    const level = t < spec.attack ? (t / spec.attack) ** 2 : Math.exp(-(t - spec.attack) / spec.decay);
    const white = noise();
    return (high(white) * 0.5 + band(white)) * level;
  });
}

function click(spec: ClickSpec, sampleRate: number): Mono {
  const noise = noiseSource('click');
  const band = biquad('bandpass', spec.pitch * 1.8, 1.4, sampleRate);
  return fill(Math.max(0.06, spec.decay * 7), sampleRate, (t) => {
    const wood = Math.sin(TAU * spec.pitch * t) + 0.5 * Math.sin(TAU * spec.pitch * 2.71 * t);
    const tail = Math.exp(-t / spec.decay);
    return wood * tail * (0.35 + spec.wood * 0.65) + band(noise()) * Math.exp(-t / 0.003) * (1.4 - spec.wood);
  });
}

function cowbell(spec: CowbellSpec, sampleRate: number): Mono {
  const band = biquad('bandpass', spec.pitch * 1.7, 1.1, sampleRate);
  return fill(spec.decay * 5, sampleRate, (t) => {
    const square = (f: number): number => ((t * f) % 1 < 0.5 ? 1 : -1);
    const level = 0.55 * Math.exp(-t / 0.014) + 0.5 * Math.exp(-t / spec.decay);
    return band(square(spec.pitch) + square(spec.pitch * 1.482)) * level;
  });
}

function renderVoice(spec: DrumSpec, sampleRate: number): Mono {
  switch (spec.type) {
    case 'kick':
      return kick(spec, sampleRate);
    case 'snare':
      return snare(spec, sampleRate);
    case 'clap':
      return clap(spec, sampleRate);
    case 'metal':
      return metal(spec, sampleRate);
    case 'skin':
      return skin(spec, sampleRate);
    case 'shaker':
      return shaker(spec, sampleRate);
    case 'click':
      return click(spec, sampleRate);
    case 'cowbell':
      return cowbell(spec, sampleRate);
  }
}

/** Fewer bits and a lower sample rate, like the samplers of the eighties. */
function crush(data: Mono, amount: number): void {
  const hold = Math.round(lerp(1, 7, amount));
  const levels = Math.round(lerp(180, 10, Math.sqrt(amount)));
  let held = 0;
  for (let i = 0; i < data.length; i++) {
    if (i % hold === 0) held = Math.round((data[i] as number) * levels) / levels;
    data[i] = held;
  }
}

/** A worn record: no highs, soft saturation. */
function dust(data: Mono, amount: number, sampleRate: number): void {
  const low = biquad('lowpass', lerp(15000, 4800, amount), 0.7, sampleRate);
  const push = 1 + amount * 1.6;
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh(low(data[i] as number) * push) / Math.tanh(push);
}

/** A short room, gated so that it never washes over the next hit. */
function room(data: Mono, amount: number, sampleRate: number): Channels {
  const gate = lerp(0.1, 0.34, amount);
  const length = data.length + Math.ceil(gate * sampleRate);
  const delays = [0.0113, 0.0171, 0.0229, 0.0307];
  return [0, 1].map((side) => {
    const out = new Float32Array(length);
    for (const [index, delay] of delays.entries()) {
      const size = Math.round((delay + side * 0.0007 * (index + 1)) * sampleRate);
      const line = new Float32Array(size);
      const shade = biquad('lowpass', 5200, 0.6, sampleRate);
      const feedback = lerp(0.5, 0.8, amount);
      for (let i = 0; i < length; i++) {
        const slot = i % size;
        const delayed = shade(line[slot] as number);
        line[slot] = (data[i] ?? 0) + delayed * feedback;
        (out[i] as number) += delayed * 0.22 * amount;
      }
    }
    const fade = Math.floor(0.05 * sampleRate);
    for (let i = 0; i < length; i++) {
      const tail = Math.min(1, (length - i) / fade);
      out[i] = (data[i] ?? 0) + (out[i] as number) * tail;
    }
    return out;
  });
}

/** Deep drums stay dry, or the low end turns to fog. */
const ROOM_SHARE: Partial<Record<DrumVoice, number>> = {
  kick: 0.25,
  hat: 0.3,
  shaker: 0.3,
  crash: 0.2,
  ride: 0.2,
  open: 0.3,
};

export function renderDrum(kit: Kit, voice: DrumVoice, sampleRate: number): Channels {
  const data = renderVoice(kit.voices[voice], sampleRate);
  normalizePeak([data]);
  if (kit.dust) dust(data, kit.dust, sampleRate);
  if (kit.crush) crush(data, kit.crush);
  const amount = (kit.room ?? 0) * (ROOM_SHARE[voice] ?? 1);
  const channels = amount > 0.05 ? room(data, amount, sampleRate) : [data];
  return fadeEdges(normalizePeak(channels, 0.95), sampleRate, 0.0002, 0.012);
}
