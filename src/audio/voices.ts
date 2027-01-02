import { PATCHES, type Patch, type PatchId } from '../catalog/patches';
import { PATCH_TRIM } from '../catalog/loudness';
import { clamp, dbToGain, midiToHz } from '../core/math';
import type { ChannelShape } from '../core/session';
import {
  createWaveTable,
  gainNode,
  noiseBuffer,
  shaperCurve,
  shaperNode,
  voiceFilter,
  type WaveTable,
} from './nodes';
import type { SoundBank } from './sound-bank';

export interface NoteRequest {
  patch: PatchId;
  midi: number;
  start: number;
  duration: number;
  velocity: number;
  shape: ChannelShape;
  /** Octaves the global brightness shifts every filter. */
  brightness: number;
  stepSeconds: number;
  /** Note to slide from, for patches that glide. */
  from?: number | undefined;
  cycle?: readonly number[] | undefined;
  out: AudioNode;
}

/** A sounding or planned note that can be stopped early. */
export interface Voice {
  cut: (time: number) => void;
}

/** Source nodes differ in how they are tuned. This hides it. */
interface PitchedSource {
  node: AudioScheduledSourceNode;
  /** Sets the pitch as a ratio to the played note. */
  ratio: (ratio: number, time: number) => void;
  slide: (ratio: number, time: number) => void;
  detune: AudioParam | undefined;
}

const CHIP_CYCLE_SECONDS = 1 / 48;
const SLOW_LFO = 1.2;
/** Notes end after this many time constants of their release, at about -43 dB. */
const RELEASE_LENGTH = 5;

/*
 * A busy bar has sixty notes ringing at once, and every node of every note costs time on the audio
 * thread, which phones run on slow cores. So voices are built from as few nodes as possible.
 */
export class VoiceFactory {
  #ctx: BaseAudioContext;
  #epoch: number;
  #bank: SoundBank;
  #setWave: WaveTable;
  #noise: AudioBuffer;
  #drive = shaperCurve((x) => Math.tanh(x * 4) * 0.94);
  #live = new Set<Voice>();

  /** `epoch` is the moment of the performance at which this context starts counting. */
  constructor(ctx: BaseAudioContext, bank: SoundBank, epoch = 0) {
    this.#ctx = ctx;
    this.#epoch = epoch;
    this.#bank = bank;
    this.#setWave = createWaveTable(ctx);
    this.#noise = noiseBuffer(ctx);
  }

  get noise(): AudioBuffer {
    return this.#noise;
  }

