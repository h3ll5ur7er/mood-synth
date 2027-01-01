import { matchSection } from '../core/arrangement';
import { compose, type Song } from '../core/compose';
import { clamp } from '../core/math';
import { STEPS_PER_BAR } from '../core/notation';
import { createPerformance, performStep, type Performance, type StepEvents } from '../core/perform';
import type { Session } from '../core/session';
import { Engine } from './engine';
import { resolveTempo } from './settings';
import { SoundBank } from './sound-bank';
import ClockWorker from './clock.worker?worker';

const TICK_MS = 25;
/** How far ahead notes are planned. Hidden pages get less attention from the browser. */
const LOOKAHEAD_VISIBLE = 0.16;
const LOOKAHEAD_HIDDEN = 2.5;
const START_DELAY = 0.07;

/** A step as it was sent to the speakers, with the moment it becomes audible. */
export interface PlayedStep extends StepEvents {
  time: number;
  songBar: number;
  song: Song;
  stepSeconds: number;
}

export interface PlayerEvents {
  /** Called at the end of a track. Return the session to continue with. */
  onSongEnd: () => Session;
}

/**
 * The transport. It composes, plans steps slightly ahead of time and keeps a queue of what is
 * about to be heard, so pictures can be drawn exactly in time.
 */
export class Player {
  readonly bank = new SoundBank();
  #ctx: AudioContext | null = null;
  #engine: Engine | null = null;
  #clock: Worker | null = null;
  #fallbackTimer: ReturnType<typeof setInterval> | undefined;

  #session: Session;
  #song: Song;
  #performance: Performance;
  #events: PlayerEvents;

  #playing = false;
  #bar = 0;
  #step = 0;
  #nextTime = 0;
  /** Follows the song that plays, not the session, which can be ahead while sounds are loading. */
  #stepSeconds: number;
  #jump: number | null = null;
  #latched: { euphoria: number } = { euphoria: 0.5 };
  #generation = 0;
  #queue: PlayedStep[] = [];

