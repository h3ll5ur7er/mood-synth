import { journeyAt, type Journey } from '../core/journey';
import { studio } from './studio.svelte';

const TICK_MS = 1000;
/** The sleep timer spends its last stretch fading. */
const FADE_SECONDS = 40;

/** Things that unfold over minutes: journeys across the mood field, and falling asleep. */
class Timers {
  journey = $state.raw<Journey | null>(null);
  /** Share of the journey that is done, 0-1. */
  progress = $state(0);
  /** Seconds until the music fades out, or null. */
  sleep = $state<number | null>(null);

  #elapsed = 0;
  #last = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  startJourney(journey: Journey): void {
    this.journey = journey;
    this.#elapsed = 0;
    this.progress = 0;
    this.#run();
    this.#advance(0);
    if (!studio.playing) void studio.play();
  }

  stopJourney(): void {
    this.journey = null;
  }

  setMinutes(minutes: number): void {
    if (this.journey) this.journey = { ...this.journey, minutes };
  }

  startSleep(minutes: number): void {
    this.sleep = minutes * 60;
    this.#run();
  }

  cancelSleep(): void {
    this.sleep = null;
    studio.player.fade(1, 1);
  }

  #run(): void {
    this.#last = performance.now();
    this.#timer ??= setInterval(() => this.#tick(), TICK_MS);
  }

  #tick(): void {
    const now = performance.now();
    const delta = (now - this.#last) / 1000;
    this.#last = now;
    if (!this.journey && this.sleep === null) {
      clearInterval(this.#timer);
      this.#timer = undefined;
      return;
    }
    if (!studio.playing) return; // Time stands still while nothing plays.
    if (this.journey) this.#advance(delta);
    if (this.sleep !== null) this.#doze(delta);
  }

  #advance(delta: number): void {
    const { journey } = this;
    if (!journey) return;
    this.#elapsed += delta;
    const share = this.#elapsed / (journey.minutes * 60);
    const state = journeyAt(journey, share);
    this.progress = journey.loop ? share % 1 : Math.min(share, 1);
    studio.glide(state, state.genre);
    if (state.finished) this.journey = null;
  }

  #doze(delta: number): void {
    const before = this.sleep ?? 0;
    this.sleep = Math.max(0, before - delta);
    if (before > FADE_SECONDS && this.sleep <= FADE_SECONDS) studio.player.fade(0, FADE_SECONDS);
    if (this.sleep === 0) {
      this.sleep = null;
      studio.stop();
    }
  }
}

export const timers = new Timers();
