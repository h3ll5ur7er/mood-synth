import { describe, expect, it } from 'vitest';
import { ATMOSPHERE_IDS } from '../../src/catalog/atmospheres';
import { KIT_IDS } from '../../src/catalog/kits';
import { SAMPLES, type SampleId } from '../../src/catalog/samples';
import { runJob } from '../../src/audio/dsp/jobs';
import { peakOf, rmsOf, type Channels } from '../../src/audio/dsp/primitives';
import { DRUM_VOICES } from '../../src/core/channels';
import { midiToHz } from '../../src/core/math';

const RATE = 24_000; // Half the real rate keeps the suite quick.

const isClean = (channels: Channels): boolean => channels.every((data) => data.every(Number.isFinite));

/** Level of one frequency, after Goertzel. */
function levelAt(data: Float32Array, frequency: number): number {
  const c = 2 * Math.cos((2 * Math.PI * frequency) / RATE);
  let a = 0;
  let b = 0;
  for (const x of data) [a, b] = [x + c * a - b, a];
  return Math.sqrt(a * a + b * b - c * a * b) / data.length;
}

describe('instruments', () => {
  it.each(Object.keys(SAMPLES) as SampleId[])('%s is clean, loud and in tune', (id) => {
    const spec = SAMPLES[id];
    const root = spec.roots[Math.floor(spec.roots.length / 2)] as number;
    const channels = runJob({ type: 'instrument', id, root, sampleRate: RATE });
    expect(isClean(channels)).toBe(true);
    expect(rmsOf(channels)).toBeGreaterThan(0.01);
    const data = (channels[0] as Float32Array).subarray(0, RATE);
    const pitch = midiToHz(root);
    const inTune = levelAt(data, pitch);
    expect(inTune).toBeGreaterThan(levelAt(data, pitch * 1.06) * 3);
    expect(inTune).toBeGreaterThan(levelAt(data, pitch * 0.94) * 3);
  });

  it('ensembles loop without a click', () => {
    for (const id of ['supersaw', 'choir', 'strings'] as const) {
      const [data] = runJob({ type: 'instrument', id, root: 57, sampleRate: RATE });
      if (!data) throw new Error('no audio');
      let largestStep = 0;
      for (let i = 1; i < data.length; i++) {
        largestStep = Math.max(largestStep, Math.abs((data[i] as number) - (data[i - 1] as number)));
      }
      expect(Math.abs((data[0] as number) - (data.at(-1) as number))).toBeLessThanOrEqual(largestStep * 1.01);
    }
  });
});

describe('drums', () => {
  it.each(KIT_IDS)('%s renders every voice without clipping or silence', (kit) => {
    for (const voice of DRUM_VOICES) {
      const channels = runJob({ type: 'drum', kit, voice, sampleRate: RATE });
      expect(isClean(channels), voice).toBe(true);
      expect(peakOf(channels), voice).toBeCloseTo(0.95, 1);
      const data = channels[0] as Float32Array;
      expect(Math.abs(data.at(-1) as number), `${voice} ends`).toBeLessThan(0.01);
    }
  });
});

describe('atmospheres and rooms', () => {
  it.each(ATMOSPHERE_IDS)('%s is a clean stereo loop', (id) => {
    const channels = runJob({ type: 'atmosphere', id, sampleRate: RATE });
    expect(channels).toHaveLength(2);
    expect(isClean(channels)).toBe(true);
    expect(rmsOf(channels)).toBeCloseTo(0.1, 2);
  });

  it('bigger rooms ring longer', () => {
    const [small] = runJob({ type: 'impulse', size: 0.1, sampleRate: RATE });
    const [large] = runJob({ type: 'impulse', size: 1, sampleRate: RATE });
    expect(large?.length).toBeGreaterThan((small?.length ?? 0) * 5);
  });
});
