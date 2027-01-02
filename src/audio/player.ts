import type { Song } from '../core/compose';
import { compose } from '../core/compose';
import { clamp } from '../core/math';
import { STEPS_PER_BAR } from '../core/notation';
import { createPerformance, performStep, type Performance, type StepEvents } from '../core/perform';
import { endOfStretch, nextBar, samePlace, startsChord, type Playhead } from '../core/playhead';
import { createSeed } from '../core/rng';
import { followUp, type Session } from '../core/session';
import { Engine } from './engine';
import { barSeconds, renderPassage, type Passage } from './render';
import { SoundBank } from './sound-bank';
import { Tape } from './tape';
import ClockWorker from './clock.worker?worker';

/** How far ahead notes are planned, and how often. Hidden pages get little attention, so they plan more. */
const VISIBLE = { lookahead: 0.16, tick: 25 };
const HIDDEN = { lookahead: 1, tick: 200 };
const START_DELAY = 0.07;

/** Music to keep on tape: in the background, and as a standby while the page is visible. */
const BACKGROUND_BUFFER = 30;
const STANDBY_BUFFER = 12;
/** After a change, a new standby is recorded once the controls were left alone for this long. */
const IDLE_MS = 4000;
/** Length of the recordings. Short ones are ready sooner, long ones waste less time on reverb tails. */
const SHORT_STRETCH = 12;
const LONG_STRETCH = 20;
/** Time that a first recording may take. Doubles whenever that was not enough. */
const FIRST_LEAD = 3;
const LONGEST_LEAD = 30;
/** The first recording begins without the echoes of what came before. Give it time to fill the room. */
const WARM_UP = 1.5;
/** Do not switch to a tape that is about to end. */
const WORTHWHILE_SECONDS = 4;
/** With less than this left on tape and nothing to follow, live playback takes over again. */
const RESCUE_SECONDS = 1.3;
/** Devices that render slower than this, relative to real time, get recordings with fewer samples. */
const TOO_SLOW = 2;
/** Enough to judge the speed of a running recording. */
const TRIAL_MS = 1500;
const FAST_AGAIN = 7;
const LOW_RATES = [32_000, 24_000];
const CROSSFADE_SECONDS = 0.35;

/** A step as it was sent to the speakers, with the moment it becomes audible. */
export interface PlayedStep extends StepEvents {
  time: number;
  songBar: number;
  song: Song;
  stepSeconds: number;
}

export interface PlayerEvents {
  /** The player went on to a new song of its own. Return the session that belongs to it. */
  onNewSong: (seed: string) => Session;
}

/**
 * The transport. While the page is visible it plans notes slightly ahead of time and lets the engine
 * synthesise them live, which makes every knob act at once.
 *
 * In the background nobody turns knobs, but phones move the page to slow cores and wake it rarely.
 * So the coming half minute is rendered in advance and played from tape:
 *
 *   page hidden ───► record from the current chord on ─► crossfade to the tape, live engine sleeps
 *   page visible ──► live joins on the next beat ──────► crossfade back
 *
 * Both play the same notes at the same time, which makes the crossfades inaudible. Phones also keep a
 * standby recording while nobody touches the controls, so that locking the screen finds it ready.
 */
export class Player {
  readonly bank = new SoundBank();
  #ctx: AudioContext | null = null;
  #engine: Engine | null = null;
  #tape: Tape | null = null;
  #clock: Worker | null = null;
  #fallbackTimer: ReturnType<typeof setInterval> | undefined;

  #session: Session;
  #song: Song;
  #performance: Performance;
  /** Follows the song that plays, not the session, which can be ahead while sounds are loading. */
  #barSeconds: number;
  #events: PlayerEvents;

  #playing = false;
  #bar = 0;
  #step = 0;
  #nextTime = 0;
  #jump: number | null = null;
  #latched = { euphoria: 0.5 };
  /** The next step starts in the middle of something. */
  #resuming = true;
  #generation = 0;
  #queue: PlayedStep[] = [];
  /** Drawn in advance, so that live playback and recordings agree on the song after this one. */
  #nextSeed = createSeed();

