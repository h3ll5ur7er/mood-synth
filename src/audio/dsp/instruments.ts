import type {
  EnsembleSpec,
  FmSpec,
  ModalSpec,
  SampleSpec,
  SpectrumId,
  StringSpec,
} from '../../catalog/samples';
import { midiToHz } from '../../core/math';
import { createRng } from '../../core/rng';
import {
  biquad,
  fadeEdges,
  noiseSource,
  normalizePeak,
  normalizeRms,
  panGains,
  seconds,
  type Channels,
} from './primitives';

/** Samples get played up to this much faster than recorded, so partials need headroom. */
const MAX_REPITCH = 1.5;
const TABLE_SIZE = 4096;
/** Length of ensemble loops. All frequencies inside are whole cycles per loop. */
const LOOP_SECONDS = 2.5;

const bump = (f: number, centre: number, width: number): number => Math.exp(-(((f - centre) / width) ** 2));

/** Level of harmonic `n` at frequency `f`. */
const SPECTRA: Record<SpectrumId, (n: number, f: number) => number> = {
  saw: (n) => 1 / n,
  softSaw: (n) => 1 / n ** 1.35,
  strings: (n, f) =>
    (1 / n) *
    (0.35 + bump(f, 480, 260) + 0.8 * bump(f, 1250, 500) + 0.5 * bump(f, 2900, 900)) *
    (1 / (1 + (f / 5200) ** 2)),
  ah: (n, f) =>
    (1 / n ** 0.7) *
    (0.05 +
      bump(f, 720, 190) +
      0.62 * bump(f, 1180, 230) +
      0.22 * bump(f, 2700, 420) +
      0.1 * bump(f, 3500, 500)),
  ooh: (n, f) =>
    (1 / n ** 0.9) * (0.1 + bump(f, 340, 200) + 0.3 * bump(f, 820, 220) + 0.05 * bump(f, 2500, 400)),
  organ: (n) => [0.8, 1, 0.62, 0.5, 0, 0.22, 0, 0.18][n - 1] ?? 0,
  glass: (n) => ({ 1: 1, 2: 0.18, 3: 0.3, 6: 0.16, 9: 0.07, 14: 0.03 })[n] ?? 0,
  brass: (n, f) => (n < 6 ? 0.75 + 0.05 * n : 6 / n ** 1.15) / (1 + (f / 4200) ** 2) / Math.sqrt(n),
  hollow: (n) => (n % 2 ? 1 / n ** 1.15 : 0.12 / n),
};

function wavetable(spectrum: SpectrumId, frequency: number, sampleRate: number): Float32Array {
  const table = new Float32Array(TABLE_SIZE + 1);
  const highest = Math.min(400, Math.floor((sampleRate * 0.46) / MAX_REPITCH / frequency));
  const rng = createRng(spectrum);
  for (let n = 1; n <= highest; n++) {
    const level = SPECTRA[spectrum](n, n * frequency);
    if (level < 0.0004) continue;
    // Saws keep their phase. Voices sound smoother with scattered phases.
    const phase = spectrum === 'saw' || spectrum === 'softSaw' ? 0 : rng() * 2 * Math.PI;
    for (let i = 0; i < TABLE_SIZE; i++) {
      (table[i] as number) += level * Math.sin((2 * Math.PI * n * i) / TABLE_SIZE + phase);
    }
  }
  table[TABLE_SIZE] = table[0] as number;
  return table;
}

function renderEnsemble(spec: EnsembleSpec, midi: number, sampleRate: number): Channels {
  const length = Math.round(LOOP_SECONDS * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const base = midiToHz(midi);
  const table = wavetable(spec.spectrum, base, sampleRate);
  const rng = createRng(`${spec.spectrum}:${midi}`);
  for (let voice = 0; voice < spec.voices; voice++) {
    const position = spec.voices > 1 ? (voice / (spec.voices - 1)) * 2 - 1 : 0;
    const frequency = base * 2 ** ((position * spec.spread) / 1200);
    const cycles = Math.round(frequency * LOOP_SECONDS);
    const vibratoCycles = Math.round((4.6 + rng() * 1.6) * LOOP_SECONDS);
    const vibratoPhase = rng() * 2 * Math.PI;
    const depth = (cycles * spec.vibrato * Math.LN2) / 1200 / (2 * Math.PI * vibratoCycles);
    const start = rng();
    // Neighbouring voices sit on opposite sides.
    const [gainLeft, gainRight] = panGains((voice % 2 ? 1 : -1) * Math.abs(position) * 0.85);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const turns = start + cycles * t + depth * Math.sin(2 * Math.PI * vibratoCycles * t + vibratoPhase);
      const index = (turns - Math.floor(turns)) * TABLE_SIZE;
      const whole = Math.floor(index);
      const a = table[whole] as number;
      const value = a + ((table[whole + 1] as number) - a) * (index - whole);
      (left[i] as number) += value * gainLeft;
      (right[i] as number) += value * gainRight;
    }
  }
  return normalizeRms([left, right], 0.22);
}

