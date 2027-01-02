import { compose, type Song } from '../core/compose';
import { STEPS_PER_BAR } from '../core/notation';
import { createPerformance, performStep } from '../core/perform';
import type { Session } from '../core/session';
import { LONGEST_REVERB } from './dsp/space';
import { Engine } from './engine';
import { resolveTempo } from './settings';
import type { SoundBank } from './sound-bank';

/** Notes are planned this far ahead. A small graph renders faster. */
const CHUNK_SECONDS = 1;
/** Silence before the first note, so that its attack is complete. */
export const LEAD_IN = 0.05;
const ECONOMY_ROOM = 0.35;
/** Time for reverb and echo to ring out. */
export const TAIL_SECONDS = LONGEST_REVERB + 0.4;

export const barSeconds = (session: Session): number => 240 / resolveTempo(session);

/** Some bars of a song, `to` exclusive. */
export interface Passage {
  session: Session;
  song: Song;
  from: number;
  to: number;
}

export interface RenderOptions {
  sampleRate?: number;
  tailSeconds?: number;
  /** Trade a little room for a lot of speed. */
  economy?: boolean;
  /** When the first bar will be heard, so that slow movements continue where they were. */
  epoch?: number;
  onProgress?: (share: number) => void;
  signal?: AbortSignal;
}

/**
 * Render a passage faster than real time, with the same engine that plays live. The music starts
 * after `LEAD_IN` seconds and is followed by its reverb tail.
 */
export async function renderPassage(
  bank: SoundBank,
  { session, song, from, to }: Passage,
  {
    sampleRate = 44_100,
    tailSeconds = TAIL_SECONDS,
    epoch = 0,
    economy = false,
    onProgress,
    signal,
  }: RenderOptions = {},
): Promise<AudioBuffer> {
  const performance = createPerformance(song, session);
  const stepSeconds = barSeconds(session) / STEPS_PER_BAR;
  const steps = (to - from) * STEPS_PER_BAR;
  const duration = LEAD_IN + steps * stepSeconds + tailSeconds;

  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const engine = new Engine(ctx, bank, epoch - LEAD_IN);
  await Engine.prepare(bank, song, session);
  await engine.configure(session, song, economy ? ECONOMY_ROOM : 1);
  signal?.throwIfAborted();

  let step = 0;
  const planUntil = (time: number): void => {
    for (; step < steps && LEAD_IN + step * stepSeconds < time; step++) {
      const events = performStep(
        performance,
        from + Math.floor(step / STEPS_PER_BAR),
        step % STEPS_PER_BAR,
        step === 0,
      );
      if (step === 0) engine.mixer.filter(events.filter, 0);
      engine.play(events, LEAD_IN + step * stepSeconds, stepSeconds);
    }
  };

  if (typeof ctx.suspend === 'function') {
    planUntil(CHUNK_SECONDS * 1.5);
    for (let time = CHUNK_SECONDS; time < duration - tailSeconds; time += CHUNK_SECONDS) {
      void ctx.suspend(time).then(() => {
        if (signal?.aborted) return; // Never resumed, so the render is abandoned.
        planUntil(time + CHUNK_SECONDS * 1.5);
        onProgress?.(time / duration);
        void ctx.resume();
      });
    }
  } else {
    planUntil(Infinity);
  }

  const aborted = new Promise<never>((_, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason as Error));
  });
  const buffer = await Promise.race([ctx.startRendering(), aborted]);
  onProgress?.(1);
  return buffer;
}

/** Render a whole song, or a range of its bars. */
export function renderSession(
  bank: SoundBank,
  session: Session,
  { from = 0, to = Infinity, ...options }: RenderOptions & { from?: number; to?: number } = {},
): Promise<AudioBuffer> {
  const song = compose(session.seed, session.genre, session.overrides);
  return renderPassage(bank, { session, song, from, to: Math.min(to, song.bars) }, options);
}