  /** Live notes are planned up to here. After that the tape plays. */
  #liveUntil = Infinity;
  /** What to record next, and when it is due. */
  #toRecord: { head: Playhead; time: number } | null = null;
  #recording: AbortController | null = null;
  #lead = FIRST_LEAD;
  /** How far down the list of lower sample rates we are. */
  #thrift = 0;
  #lastChange = -Infinity;
  /** Only phones and tablets slow down in the background. */
  readonly #needsStandby = window.matchMedia('(pointer: coarse)').matches;

  constructor(session: Session, events: PlayerEvents) {
    this.#session = session;
    this.#events = events;
    this.#song = compose(session.seed, session.genre, session.overrides);
    this.#performance = createPerformance(this.#song, session);
    this.#barSeconds = barSeconds(session);
    document.addEventListener('visibilitychange', () => {
      if (!this.#playing) return;
      void this.#ctx?.resume();
      this.#setClock((document.hidden ? HIDDEN : VISIBLE).tick);
      this.#tick();
    });
  }

  get playing(): boolean {
    return this.#playing;
  }

  get analyser(): AnalyserNode | null {
    return this.#engine?.mixer.analyser ?? null;
  }

  get engine(): Engine | null {
    return this.#engine;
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
      this.#tape = new Tape(this.#ctx, this.#engine.mixer.output);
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
    this.#playing = true;
    this.#goLive(Math.min(this.#bar, this.#song.bars - 1), 0, ctx.currentTime + START_DELAY);
    this.#setClock((document.hidden ? HIDDEN : VISIBLE).tick);
    this.#tick();
    this.#prefetch();
  }

  /** Wake up after the system silenced us, for example for a phone call. */
  resume(): void {
    if (this.#playing) void this.#ctx?.resume();
  }

  /**
   * Other seeds of this genre may pick other instruments. Having them ready means that the next
   * track starts complete, even with the screen off.
   */
  #prefetch(): void {
    void this.bank.preparePatches(Object.values(this.#song.genre.patches).flat());
  }

  /** Fade out and hold the position. */
  stop(fadeSeconds = 0.06): void {
    if (!this.#playing || !this.#ctx || !this.#engine) return;
    const ctx = this.#ctx;
    const engine = this.#engine;
    this.#playing = false;
    this.#jump = null;
    this.#setClock(0);
    this.#bar = this.#tape?.locate(ctx.currentTime)?.bar ?? this.#queue.at(0)?.songBar ?? this.#bar;
    this.#queue = [];
    engine.mixer.output.gain.setTargetAtTime(0, ctx.currentTime, fadeSeconds / 3);
    setTimeout(
      () => {
        if (this.#playing) return;
        this.#eraseTape(0);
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
    this.#discardStandby();
    if (!this.#needsComposing(before, session)) {
      this.#apply();
      const crossed = (level: number): boolean =>
        before.macros.retro <= level !== session.macros.retro <= level;
      if (crossed(0.2) || crossed(0.4)) void this.warmUp();
      return;
    }
    void this.#swap(compose(session.seed, session.genre, session.overrides), false);
  }

  #needsComposing(a: Session, b: Session): boolean {
    return a.seed !== b.seed || a.genre !== b.genre || a.overrides !== b.overrides;
  }

  /** Start a new track from its first bar. */
  restart(session: Session): void {
    this.#session = session;
    this.#cancelRecording();
    this.#tape?.forget();
    void this.#swap(compose(session.seed, session.genre, session.overrides), true);
  }

  async #swap(song: Song, fromTop: boolean): Promise<void> {
    const generation = ++this.#generation;
    if (!this.#playing) {
      this.#bar = fromTop ? 0 : samePlace(this.#song, this.#bar, song);
      this.#adopt(song);
      void this.warmUp();
      return;
    }
    await Engine.prepare(this.bank, song, this.#session);
    if (generation !== this.#generation || !this.#ctx || !this.#engine) return;
    const bar = samePlace(this.#song, this.#bar, song);
    if (bar !== this.#bar) this.#jump = null;
    this.#adopt(song);
    if (fromTop) {
      this.#eraseTape(0.05);
      this.#engine.silence();
      this.#jump = null;
      this.#queue = [];
      this.#lastChange = -Infinity; // A new track counts as listening, not as turning knobs.
      this.#goLive(0, 0, this.#ctx.currentTime + START_DELAY);
    } else {
      this.#bar = bar;
      this.#resuming = true;
    }
    this.#tick();
    this.#prefetch();
  }

  #adopt(song: Song): void {
    this.#song = song;
    this.#apply();
  }

  #apply(): void {
    this.#performance = createPerformance(this.#song, this.#session);
    this.#barSeconds = barSeconds(this.#session);
    void this.#engine?.configure(this.#session, this.#song);
  }

  /** Continue at a bar. While playing, the current bar finishes first. */
  jumpTo(bar: number): void {
    const target = clamp(bar, 0, this.#song.bars - 1);
    this.#discardStandby();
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
    this.#followTape(this.#ctx.currentTime);
    if (document.hidden) {
      this.#feedTape(this.#ctx, BACKGROUND_BUFFER);
      this.#enterTape(this.#ctx);
    } else {
      this.#leaveTape(this.#ctx);
      const idle = performance.now() - this.#lastChange > IDLE_MS;
      if (idle && this.#needsStandby) this.#feedTape(this.#ctx, STANDBY_BUFFER);
    }
    this.#planLive(this.#ctx.currentTime, this.#engine);
  }

  /* Live playback ------------------------------------------------------------------------------- */

  /** Let the live engine play from a position on, at full level. */
  #goLive(bar: number, step: number, time: number): void {
    this.#bar = bar;
    this.#step = step;
    this.#nextTime = time;
    this.#resuming = true;
    this.#liveUntil = Infinity;
    this.#latched = { euphoria: this.#session.macros.euphoria };
    const mixer = this.#engine?.mixer;
    if (!mixer || !this.#ctx) return;
    mixer.wake();
    mixer.live.gain.cancelScheduledValues(0);
    mixer.live.gain.setValueAtTime(1, this.#ctx.currentTime);
  }

  #planLive(currentTime: number, engine: Engine): void {
    if (this.#liveUntil < Infinity) {
      // The tape plays. Once the crossfade is over, the engine can rest.
      if (currentTime > this.#liveUntil + 0.1 && !engine.mixer.asleep) {
        engine.silence();
        engine.mixer.sleep();
      }
    } else if (this.#nextTime < currentTime - 0.05) {
      // The device slept or the browser paused us: carry on from here instead of catching up.
      this.#nextTime = currentTime + START_DELAY;
    }
    const { lookahead } = document.hidden ? HIDDEN : VISIBLE;
    const horizon = Math.min(currentTime + lookahead, this.#liveUntil);
    while (this.#playing && this.#nextTime < horizon) this.#planStep(engine);
    // Nobody reads the queue while the page is hidden.
    if (document.hidden && this.#queue.length > 64) this.#queue.splice(0, this.#queue.length - 64);
  }

  #planStep(engine: Engine): void {
    if (this.#step === 0) this.#beginBar();
    const { macros } = this.#performance;
    // Chords may only change at the bar line, however wildly the puck is dragged.
    const performance = { ...this.#performance, macros: { ...macros, euphoria: this.#latched.euphoria } };
    const events = performStep(performance, this.#bar, this.#step, this.#resuming);
    this.#resuming = false;
    const stepSeconds = this.#barSeconds / STEPS_PER_BAR;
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
      this.#resuming = true;
    }
    this.#latched = { euphoria: this.#session.macros.euphoria };
  }

  #endBar(): void {
    if (this.#jump !== null) return;
    const next = this.#following({ session: this.#session, song: this.#song, bar: this.#bar });
    this.#bar = next.bar;
    this.#enterSong(next.session.seed);
  }

  #following(head: Playhead): Playhead {
    const seed = head.session.seed === this.#session.seed ? this.#nextSeed : createSeed();
    return nextBar(head, seed);
  }

  /** Make a song that the player chose itself the current one. */
  #enterSong(seed: string): void {
    if (seed === this.#session.seed) return;
    this.#session = this.#events.onNewSong(seed);
    this.#nextSeed = createSeed();
    // Edits that are still loading belong to the song that just ended.
    this.#generation++;
    const song = compose(seed, this.#session.genre, this.#session.overrides);
    // The next song usually shares the genre, so its sounds are mostly there already.
    void Engine.prepare(this.bank, song, this.#session);
    this.#adopt(song);
  }

  /* Playing from tape --------------------------------------------------------------------------- */

  /** Keep the rest of the app informed about what the tape is playing. */
  #followTape(currentTime: number): void {
    for (const { session, from } of this.#tape?.takeStarted(currentTime) ?? []) {
      this.#enterSong(session.seed);
      this.#bar = from;
    }
  }

  /** Keep enough music on tape. Called often, mostly has nothing to do. */
  #feedTape(ctx: AudioContext, bufferSeconds: number): void {
    const { currentTime } = ctx;
    this.#tape?.prune(currentTime);
    const onTape = this.#liveUntil < Infinity;
    const end = this.#tape?.end ?? null;
    if (onTape && this.#toRecord && end !== null && end - currentTime < RESCUE_SECONDS) {
      // Recording cannot keep up. Better synthesise live again than fall silent. The recording goes
      // on, and the tape takes over again as soon as it is ready.
      const { song, bar } = this.#upToDate(this.#toRecord.head);
      this.#enterSong(song.seed);
      this.#tape?.rest();
      this.#goLive(bar, 0, this.#toRecord.time);
      return;
    }
    if (this.#recording) return;
    if (!onTape && this.#toRecord && this.#toRecord.time < currentTime - SHORT_STRETCH / 2) {
      // Live playback has overtaken the recorder. Start again closer to the present.
      this.#toRecord = null;
      this.#tape?.release(currentTime, 0);
    }
    this.#toRecord ??= this.#pickStart(currentTime);
    if (this.#toRecord.time - currentTime < bufferSeconds) void this.#record(ctx, this.#toRecord);
  }

  #allowMoreTime(): void {
    this.#lead = Math.min(this.#lead * 2, LONGEST_LEAD);
  }

  /**
   * Where a first recording begins: at the chord that sounds now. Rendering is faster than playing, so
   * the tape overtakes the music and can join it in the middle.
   */
  #pickStart(currentTime: number): { head: Playhead; time: number } {
    let head: Playhead = { session: this.#session, song: this.#song, bar: this.#bar };
    let time = this.#nextTime - (this.#step / STEPS_PER_BAR) * this.#barSeconds;
    if (this.#jump !== null) {
      if (this.#step > 0) time += this.#barSeconds;
      head = { ...head, bar: this.#jump };
    }
    while (!startsChord(head.song, head.bar)) {
      time -= this.#barSeconds;
      head = { ...head, bar: head.bar - 1 };
    }
    // Slow devices aim ahead, or the recording would be over before it is ready.
    while (time + SHORT_STRETCH < currentTime + this.#lead + WORTHWHILE_SECONDS) {
      do {
        time += barSeconds(head.session);
        head = this.#following(head);
      } while (!startsChord(head.song, head.bar));
    }
    return { head, time };
  }

  /** Crossfade to the tape as soon as it has something to offer. */
  #enterTape(ctx: AudioContext): void {
    const { start, end } = this.#tape ?? {};
    if (this.#liveUntil < Infinity || start == null || end == null) return;
    const earliest = Math.max(ctx.currentTime + 0.15, start + WARM_UP);
    if (end - earliest < WORTHWHILE_SECONDS) return;
    const position = this.#tape?.locate(earliest, STEPS_PER_BAR / 4);
    if (!position || position.time > ctx.currentTime + HIDDEN.lookahead) return;
    this.#tape?.roll(position.time, CROSSFADE_SECONDS);
    this.#liveUntil = position.time + CROSSFADE_SECONDS;
    const live = this.#engine?.mixer.live.gain;
    live?.setValueAtTime(1, position.time);
    live?.linearRampToValueAtTime(0, this.#liveUntil);
  }

  /** Journeys go on in the background, so a planned position can be older than the session. */
  #upToDate(head: Playhead): Playhead {
    const { seed } = head.session;
    const session = seed === this.#session.seed ? this.#session : followUp(this.#session, seed);
    if (!this.#needsComposing(head.session, session) && seed === this.#session.seed)
      return { ...head, session };
    const song = compose(session.seed, session.genre, session.overrides);
    return { session, song, bar: samePlace(head.song, head.bar, song) };
  }

  async #record(ctx: AudioContext, { head, time }: { head: Playhead; time: number }): Promise<void> {
    const recording = new AbortController();
    this.#recording = recording;
    const { session, song, bar } = this.#upToDate(head);
    const wanted = time - ctx.currentTime < SHORT_STRETCH ? SHORT_STRETCH : LONG_STRETCH;
    const to = endOfStretch({ session, song, bar }, Math.ceil(wanted / barSeconds(session)));
    // The atmosphere is not recorded. It loops on its own and costs nothing.
    const passage: Passage = { session: { ...session, atmosphere: {} }, song, from: bar, to };
    const seconds = (to - bar) * barSeconds(session);

    const began = performance.now();
    const speedAt = (share: number): number => (share * seconds * 1000) / (performance.now() - began);
    let buffer: AudioBuffer | null = null;
    try {
      buffer = await renderPassage(this.bank, passage, {
        sampleRate: LOW_RATES[this.#thrift - 1] ?? ctx.sampleRate,
        economy: this.#thrift > 0,
        epoch: time,
        signal: recording.signal,
        onProgress: (share) => {
          // Do not wait for the end of a hopeless recording. Start over with fewer samples.
          const onTrial = performance.now() - began > TRIAL_MS && share < 0.5;
          if (onTrial && speedAt(share) < TOO_SLOW && this.#thrift < LOW_RATES.length) recording.abort();
        },
      });
    } catch {
      // Cancelled, too slow, or out of memory. Live playback goes on either way.
    }
    if (this.#recording !== recording) return;
    this.#recording = null;
    if (!buffer) {
      this.#thrift = Math.min(this.#thrift + 1, LOW_RATES.length);
      return;
    }

    if (speedAt(1) > FAST_AGAIN) this.#thrift = Math.max(this.#thrift - 1, 0);
    const end = time + seconds;
    if (this.#liveUntil === Infinity && end < ctx.currentTime + WORTHWHILE_SECONDS) this.#allowMoreTime();
    this.#tape?.add(passage, buffer, time);
    this.#toRecord = { head: this.#following({ session, song, bar: to - 1 }), time: end };
  }

  #cancelRecording(): void {
    this.#recording?.abort();
    this.#recording = null;
    this.#toRecord = null;
  }

  /** Something changed while the page is visible, so what was recorded for later is outdated. */
  #discardStandby(): void {
    this.#lastChange = performance.now();
    if (document.hidden || this.#liveUntil < Infinity) return;
    this.#cancelRecording();
    this.#tape?.release(0, 0);
  }

  #eraseTape(fadeSeconds: number): void {
    this.#cancelRecording();
    if (this.#ctx) this.#tape?.release(this.#ctx.currentTime, fadeSeconds);
  }

  /** The page is visible again: hand over to the live engine, so that knobs work. */
  #leaveTape(ctx: AudioContext): void {
    if (this.#liveUntil === Infinity) return;
    this.#cancelRecording();
    this.#lead = FIRST_LEAD;
    this.#lastChange = performance.now();
    const { currentTime } = ctx;
    const live = this.#engine?.mixer.live.gain;
    if (currentTime < this.#liveUntil) {
      // The crossfade is not even over, so the live notes go on without a break. Turn back.
      this.#liveUntil = Infinity;
      live?.cancelScheduledValues(currentTime);
      live?.setTargetAtTime(1, currentTime, 0.03);
      this.#tape?.release(currentTime, 0.1);
      return;
    }
    const position = this.#tape?.locate(currentTime + 0.12, STEPS_PER_BAR / 4);
    if (!position) {
      this.#goLive(this.#bar, 0, currentTime + START_DELAY);
      return;
    }
    this.#queue = [];
    const { passage, bar, step, time } = position;
    this.#enterSong(passage.session.seed);
    this.#goLive(samePlace(passage.song, bar, this.#song), step, time);
    live?.setValueAtTime(0, currentTime);
    live?.setValueAtTime(0, time);
    live?.linearRampToValueAtTime(1, time + CROSSFADE_SECONDS);
    this.#tape?.release(time, CROSSFADE_SECONDS);
  }
}
