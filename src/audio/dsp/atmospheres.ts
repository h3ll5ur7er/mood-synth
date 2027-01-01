import type { AtmosphereId } from '../../catalog/atmospheres';
import { clamp } from '../../core/math';
import { createRng, type Rng } from '../../core/rng';
import { biquad, closeLoop, noiseSource, normalizeRms, onePole, panGains, type Channels } from './primitives';

const LOOP_SECONDS = 12;
const OVERHANG_SECONDS = 2;
const TAU = 2 * Math.PI;

/** What a recipe works with: two empty channels and helpers to fill them. */
interface Canvas {
  sampleRate: number;
  length: number;
  rng: Rng;
  /** Add a continuous sound. `at` gets the time and the channel. */
  bed: (make: (side: 0 | 1) => (t: number, i: number) => number) => void;
  /** Add a short sound at a random place. */
  event: (at: number, duration: number, pan: number, sample: (t: number) => number) => void;
  noise: (name: string, side?: number) => () => number;
}

/** Slow random movement between 0 and 1. */
function drift(rng: Rng, rate: number): (t: number) => number {
  const parts = [1, 1.73, 2.91].map((n) => ({ f: rate * n, p: rng() * TAU, a: 1 / n }));
  const sum = parts.reduce((total, part) => total + part.a, 0);
  return (t) =>
    0.5 + (0.5 * parts.reduce((total, { f, p, a }) => total + a * Math.sin(TAU * f * t + p), 0)) / sum;
}

/** Leaky integration turns white noise into the deep rumble of brown noise. */
function brown(noise: () => number): () => number {
  let y = 0;
  return () => (y = y * 0.997 + noise() * 0.055);
}

const many = (rng: Rng, perSecond: number, place: (at: number) => void): void => {
  const count = Math.round(perSecond * (LOOP_SECONDS + OVERHANG_SECONDS));
  for (let i = 0; i < count; i++) place(rng() * (LOOP_SECONDS + OVERHANG_SECONDS));
};

function crackle(c: Canvas, perSecond: number, loud: number, color: [number, number], decay: number): void {
  many(c.rng, perSecond, (at) => {
    const frequency = color[0] + c.rng() * (color[1] - color[0]);
    const level = loud * c.rng() ** 3;
    c.event(
      at,
      decay * 6,
      c.rng() * 1.6 - 0.8,
      (t) => level * Math.sin(TAU * frequency * t) * Math.exp(-t / decay),
    );
  });
}

