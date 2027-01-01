import type { AtmosphereId } from '../catalog/atmospheres';
import type { KitId } from '../catalog/kits';
import { PATCHES, type Patch, type PatchId } from '../catalog/patches';
import { SAMPLES, type SampleId } from '../catalog/samples';
import { DRUM_VOICES, type DrumVoice } from '../core/channels';
import type { JobRequest, JobResponse } from './dsp/dsp.worker';
import { jobKey, runJob, type Job } from './dsp/jobs';
import type { Channels } from './dsp/primitives';
import DspWorker from './dsp/dsp.worker?worker';

/** Instruments are rendered at one fixed rate. The browser resamples while it repitches anyway. */
const SAMPLE_RATE = 48_000;

interface Recording {
  root: number;
  buffer: AudioBuffer;
}

/**
 * Renders sounds on demand, off the main thread, and keeps them. Lookups during playback are
 * synchronous: whatever is missing stays silent, which is why callers prepare sounds first.
 */
export class SoundBank {
  #buffers = new Map<string, AudioBuffer>();
  #pending = new Map<string, Promise<AudioBuffer>>();
  #workers: Worker[] = [];
  #waiting = new Map<number, (channels: Channels) => void>();
  #nextId = 0;

  constructor(workerCount = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))) {
    try {
      for (let i = 0; i < workerCount; i++) {
        const worker = new DspWorker();
        worker.onmessage = ({ data }: MessageEvent<JobResponse>) => {
          this.#waiting.get(data.id)?.(data.channels);
          this.#waiting.delete(data.id);
        };
        this.#workers.push(worker);
      }
    } catch {
      this.#workers = []; // No workers here: render on the main thread instead.
    }
  }

  async #render(job: Job): Promise<Channels> {
    if (this.#workers.length === 0) {
      await new Promise((resolve) => setTimeout(resolve));
      return runJob(job);
    }
    const id = this.#nextId++;
    const worker = this.#workers[id % this.#workers.length] as Worker;
    return new Promise((resolve) => {
      this.#waiting.set(id, resolve);
      const request: JobRequest = { id, job };
      worker.postMessage(request);
    });
  }

  async load(job: Job): Promise<AudioBuffer> {
    const key = jobKey(job);
    const known = this.#buffers.get(key);
    if (known) return known;
    let pending = this.#pending.get(key);
    if (!pending) {
      pending = this.#render(job).then((channels) => {
        const buffer = new AudioBuffer({
          numberOfChannels: channels.length,
          length: channels[0]?.length ?? 1,
          sampleRate: job.sampleRate,
        });
        channels.forEach((data, i) => buffer.copyToChannel(data, i));
        this.#buffers.set(key, buffer);
        this.#pending.delete(key);
        return buffer;
      });
      this.#pending.set(key, pending);
    }
    return pending;
  }

  async preparePatches(ids: Iterable<PatchId>): Promise<void> {
    const samples = new Set<SampleId>();
    for (const id of ids) {
      for (const layer of (PATCHES[id] as Patch).layers)
        if (layer.type === 'sample') samples.add(layer.sample);
    }
    await Promise.all(
      [...samples].flatMap((id) =>
        SAMPLES[id].roots.map((root) => this.load({ type: 'instrument', id, root, sampleRate: SAMPLE_RATE })),
      ),
    );
  }

  async prepareKit(kit: KitId): Promise<void> {
    await Promise.all(
      DRUM_VOICES.map((voice) => this.load({ type: 'drum', kit, voice, sampleRate: SAMPLE_RATE })),
    );
  }

  drum(kit: KitId, voice: DrumVoice): AudioBuffer | undefined {
    return this.#buffers.get(jobKey({ type: 'drum', kit, voice, sampleRate: SAMPLE_RATE }));
  }

  /** The recording whose pitch is closest to a note. */
  instrument(id: SampleId, midi: number): Recording | undefined {
    const roots: readonly number[] = SAMPLES[id].roots;
    // Repitching upwards costs highs and time, so prefer the next recording a little early.
    const root = roots.reduce((a, b) => (Math.abs(midi - 2 - b) < Math.abs(midi - 2 - a) ? b : a));
    const buffer = this.#buffers.get(jobKey({ type: 'instrument', id, root, sampleRate: SAMPLE_RATE }));
    return buffer && { root, buffer };
  }

  atmosphere(id: AtmosphereId): Promise<AudioBuffer> {
    return this.load({ type: 'atmosphere', id, sampleRate: SAMPLE_RATE });
  }

  /** Convolvers insist on the sample rate of their context. */
  impulse(size: number, sampleRate: number): Promise<AudioBuffer> {
    return this.load({ type: 'impulse', size: Math.round(size * 12) / 12, sampleRate });
  }
}
