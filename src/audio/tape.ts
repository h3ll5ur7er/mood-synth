import { STEPS_PER_BAR } from '../core/notation';
import { gainNode } from './nodes';
import { barSeconds, LEAD_IN, type Passage } from './render';

/** A stretch of music that is already rendered, with its place in time. */
interface Reel {
  passage: Passage;
  buffer: AudioBuffer;
  start: number;
  /** When the next reel takes over. The reverb tail rings on beyond that. */
  end: number;
  playing: { source: AudioBufferSourceNode; gain: GainNode } | null;
  announced: boolean;
}

export interface TapePosition {
  passage: Passage;
  bar: number;
  step: number;
  /** When that step begins. */
  time: number;
}

/**
 * Plays music that was rendered in advance. It needs next to no computing power, so neither a slow
 * core nor a sleepy browser can interrupt it. Every reel knows when it is due, which lets the tape
 * run along silently and take over from live playback at any moment. Reels overlap by their reverb
 * tails, so the seams are inaudible.
 */
export class Tape {
  #ctx: BaseAudioContext;
  #out: AudioNode;
  #reels: Reel[] = [];
  /** Reels that are played out but still ring. */
  #tails: Reel[] = [];
  #rolling = false;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.#ctx = ctx;
    this.#out = out;
  }

  get start(): number | null {
    return this.#reels[0]?.start ?? null;
  }

  /** When the music on tape runs out, or null without any. */
  get end(): number | null {
    return this.#reels.at(-1)?.end ?? null;
  }

  add(passage: Passage, buffer: AudioBuffer, start: number): void {
    const end = start + (passage.to - passage.from) * barSeconds(passage.session);
    const reel: Reel = { passage, buffer, start, end, playing: null, announced: false };
    this.#reels.push(reel);
    if (this.#rolling) this.#play(reel, this.#ctx.currentTime, 0);
  }

  /** Become audible at a moment, fading in over whatever part is due then. */
  roll(at: number, fadeSeconds: number): void {
    this.#rolling = true;
    for (const reel of this.#reels) this.#play(reel, at, fadeSeconds);
  }

  #play(reel: Reel, at: number, fadeSeconds: number): void {
    const source = this.#ctx.createBufferSource();
    source.buffer = reel.buffer;
    const gain = gainNode(this.#ctx, 1);
    source.connect(gain).connect(this.#out);
    const begin = reel.start - LEAD_IN;
    if (begin >= at) {
      source.start(begin);
    } else {
      // Join in the middle. The recording carries the same notes as live playback, so a straight
      // crossfade between the two keeps the level.
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(1, at + Math.max(fadeSeconds, 0.005));
      source.start(at, at - begin);
    }
    reel.playing = { source, gain };
    source.onended = () => {
      gain.disconnect();
      this.#reels = this.#reels.filter((other) => other !== reel);
      this.#tails = this.#tails.filter((other) => other !== reel);
    };
  }

  /** Play what has begun to its end, and nothing after it. New reels wait for the next `roll`. */
  rest(): void {
    this.#rolling = false;
    this.#tails.push(...this.#reels.filter((reel) => reel.playing));
    this.#reels = this.#reels.filter((reel) => !reel.playing);
  }

  /** Throw away what is over without having been played. */
  prune(now: number): void {
    if (!this.#rolling) this.#reels = this.#reels.filter((reel) => reel.start + reel.buffer.duration > now);
  }

  /** Passages that became audible since the last call. */
  takeStarted(now: number): Passage[] {
    if (!this.#rolling) return [];
    const started = this.#reels.filter((reel) => !reel.announced && reel.start <= now);
    for (const reel of started) reel.announced = true;
    return started.map((reel) => reel.passage);
  }

  /** Stop reporting. What is on tape no longer belongs to the song that comes next. */
  forget(): void {
    for (const reel of this.#reels) reel.announced = true;
  }

  /** The first step that begins at or after a moment, on a beat if asked for. */
  locate(time: number, stepsApart = 1): TapePosition | null {
    const reel = this.#reels.findLast((r) => r.start <= time) ?? this.#reels[0];
    if (!reel || time >= reel.end) return null;
    const { passage, start } = reel;
    const stepSeconds = barSeconds(passage.session) / STEPS_PER_BAR;
    const passed = Math.max(0, Math.ceil((time - start) / stepSeconds / stepsApart - 1e-6) * stepsApart);
    // The very end of a reel belongs to the next one.
    if (passed >= (passage.to - passage.from) * STEPS_PER_BAR) return this.#startOf(reel.end);
    return {
      passage,
      bar: passage.from + Math.floor(passed / STEPS_PER_BAR),
      step: passed % STEPS_PER_BAR,
      time: start + passed * stepSeconds,
    };
  }

  #startOf(time: number): TapePosition | null {
    const next = this.#reels.find((reel) => Math.abs(reel.start - time) < 0.01);
    return next ? { passage: next.passage, bar: next.passage.from, step: 0, time: next.start } : null;
  }

  /** Let go of everything, fading out from a moment on. */
  release(at: number, fadeSeconds: number): void {
    for (const { playing, start } of [...this.#tails, ...this.#reels]) {
      if (!playing) continue;
      const { source, gain } = playing;
      if (start > at + fadeSeconds) {
        source.stop();
        gain.disconnect();
        continue;
      }
      gain.gain.cancelScheduledValues(at);
      gain.gain.setValueAtTime(1, at);
      gain.gain.linearRampToValueAtTime(0, at + fadeSeconds);
      source.stop(at + fadeSeconds + 0.05);
    }
    this.#reels = [];
    this.#tails = [];
    this.#rolling = false;
  }
}
