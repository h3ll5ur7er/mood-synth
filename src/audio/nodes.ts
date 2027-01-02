import type { Wave } from '../catalog/patches';

/** Small helpers around the Web Audio API. */

export function gainNode(ctx: BaseAudioContext, value: number): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

export function filterNode(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.7,
): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}

export function shaperCurve(shape: (x: number) => number, points = 2049): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: points }, (_, i) => shape((i / (points - 1)) * 2 - 1));
}

export function shaperNode(
  ctx: BaseAudioContext,
  curve: Float32Array<ArrayBuffer>,
  oversample: OverSampleType = 'none',
): WaveShaperNode {
  const node = ctx.createWaveShaper();
  node.curve = curve;
  node.oversample = oversample;
  return node;
}

/**
 * Filter that is cheap enough to have one per note. Its parameters move once per block of 128
 * samples. The default recomputes the coefficients for every sample, which costs twice as much as
 * all the rest of a voice and sounds the same.
 */
export function voiceFilter(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.7,
): BiquadFilterNode {
  const node = filterNode(ctx, type, frequency, q);
  for (const param of [node.frequency, node.detune, node.Q]) param.automationRate = 'k-rate';
  return node;
}

/** Glide to a value, or jump there when nothing has been played yet. */
export function glideTo(param: AudioParam, value: number, time: number, tau = 0.03): void {
  if (time <= 0) param.value = value;
  else param.setTargetAtTime(value, time, tau);
}

/** An oscillator that runs for as long as the graph lives. */
export function lowOscillator(
  ctx: BaseAudioContext,
  frequency: number,
  type: OscillatorType = 'sine',
): OscillatorNode {
  const node = ctx.createOscillator();
  node.type = type;
  node.frequency.value = frequency;
  node.start();
  return node;
}

/** Band-limited pulse waves with a given duty cycle. */
function pulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  const harmonics = 48;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  for (let n = 1; n < harmonics; n++) {
    const phase = 2 * Math.PI * n * duty;
    real[n] = (1.6 * Math.sin(phase)) / (n * Math.PI);
    imag[n] = (1.6 * (1 - Math.cos(phase))) / (n * Math.PI);
  }
  return ctx.createPeriodicWave(real, imag);
}

export type WaveTable = (oscillator: OscillatorNode, wave: Wave) => void;

export function createWaveTable(ctx: BaseAudioContext): WaveTable {
  const waves = { pulse25: pulseWave(ctx, 0.25), pulse12: pulseWave(ctx, 0.125) };
  return (oscillator, wave) => {
    if (wave === 'pulse25' || wave === 'pulse12') oscillator.setPeriodicWave(waves[wave]);
    else oscillator.type = wave;
  };
}

export function noiseBuffer(ctx: BaseAudioContext, duration = 2): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 0x2545f491;
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    data[i] = state / 2147483648;
  }
  return buffer;
}