function renderModal(spec: ModalSpec, midi: number, sampleRate: number): Channels {
  const data = seconds(spec.seconds, sampleRate);
  const base = midiToHz(midi);
  const shorten = (midiToHz(60) / base) ** spec.damping;
  const rng = createRng(`modal:${midi}`);

  const addPartial = (frequency: number, level: number, decay: number): void => {
    if (frequency > (sampleRate * 0.46) / MAX_REPITCH) return;
    const w = (2 * Math.PI * frequency) / sampleRate;
    const r = Math.exp(-1 / (decay * sampleRate));
    const c = 2 * r * Math.cos(w);
    const rr = r * r;
    const phase = rng() * 0.6;
    let y1 = Math.sin(phase - w) / r;
    let y2 = Math.sin(phase - 2 * w) / rr;
    for (let i = 0; i < data.length; i++) {
      const y = c * y1 - rr * y2;
      y2 = y1;
      y1 = y;
      (data[i] as number) += y * level;
    }
  };

  spec.partials.forEach(([ratio, level, decay], i) => {
    const d = decay * shorten;
    addPartial(base * ratio, level, d);
    // A second, barely detuned mode gives the slow beating of real strings and bars.
    if (i < 6) addPartial(base * ratio * 1.0011 + 0.12, level * 0.45, d * 0.8);
  });

  const noise = noiseSource(`strike:${midi}`);
  const tone = biquad('lowpass', spec.strikeTone, 0.7, sampleRate);
  const strikeLength = Math.min(data.length, Math.floor(0.05 * sampleRate));
  for (let i = 0; i < strikeLength; i++) {
    (data[i] as number) += tone(noise()) * spec.strike * 4 * Math.exp(-i / (0.009 * sampleRate));
  }
  return fadeEdges(normalizePeak([data], 0.8), sampleRate, 0.001, 0.06);
}

/** Karplus-Strong: a burst of noise circulates in a delay line that is exactly one period long. */
function renderString(spec: StringSpec, midi: number, sampleRate: number): Channels {
  const data = seconds(spec.seconds, sampleRate);
  const frequency = midiToHz(midi);
  const period = sampleRate / frequency;
  const damping = spec.damping * 0.5;
  const delay = period - damping;
  const whole = Math.floor(delay);
  const fraction = delay - whole;
  const size = whole + 3;
  const line = new Float32Array(size);

  const noise = noiseSource(`string:${midi}`);
  const shade = biquad('lowpass', 500 + 9000 * spec.brightness ** 1.6, 0.6, sampleRate);
  const burst = new Float32Array(Math.ceil(period));
  for (let i = 0; i < burst.length; i++) burst[i] = shade(noise());
  const mean = burst.reduce((a, b) => a + b, 0) / burst.length;
  const pluck = Math.max(1, Math.round(period * spec.position));

  const ring = spec.ring * (midiToHz(spec.roots[0] ?? midi) / frequency) ** 0.45;
  const loss = 10 ** (-3 / (frequency * ring));
  let previous = 0;
  let write = 0;
  for (let i = 0; i < data.length; i++) {
    const at = (n: number): number => line[(write - n + size * 2) % size] as number;
    const delayed = at(whole) * (1 - fraction) + at(whole + 1) * fraction;
    const filtered = (delayed * (1 - damping) + previous * damping) * loss;
    previous = delayed;
    let input = 0;
    if (i < burst.length) input = (burst[i] as number) - mean;
    // The pluck position cancels harmonics that have a node there.
    if (i >= pluck && i - pluck < burst.length) input -= ((burst[i - pluck] as number) - mean) * 0.8;
    const y = filtered + input;
    line[write] = y;
    write = (write + 1) % size;
    data[i] = y;
  }
  const block = biquad('highpass', 28, 0.7, sampleRate);
  for (let i = 0; i < data.length; i++) data[i] = block(data[i] as number);
  return fadeEdges(normalizePeak([data], 0.8), sampleRate, 0.0006, 0.08);
}

function renderFm(spec: FmSpec, midi: number, sampleRate: number): Channels {
  const data = seconds(spec.seconds, sampleRate);
  const frequency = midiToHz(midi);
  const turn = (2 * Math.PI * frequency) / sampleRate;
  const decay = spec.decay * (midiToHz(60) / frequency) ** 0.35;
  for (const [ratio, depth, depthDecay, rest, level] of spec.pairs) {
    if (frequency * (1 + ratio) > (sampleRate * 0.46) / MAX_REPITCH) continue;
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const bend = depth * (rest + (1 - rest) * Math.exp(-t / depthDecay));
      (data[i] as number) +=
        level * Math.exp(-t / decay) * Math.sin(turn * i + bend * Math.sin(turn * ratio * i));
    }
  }
  return fadeEdges(normalizePeak([data], 0.8), sampleRate, 0.001, 0.08);
}

export function renderInstrument(spec: SampleSpec, midi: number, sampleRate: number): Channels {
  switch (spec.kind) {
    case 'ensemble':
      return renderEnsemble(spec, midi, sampleRate);
    case 'modal':
      return renderModal(spec, midi, sampleRate);
    case 'string':
      return renderString(spec, midi, sampleRate);
    case 'fm':
      return renderFm(spec, midi, sampleRate);
  }
}