const RECIPES: Record<AtmosphereId, (c: Canvas) => void> = {
  rain(c) {
    c.bed((side) => {
      const noise = c.noise('rain', side);
      const high = biquad('highpass', 700, 0.6, c.sampleRate);
      const low = biquad('lowpass', 7200, 0.6, c.sampleRate);
      const body = biquad('bandpass', 420, 0.5, c.sampleRate);
      return () => {
        const white = noise();
        return low(high(white)) * 0.26 + body(white) * 0.2;
      };
    });
    many(c.rng, 34, (at) => {
      const frequency = 900 + c.rng() * 3600;
      const level = 0.34 * c.rng() ** 2.4;
      c.event(
        at,
        0.05,
        c.rng() * 2 - 1,
        (t) => level * Math.sin(TAU * frequency * (1 + t * 5) * t) * Math.exp(-t / 0.008),
      );
    });
  },
  thunder(c) {
    c.bed((side) => {
      const rumble = brown(c.noise('thunder', side));
      return () => rumble() * 0.05;
    });
    for (const at of [1.6, 7.4]) {
      const noise = brown(c.noise(`clap${at}`));
      const shake = drift(c.rng, 1.9);
      const low = biquad('lowpass', 150, 0.7, c.sampleRate);
      c.event(
        at,
        5.2,
        c.rng() - 0.5,
        (t) => low(noise()) * 3 * Math.min(1, t / 0.25) * Math.exp(-t / 1.4) * (0.35 + shake(t)),
      );
    }
  },
  waves(c) {
    c.bed((side) => {
      const noise = c.noise('waves', side);
      const shade = onePole(c.sampleRate);
      const deep = brown(c.noise('deep', side));
      // Two waves per loop, the second one smaller.
      const swell = (t: number): number => {
        const wave = (offset: number, size: number): number => {
          const p = (((t - offset - side * 0.12) % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
          return p < 2.4 ? size * (p / 2.4) ** 2.2 : size * Math.exp(-(p - 2.4) / 1.5);
        };
        return wave(0.5, 1) + wave(6.2, 0.7);
      };
      return (t) => {
        const level = swell(t);
        return shade(noise(), 380 + 4200 * level * level) * (0.1 + level * 0.9) + deep() * 0.14;
      };
    });
  },
  stream(c) {
    c.bed((side) => {
      const noise = c.noise('stream', side);
      const bands = [520, 980, 1900, 3600].map((f) => ({
        filter: biquad('bandpass', f, 1.3, c.sampleRate),
        level: drift(c.rng, 0.35 + f / 9000),
      }));
      return (t) => {
        const white = noise();
        return bands.reduce((sum, band) => sum + band.filter(white) * (0.25 + 0.75 * band.level(t)), 0) * 0.5;
      };
    });
    many(c.rng, 9, (at) => {
      const from = 420 + c.rng() * 900;
      const rise = 2 + c.rng() * 6;
      const level = 0.2 * c.rng();
      c.event(
        at,
        0.16,
        c.rng() * 1.6 - 0.8,
        (t) => level * Math.sin(TAU * from * (t + rise * t * t)) * Math.sin((Math.PI * t) / 0.16),
      );
    });
  },
  wind(c) {
    c.bed((side) => {
      const noise = c.noise('wind', side);
      const gust = drift(c.rng, 0.09);
      const colour = drift(c.rng, 0.13);
      let low = 0;
      let band = 0;
      // A state-variable filter, because its corner has to move.
      return (t) => {
        const g = gust(t);
        const f = 2 * Math.sin((Math.PI * (230 + 620 * colour(t) * g)) / c.sampleRate);
        low += f * band;
        const high = noise() - low - 0.32 * band;
        band += f * high;
        return band * (0.08 + 0.5 * g * g);
      };
    });
  },
  fire(c) {
    c.bed((side) => {
      const rumble = brown(c.noise('fire', side));
      const flicker = drift(c.rng, 0.7);
      const hiss = biquad('bandpass', 2400, 0.6, c.sampleRate);
      const noise = c.noise('hiss', side);
      return (t) => rumble() * (0.3 + 0.35 * flicker(t)) + hiss(noise()) * 0.05;
    });
    crackle(c, 11, 0.9, [900, 4200], 0.0024);
    crackle(c, 2.2, 1.6, [400, 1400], 0.006);
  },
  crickets(c) {
    c.bed((side) => {
      const noise = c.noise('night', side);
      const low = biquad('lowpass', 900, 0.6, c.sampleRate);
      return () => low(noise()) * 0.035;
    });
    for (let cricket = 0; cricket < 5; cricket++) {
      const frequency = 3900 + c.rng() * 1100;
      const pause = 0.62 + c.rng() * 0.5;
      const pan = c.rng() * 2 - 1;
      const level = 0.05 + c.rng() * 0.08;
      for (let at = c.rng() * pause; at < LOOP_SECONDS + OVERHANG_SECONDS; at += pause) {
        c.event(at, 0.26, pan, (t) => {
          const pulse = Math.max(0, Math.sin(TAU * 17 * t));
          return level * Math.sin(TAU * frequency * t) * pulse * Math.sin((Math.PI * t) / 0.26);
        });
      }
    }
  },
  birds(c) {
    c.bed((side) => {
      const noise = c.noise('leaves', side);
      const band = biquad('bandpass', 1800, 0.5, c.sampleRate);
      const sway = drift(c.rng, 0.16);
      return (t) => band(noise()) * (0.02 + 0.045 * sway(t));
    });
    many(c.rng, 0.85, (start) => {
      const base = 2300 + c.rng() * 2100;
      const pan = c.rng() * 1.8 - 0.9;
      const level = 0.06 + c.rng() * 0.16;
      const notes = 2 + Math.floor(c.rng() * 5);
      const gap = 0.09 + c.rng() * 0.12;
      const slide = (c.rng() - 0.35) * 2600;
      for (let n = 0; n < notes; n++) {
        const pitch = base * (1 + (c.rng() - 0.5) * 0.16);
        const length = gap * 0.75;
        c.event(start + n * gap, length, pan, (t) => {
          const warble = 130 * Math.sin(TAU * 32 * t);
          return (
            level *
            Math.sin(TAU * (pitch * t + (slide * t * t) / 2) + warble / 60) *
            Math.sin((Math.PI * t) / length) ** 2
          );
        });
      }
    });
  },
  vinyl(c) {
    c.bed((side) => {
      const noise = c.noise('groove', side);
      const band = biquad('bandpass', 1100, 0.4, c.sampleRate);
      const rumble = brown(c.noise('rumble', side));
      return () => band(noise()) * 0.05 + rumble() * 0.04;
    });
    crackle(c, 26, 0.5, [1800, 6000], 0.0007);
    crackle(c, 2.4, 1.1, [900, 2600], 0.0018);
  },
  tape(c) {
    c.bed((side) => {
      const noise = c.noise('tape', side);
      const high = biquad('highpass', 2600, 0.5, c.sampleRate);
      const breathe = drift(c.rng, 0.4);
      return (t) => high(noise()) * (0.16 + 0.03 * breathe(t)) + 0.006 * Math.sin(TAU * 50 * t);
    });
  },
  city(c) {
    c.bed((side) => {
      const rumble = brown(c.noise('city', side));
      const noise = c.noise('street', side);
      const band = biquad('bandpass', 520, 0.5, c.sampleRate);
      const traffic = drift(c.rng, 0.12);
      return (t) => rumble() * 0.3 + band(noise()) * (0.05 + 0.09 * traffic(t));
    });
    for (let car = 0; car < 4; car++) {
      const noise = c.noise(`car${car}`);
      const band = biquad('bandpass', 700 + c.rng() * 500, 0.7, c.sampleRate);
      const level = 0.3 + c.rng() * 0.3;
      c.event(
        c.rng() * 10,
        3.6,
        c.rng() * 1.6 - 0.8,
        (t) => band(noise()) * level * Math.sin((Math.PI * t) / 3.6) ** 3,
      );
    }
  },
  train(c) {
    c.bed((side) => {
      const rumble = brown(c.noise('train', side));
      const noise = c.noise('air', side);
      const band = biquad('bandpass', 340, 0.6, c.sampleRate);
      const sway = drift(c.rng, 0.25);
      return (t) => rumble() * (0.5 + 0.15 * sway(t)) + band(noise()) * 0.14;
    });
    // Twelve seconds hold exactly eight rail joints, each hit by two wheels.
    for (let joint = 0; joint < 10; joint++) {
      for (const offset of [0, 0.17]) {
        const noise = c.noise(`joint${joint}${offset}`);
        const low = biquad('lowpass', 420, 1.2, c.sampleRate);
        c.event(
          joint * 1.5 + offset + 0.1,
          0.24,
          offset ? 0.25 : -0.25,
          (t) => low(noise()) * 1.5 * Math.exp(-t / 0.035),
        );
      }
    }
  },
  cabin(c) {
    c.bed((side) => {
      const noise = c.noise('vent', side);
      const low = biquad('lowpass', 620, 0.6, c.sampleRate);
      const rumble = brown(c.noise('engine', side));
      const beat = side ? 0.083 : -0.083;
      return (t) =>
        low(noise()) * 0.3 +
        rumble() * 0.3 +
        0.05 * Math.sin(TAU * (55 + beat) * t) +
        0.03 * Math.sin(TAU * (110 - beat) * t) +
        0.012 * Math.sin(TAU * 220 * t);
    });
  },
  brown(c) {
    c.bed((side) => {
      const source = brown(c.noise('brown', side));
      return () => source();
    });
  },
};

export function renderAtmosphere(id: AtmosphereId, sampleRate: number): Channels {
  const length = Math.round((LOOP_SECONDS + OVERHANG_SECONDS) * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const channels: Channels = [left, right];
  const canvas: Canvas = {
    sampleRate,
    length,
    rng: createRng(`atmosphere:${id}`),
    noise: (name, side = 0) => noiseSource(`${id}:${name}:${side}`),
    bed(make) {
      channels.forEach((data, side) => {
        const sample = make(side as 0 | 1);
        for (let i = 0; i < length; i++) (data[i] as number) += sample(i / sampleRate, i);
      });
    },
    event(at, duration, pan, sample) {
      const start = Math.floor(at * sampleRate);
      const end = Math.min(length, start + Math.floor(duration * sampleRate));
      const gains = panGains(clamp(pan, -1, 1));
      for (let i = start; i < end; i++) {
        const value = sample((i - start) / sampleRate);
        (left[i] as number) += value * gains[0];
        (right[i] as number) += value * gains[1];
      }
    },
  };
  RECIPES[id](canvas);
  return normalizeRms(closeLoop(channels, Math.round(LOOP_SECONDS * sampleRate)), 0.1);
}
