import { compose } from '../core/compose';
import { STEPS_PER_BAR } from '../core/notation';
import { createPerformance, performStep } from '../core/perform';
import type { Session } from '../core/session';
import { Engine } from './engine';
import { resolveTempo } from './settings';
import type { SoundBank } from './sound-bank';

/** Planning a few bars at a time keeps the graph small, which keeps rendering fast. */
const CHUNK_BARS = 2;

export interface RenderOptions {
  /** Range of bars, end exclusive. The whole song by default. */
  from?: number;
  to?: number;
  sampleRate?: number;
  /** Time for reverb and echo to ring out. */
  tailSeconds?: number;
  onProgress?: (share: number) => void;
  signal?: AbortSignal;
}

/** Render a session faster than real time with the same engine that plays it live. */
export async function renderSession(
  bank: SoundBank,
  session: Session,
  options: RenderOptions = {},
): Promise<AudioBuffer> {
  const { sampleRate = 44_100, tailSeconds = 4, onProgress, signal } = options;
  const song = compose(session.seed, session.genre, session.overrides);
  const performance = createPerformance(song, session);
  const from = options.from ?? 0;
  const to = Math.min(options.to ?? song.bars, song.bars);
  const stepSeconds = 15 / resolveTempo(session);
  const barSeconds = stepSeconds * STEPS_PER_BAR;
  const duration = (to - from) * barSeconds + tailSeconds;

  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const engine = new Engine(ctx, bank);
  await Engine.prepare(bank, song, session);
  await engine.configure(session, song);

  const lead = 0.1; // Lets the mixer settle before the first note.
  const planBars = (first: number): void => {
    for (let bar = first; bar < Math.min(first + CHUNK_BARS, to); bar++) {
      for (let step = 0; step < STEPS_PER_BAR; step++) {
        const time = lead + ((bar - from) * STEPS_PER_BAR + step) * stepSeconds;
        engine.play(performStep(performance, bar, step), time, stepSeconds);
      }
    }
  };

  planBars(from);
  const canPause = typeof ctx.suspend === 'function';
  for (let bar = from + CHUNK_BARS; bar < to; bar += CHUNK_BARS) {
    if (!canPause) {
      planBars(bar);
      continue;
    }
    const pause = (bar - from) * barSeconds - 0.05;
    void ctx.suspend(pause).then(() => {
      if (signal?.aborted) return; // Never resumed, so the render is abandoned.
      planBars(bar);
      onProgress?.(pause / duration);
      void ctx.resume();
    });
  }

  const aborted = new Promise<never>((_, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Export cancelled', 'AbortError')));
  });
  const buffer = await Promise.race([ctx.startRendering(), aborted]);
  onProgress?.(1);
  return buffer;
}