  constructor(session: Session, events: PlayerEvents) {
    this.#session = session;
    this.#events = events;
    this.#song = compose(session.seed, session.genre, session.overrides);
    this.#performance = createPerformance(this.#song, session);
    this.#stepSeconds = 15 / resolveTempo(session);
    document.addEventListener('visibilitychange', () => {
      if (this.#playing) void this.#ctx?.resume();
      this.#tick();
    });
  }

  get playing(): boolean {
    return this.#playing;
  }

  get song(): Song {
    return this.#song;
  }

  get analyser(): AnalyserNode | null {
    return this.#engine?.mixer.analyser ?? null;
  }

  get engine(): Engine | null {
    return this.#engine;
  }

  /** The bar that is being planned, or where playback will start. */
  get bar(): number {
    return this.#bar;
  }

  /** Section jump that waits for the end of the bar. */
  get pendingJump(): number | null {
    return this.#jump;
  }

  /** The moment that is audible right now, in context time. */
  get now(): number {
    if (!this.#ctx) return 0;
    return this.#ctx.currentTime - (this.#ctx.outputLatency || this.#ctx.baseLatency || 0);
  }

  /** Render sounds before anybody presses play. */
  warmUp(): Promise<void> {
    return Engine.prepare(this.bank, this.#song, this.#session);
  }

  async play(): Promise<void> {
    if (this.#playing) return;
    if (!this.#ctx) {
      this.#ctx = new AudioContext({ latencyHint: 'playback' });
      this.#engine = new Engine(this.#ctx, this.bank);
      this.#startClock();
    }
    const ctx = this.#ctx;
    const engine = this.#engine as Engine;
    // Inside the tap that called us, or iOS keeps the context muted.
    const resumed = ctx.resume();
    await Promise.all([resumed, this.warmUp(), engine.configure(this.#session, this.#song)]);
    if (this.#playing) return;
    const { gain } = engine.mixer.output;
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(0, ctx.currentTime);
    gain.linearRampToValueAtTime(1, ctx.currentTime + 0.03);
    this.#step = 0;
    this.#queue = [];
    if (this.#bar >= this.#song.bars) this.#bar = 0;
    this.#nextTime = ctx.currentTime + START_DELAY;
    this.#playing = true;
    this.#setClock(TICK_MS);
    this.#tick();
    this.#prefetch();
  }

  /**
   * Other seeds of this genre may pick other instruments. Having them ready means that the next
   * track starts complete, even with the screen off.
   */
  #prefetch(): void {
    void this.bank.preparePatches(Object.values(this.#song.genre.patches).flat());
  }

  /** Wake up after the system silenced us, for example for a phone call. */
  resume(): void {
    if (this.#playing) void this.#ctx?.resume();
  }

  /** Fade out and hold the position. */
  stop(fadeSeconds = 0.06): void {
    if (!this.#playing || !this.#ctx || !this.#engine) return;
    this.#playing = false;
    this.#jump = null;
    this.#setClock(0);
    const heard = this.#queue.at(0);
    if (heard) this.#bar = heard.songBar;
    this.#queue = [];
    const ctx = this.#ctx;
    const engine = this.#engine;
    engine.mixer.output.gain.setTargetAtTime(0, ctx.currentTime, fadeSeconds / 3);
    setTimeout(
      () => {
        if (this.#playing) return;
        engine.silence();
        engine.stopAtmospheres();
        setTimeout(() => !this.#playing && void ctx.suspend(), 120);
      },
      fadeSeconds * 1000 + 60,
    );
  }

  /** Lower the output without touching the volume setting. Used by the sleep timer. */
  fade(level: number, seconds: number): void {
    const ctx = this.#ctx;
    if (ctx) this.#engine?.mixer.output.gain.setTargetAtTime(level, ctx.currentTime, seconds / 3);
  }

  /**
   * Take over a changed session. Knobs act at once. A different genre or edited pattern is composed
   * and swapped in as soon as its sounds are ready, at the same place in the song.
   */
  update(session: Session): void {
    const before = this.#session;
    this.#session = session;
    const recompose =
      before.seed !== session.seed ||
      before.genre !== session.genre ||
      before.overrides !== session.overrides;
    if (!recompose) {
      this.#apply();
      if (before.macros.retro <= 0.2 !== session.macros.retro <= 0.2) void this.warmUp();
      if (before.macros.retro <= 0.4 !== session.macros.retro <= 0.4) void this.warmUp();
      return;
    }
    void this.#swap(compose(session.seed, session.genre, session.overrides), false);
  }

  /** Start a new track from its first bar, or from a section. */
  restart(session: Session, bar = 0): void {
    this.#session = session;
    void this.#swap(compose(session.seed, session.genre, session.overrides), true, bar);
  }

  async #swap(song: Song, fromTop: boolean, bar = 0): Promise<void> {
    const generation = ++this.#generation;
    const session = this.#session;
    if (!this.#playing) {
      if (fromTop) this.#bar = bar;
      else this.#keepPlace(song);
      this.#adopt(song);
      void this.warmUp();
      return;
    }
    await Engine.prepare(this.bank, song, session);
    if (generation !== this.#generation || !this.#ctx || !this.#engine) return;
    if (fromTop) {
      this.#engine.silence();
      this.#bar = clamp(bar, 0, song.bars - 1);
      this.#step = 0;
      this.#jump = null;
      this.#queue = [];
      this.#nextTime = this.#ctx.currentTime + START_DELAY;
    } else {
      this.#keepPlace(song);
    }
    this.#adopt(song);
    this.#tick();
    this.#prefetch();
  }

  /** Songs can have different shapes. Stay in the same kind of section. */
  #keepPlace(song: Song): void {
    const shape = (s: Song): string => s.sections.map((x) => `${x.kind}${x.bars}`).join();
    if (shape(song) === shape(this.#song)) return;
    const { sections } = this.#song;
    const current = sections.findLast((section) => section.start <= this.#bar) ?? sections[0];
    if (!current) return;
    const target = matchSection(song.sections, current.kind);
    this.#bar = target.start + Math.min(this.#bar - current.start, target.bars - 1);
    this.#jump = null;
  }

  #adopt(song: Song): void {
    this.#song = song;
    this.#apply();
  }

  #apply(): void {
    this.#performance = createPerformance(this.#song, this.#session);
    this.#stepSeconds = 15 / resolveTempo(this.#session);
    void this.#engine?.configure(this.#session, this.#song);
  }

  /** Continue at a bar. While playing, the current bar finishes first. */
  jumpTo(bar: number): void {
    const target = clamp(bar, 0, this.#song.bars - 1);
    if (this.#playing) this.#jump = target;
    else this.#bar = target;
  }

  /** Steps that became audible since the last call. */
  takeDue(): PlayedStep[] {
    const { now } = this;
    const due: PlayedStep[] = [];
    while (this.#queue[0] && this.#queue[0].time <= now) due.push(this.#queue.shift() as PlayedStep);
    return due;
  }

  #startClock(): void {
    try {
      this.#clock = new ClockWorker();
      this.#clock.onmessage = () => this.#tick();
    } catch {
      this.#clock = null;
    }
  }

  #setClock(interval: number): void {
    if (this.#clock) {
      this.#clock.postMessage(interval);
      return;
    }
    clearInterval(this.#fallbackTimer);
    if (interval) this.#fallbackTimer = setInterval(() => this.#tick(), interval);
  }

  #tick(): void {
    if (!this.#playing || !this.#ctx || !this.#engine) return;
    const { currentTime } = this.#ctx;
    // The device slept or the browser paused us: carry on from here instead of catching up.
    if (this.#nextTime < currentTime - 0.05) this.#nextTime = currentTime + START_DELAY;
    const horizon = currentTime + (document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE);
    while (this.#playing && this.#nextTime < horizon) this.#planStep(this.#engine);
    // Nobody reads the queue while the page is hidden.
    if (document.hidden && this.#queue.length > 64) this.#queue.splice(0, this.#queue.length - 64);
  }

  #planStep(engine: Engine): void {
    if (this.#step === 0) this.#beginBar();
    const { macros } = this.#performance;
    // Chords may only change at the bar line, however wildly the puck is dragged.
    const performance = { ...this.#performance, macros: { ...macros, euphoria: this.#latched.euphoria } };
    const events = performStep(performance, this.#bar, this.#step);
    const stepSeconds = this.#stepSeconds;
    engine.play(events, this.#nextTime, stepSeconds);
    this.#queue.push({ ...events, time: this.#nextTime, songBar: this.#bar, song: this.#song, stepSeconds });
    this.#nextTime += stepSeconds;
    this.#step = (this.#step + 1) % STEPS_PER_BAR;
    if (this.#step === 0) this.#endBar();
  }

  #beginBar(): void {
    if (this.#jump !== null) {
      this.#bar = this.#jump;
      this.#jump = null;
    }
    if (this.#bar >= this.#song.bars) {
      this.#bar = 0;
      if (this.#session.endless) {
        this.#session = this.#events.onSongEnd();
        // Edits that are still loading belong to the song that just ended.
        this.#generation++;
        const { seed, genre, overrides } = this.#session;
        const song = compose(seed, genre, overrides);
        // The next song usually shares the genre, so its sounds are mostly there already.
        void Engine.prepare(this.bank, song, this.#session);
        this.#adopt(song);
      }
    }
    this.#latched = { euphoria: this.#session.macros.euphoria };
  }

  #endBar(): void {
    const section = this.#song.sections.findLast((x) => x.start <= this.#bar);
    const sectionEnds = section && this.#bar === section.start + section.bars - 1;
    this.#bar = this.#session.hold && sectionEnds && this.#jump === null ? section.start : this.#bar + 1;
  }
}