  /** Stop everything that sounds or is planned. Effects keep ringing. */
  cutAll(time: number): void {
    for (const voice of this.#live) voice.cut(time);
    this.#live.clear();
  }

  /** Start a set of sources together and forget them when they are done. */
  launch(sources: readonly AudioScheduledSourceNode[], amp: GainNode, start: number, end: number): void {
    const voice: Voice = {
      cut: (time) => {
        amp.gain.cancelScheduledValues(time);
        amp.gain.setTargetAtTime(0, time, 0.012);
        for (const source of sources) source.stop(Math.max(time, 0) + 0.08);
      },
    };
    this.#live.add(voice);
    const last = sources[0];
    if (last) {
      last.onended = () => {
        this.#live.delete(voice);
        amp.disconnect();
      };
    }
    for (const source of sources) {
      source.start(start);
      source.stop(end);
    }
  }

  play(request: NoteRequest): void {
    const ctx = this.#ctx;
    const patch: Patch = PATCHES[request.patch];
    const { start, shape } = request;
    const frequency = midiToHz(request.midi);

    const attack = clamp(
      patch.amp.attack * 2 ** (shape.attack * 4) + Math.max(0, shape.attack) * 0.2,
      0.001,
      3,
    );
    const release = clamp(patch.amp.release * 2 ** (shape.release * 2.6), 0.008, 4) * 0.7;
    const duration = Math.max(request.duration, attack + 0.01);
    const end = start + duration + release * RELEASE_LENGTH;
    // A single layer needs no gain of its own, its level goes into the amplifier.
    const single = patch.layers.length === 1 ? patch.layers[0] : undefined;
    const level =
      request.velocity ** 1.25 *
      dbToGain(PATCH_TRIM[request.patch] ?? 0) *
      (single && !patch.drive ? single.level : 1);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(level, start + attack);
    amp.gain.setTargetAtTime(level * patch.amp.sustain, start + attack, patch.amp.decay);
    amp.gain.setTargetAtTime(0, start + duration, release);

    const filter = voiceFilter(ctx, 'lowpass', 1000, clamp(patch.filter.q + shape.resonance * 14, 0, 24));
    const limit = (hz: number): number => clamp(hz, 50, ctx.sampleRate * 0.45);
    const cutoff =
      patch.filter.cutoff *
      2 ** (request.brightness + shape.tone * 3) *
      (frequency / 261.6) ** patch.filter.track *
      (0.72 + 0.28 * request.velocity);
    filter.frequency.setValueAtTime(limit(cutoff * 2 ** patch.filter.env), start);
    if (patch.filter.env) filter.frequency.setTargetAtTime(limit(cutoff), start, patch.filter.decay);

    let input: AudioNode = filter;
    if (patch.drive) {
      input = gainNode(ctx, patch.drive * 0.5);
      input.connect(shaperNode(ctx, this.#drive)).connect(filter);
    }
    const sources = patch.layers.flatMap((layer) =>
      this.#layer(layer, request, frequency, input, single !== undefined && !patch.drive),
    );
    if (sources.length === 0) return;

    const extras = [
      ...this.#modulate(patch, request, filter, sources, end, amp),
      ...this.#vibrato(patch, request, sources),
    ];
    amp.connect(request.out);
    this.#tune(sources, patch, request, frequency);
    this.launch([...sources.map((source) => source.node), ...extras], amp, start, end);
  }

  #layer(
    layer: Patch['layers'][number],
    request: NoteRequest,
    frequency: number,
    out: AudioNode,
    levelDone: boolean,
  ): PitchedSource[] {
    const ctx = this.#ctx;
    const { start, velocity } = request;
    const interval = 2 ** ((layer.semitones ?? 0) / 12);
    const connect = (source: AudioNode): void => {
      if (levelDone) source.connect(out);
      else source.connect(gainNode(ctx, layer.level)).connect(out);
    };

    if (layer.type === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = this.#noise;
      source.loop = true;
      const level = gainNode(ctx, layer.level);
      level.gain.setTargetAtTime(0, start, layer.decay);
      source
        .connect(voiceFilter(ctx, 'bandpass', layer.tone, 0.8))
        .connect(level)
        .connect(out);
      return [{ node: source, ratio: () => {}, slide: () => {}, detune: undefined }];
    }

    if (layer.type === 'sample') {
      const recording = this.#bank.instrument(layer.sample, request.midi + (layer.semitones ?? 0));
      if (!recording) return [];
      const source = ctx.createBufferSource();
      source.buffer = recording.buffer;
      source.loop = recording.buffer.numberOfChannels === 2;
      const base = (frequency * interval) / midiToHz(recording.root);
      source.playbackRate.value = base;
      connect(source);
      return [
        {
          node: source,
          ratio: (ratio, time) => source.playbackRate.setValueAtTime(base * ratio, time),
          slide: (ratio, time) => source.playbackRate.exponentialRampToValueAtTime(base * ratio, time),
          // Older Safari has no detune here. Vibrato is then simply absent.
          detune: source.detune as AudioParam | undefined,
        },
      ];
    }

    const oscillator = ctx.createOscillator();
    const pitch = frequency * interval;
    oscillator.frequency.value = pitch;
    const own: PitchedSource = {
      node: oscillator,
      ratio: (ratio, time) => oscillator.frequency.setValueAtTime(pitch * ratio, time),
      slide: (ratio, time) => oscillator.frequency.exponentialRampToValueAtTime(pitch * ratio, time),
      detune: oscillator.detune,
    };

    if (layer.type === 'fm') {
      const modulator = ctx.createOscillator();
      const depth = ctx.createGain();
      const swing =
        pitch * layer.ratio * layer.index * (0.5 + 0.5 * velocity) * 2 ** (request.brightness * 0.4);
      depth.gain.setValueAtTime(swing, start);
      depth.gain.setTargetAtTime(swing * layer.sustain, start, layer.decay);
      modulator.connect(depth).connect(oscillator.frequency);
      connect(oscillator);
      const ratioed = pitch * layer.ratio;
      modulator.frequency.value = ratioed;
      return [
        own,
        {
          node: modulator,
          ratio: (ratio, time) => modulator.frequency.setValueAtTime(ratioed * ratio, time),
          slide: (ratio, time) => modulator.frequency.exponentialRampToValueAtTime(ratioed * ratio, time),
          detune: undefined,
        },
      ];
    }

    this.#setWave(oscillator, layer.wave);
    // Slides and vibrato are slow. Only FM needs the pitch to move with every sample.
    oscillator.frequency.automationRate = 'k-rate';
    oscillator.detune.automationRate = 'k-rate';
    if (layer.cents) oscillator.detune.value = layer.cents;
    connect(oscillator);
    return [own];
  }

  #tune(sources: readonly PitchedSource[], patch: Patch, request: NoteRequest, frequency: number): void {
    const { start, cycle, from } = request;
    for (const source of sources) {
      if (patch.chipChord && cycle?.length) {
        const count = Math.ceil(request.duration / CHIP_CYCLE_SECONDS);
        for (let i = 0; i < count; i++) {
          const midi = cycle[i % cycle.length] as number;
          source.ratio(midiToHz(midi) / frequency, start + i * CHIP_CYCLE_SECONDS);
        }
      } else if (patch.glide && from !== undefined && from !== request.midi) {
        source.ratio(midiToHz(from) / frequency, start);
        source.slide(1, start + patch.glide);
      }
    }
  }

  /** Connects filter and amplifier, with the patch's LFO in between. */
  #modulate(
    patch: Patch,
    request: NoteRequest,
    filter: BiquadFilterNode,
    sources: readonly PitchedSource[],
    end: number,
    amp: GainNode,
  ): AudioScheduledSourceNode[] {
    const ctx = this.#ctx;
    const { lfo } = patch;
    if (!lfo) {
      filter.connect(amp);
      return [];
    }
    const rate = lfo.synced ? 1 / (lfo.rate * request.stepSeconds) : lfo.rate;
    const { start } = request;

    // Slow movement belongs to the song and not to the note, so it is read off the clock.
    if (rate < SLOW_LFO && lfo.target === 'filter') {
      filter.connect(amp);
      const cents = (time: number): number =>
        lfo.depth * 1200 * Math.sin(2 * Math.PI * rate * (time + this.#epoch));
      filter.detune.setValueAtTime(cents(start), start);
      for (let time = start + 0.5; time < end; time += 0.5)
        filter.detune.linearRampToValueAtTime(cents(time), time);
      return [];
    }

    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = rate;
    if (lfo.target === 'amp') {
      const tremolo = gainNode(ctx, 1 - lfo.depth / 2);
      oscillator.connect(gainNode(ctx, lfo.depth / 2)).connect(tremolo.gain);
      filter.connect(tremolo).connect(amp);
    } else if (lfo.target === 'filter') {
      oscillator.connect(gainNode(ctx, lfo.depth * 1200)).connect(filter.detune);
      filter.connect(amp);
    } else {
      const depth = gainNode(ctx, lfo.depth);
      oscillator.connect(depth);
      for (const { detune } of sources) if (detune) depth.connect(detune);
      filter.connect(amp);
    }
    return [oscillator];
  }

  #vibrato(
    patch: Patch,
    request: NoteRequest,
    sources: readonly PitchedSource[],
  ): AudioScheduledSourceNode[] {
    if (!patch.vibrato || request.duration < 0.28) return [];
    const ctx = this.#ctx;
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, request.start + 0.16);
    depth.gain.linearRampToValueAtTime(patch.vibrato, request.start + 0.45);
    oscillator.connect(depth);
    for (const { detune } of sources) if (detune) depth.connect(detune);
    return [oscillator];
  }
}
