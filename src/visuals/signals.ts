import type { PlayedStep } from '../audio/player';
import { clamp01 } from '../core/math';

const BANDS = 64;

/** A note as the picture shows it: when it sounded, how high, how long. */
export interface NoteMark {
  time: number;
  duration: number;
  midi: number;
  velocity: number;
  channel: 'bass' | 'chords' | 'arp' | 'lead';
}

const NOTE_LIFETIME = 9;

/**
 * Everything the scenes react to. Fed by the steps the player reports and by the analyser, read
 * once per frame by the renderer. Deliberately plain numbers and no reactive state.
 */
export class Signals {
  readonly bands = new Uint8Array(BANDS);
  kick = 0;
  snare = 0;
  level = 0;
  beat = 0;
  /** Progress through a build section. */
  build = 0;
  /** Seconds that run faster with energy. */
  time = Math.random() * 300;
  energy = 0.5;
  notes: NoteMark[] = [];

  #spectrum = new Float32Array(BANDS);
  #bins = new Uint8Array(0);
  #step: PlayedStep | null = null;
  #calm: boolean;

  constructor(calm = false) {
    this.#calm = calm;
  }

  set calm(value: boolean) {
    this.#calm = value;
  }

  /** A step just became audible. */
  hear(step: PlayedStep): void {
    this.#step = step;
    const position = step.songBar * 4 + step.step / 4;
    // Keep counting up through jumps, because scenes scroll with the beat.
    if (Math.abs(position - this.beat) > 1.5) this.#beatOffset += this.beat - position;
    if (step.kick) this.kick = 1;
    if (step.drums.some((hit) => hit.voice === 'snare' || hit.voice === 'clap')) this.snare = 1;
    this.build =
      step.position.section.kind === 'build'
        ? (step.position.bar + step.step / 16) / step.position.section.bars
        : 0;
    for (const note of step.notes) {
      if (note.channel === 'pad' || (note.channel === 'chords' && note.velocity < 0.2)) continue;
      this.notes.push({
        time: step.time + note.at * step.stepSeconds,
        duration: note.length * step.stepSeconds,
        midi: note.midi,
        velocity: note.velocity,
        channel: note.channel,
      });
    }
    if (this.notes.length > 400) this.notes.splice(0, this.notes.length - 400);
  }

  #beatOffset = 0;

  /** Advance to the current frame. `now` is the audible moment in audio time. */
  update(delta: number, now: number, analyser: AnalyserNode | null, playing: boolean): void {
    const speed = this.#calm ? 0.35 : playing ? 0.55 + this.energy * 1.1 : 0.4;
    this.time += delta * speed;
    const pulse = this.#calm ? 0 : 1;
    this.kick *= Math.exp(-delta * 6.5) * pulse;
    this.snare *= Math.exp(-delta * 8) * pulse;

    const step = this.#step;
    if (playing && step) {
      const into = Math.min((now - step.time) / step.stepSeconds, 1.5);
      const position = step.songBar * 4 + (step.step + Math.max(into, 0)) / 4 + this.#beatOffset;
      // Never run backwards, not even when a clock correction would ask for it.
      this.beat = Math.max(this.beat, position);
    } else {
      this.beat += delta * 0.3;
    }
    this.#listen(delta, analyser, playing);
    if (this.notes.length) this.notes = this.notes.filter((note) => now - note.time < NOTE_LIFETIME);
  }

  #listen(delta: number, analyser: AnalyserNode | null, playing: boolean): void {
    let loudness = 0;
    if (analyser && playing) {
      if (this.#bins.length !== analyser.frequencyBinCount)
        this.#bins = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(this.#bins as Uint8Array<ArrayBuffer>);
    }
    const nyquist = (analyser?.context.sampleRate ?? 48_000) / 2;
    const attack = 1 - Math.exp(-delta * 26);
    const release = 1 - Math.exp(-delta * (this.#calm ? 2 : 6));
    for (let i = 0; i < BANDS; i++) {
      let target: number;
      if (analyser && playing) {
        // Logarithmic bands from 40 Hz to 14 kHz, tilted so that highs are visible too.
        const from = ((40 * 350 ** (i / BANDS)) / nyquist) * this.#bins.length;
        const to = ((40 * 350 ** ((i + 1) / BANDS)) / nyquist) * this.#bins.length;
        let peak = 0;
        for (let bin = Math.floor(from); bin <= Math.floor(to); bin++)
          peak = Math.max(peak, this.#bins[bin] ?? 0);
        target = clamp01(((peak / 255) * (0.82 + (i / BANDS) * 0.5) - 0.22) * 1.3);
      } else {
        target = 0.16 + 0.12 * Math.sin(i * 0.35 + this.time * 0.5) * Math.sin(i * 0.11 - this.time * 0.23);
      }
      const current = this.#spectrum[i] as number;
      const next = current + (target - current) * (target > current ? attack : release);
      this.#spectrum[i] = next;
      this.bands[i] = next * 255;
      loudness += next;
    }
    this.level += (loudness / BANDS - this.level) * (1 - Math.exp(-delta * 5));
  }
}
