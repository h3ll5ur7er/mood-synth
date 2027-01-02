/*
 * Plays a song in real time, "locks the screen" on the way, and compares what reached the speakers
 * with a reference. Gaps, slips and wrong bars all show up as a low correlation.
 */
import type { GenreId } from '../../src/catalog/genres';
import { createSession } from '../../src/core/session';
import { Player } from '../../src/audio/player';
import { LEAD_IN, renderSession } from '../../src/audio/render';

const LOCK_AT = 6;
const UNLOCK_AT = 28;
const END = 34;
const WINDOW = 0.5;
const BLOCK = 4096;

const wait = (seconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

function correlation(
  a: Float32Array,
  from: number,
  b: Float32Array,
  start: number,
  length: number,
  stride: number,
): number {
  let [ab, aa, bb] = [0, 0, 0];
  for (let i = 0; i < length; i += stride) {
    const x = a[from + i] ?? 0;
    const y = b[start + i] ?? 0;
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return ab / Math.sqrt(aa * bb + 1e-12);
}

const mono = (buffer: AudioBuffer): Float32Array => {
  const right = buffer.getChannelData(1);
  return buffer.getChannelData(0).map((x, i) => (x + (right[i] as number)) / 2);
};

export interface HandoverReport {
  /** Seconds during which the live engine slept. */
  slept: number;
  /** Worst similarity to the reference within any half second, 1 is identical. */
  worst: number;
  worstAt: number;
  average: number;
}

export async function measureHandover(genre: GenreId): Promise<HandoverReport> {
  let hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  const lock = (value: boolean): void => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  // No tape wow, whose phase is random, and nothing else that differs between two performances.
  const session = createSession({ seed: 'TAPE01', genre, overrides: { fx: { wow: 0, chorus: 0 } } });
  const player = new Player(session, { onNewSong: () => session });
  await player.warmUp();
  await player.play();
  const mixer = player.engine?.mixer;
  if (!mixer) throw new Error('The player has no engine');
  const ctx = mixer.output.context as AudioContext;

  const heard: Float32Array[] = [];
  const ear = ctx.createScriptProcessor(BLOCK, 1, 1);
  ear.onaudioprocess = ({ inputBuffer }) => heard.push(inputBuffer.getChannelData(0).slice());
  mixer.output.connect(ear).connect(ctx.destination);

  let slept = 0;
  const watch = setInterval(() => {
    player.takeDue();
    if (mixer.asleep) slept += 0.05;
  }, 50);
  await wait(LOCK_AT);
  lock(true);
  await wait(UNLOCK_AT - LOCK_AT);
  lock(false);
  await wait(END - UNLOCK_AT);
  clearInterval(watch);
  ear.disconnect();
  player.stop();

  const rate = ctx.sampleRate;
  const live = new Float32Array(heard.length * BLOCK);
  heard.forEach((block, i) => live.set(block, i * BLOCK));
  const reference = mono(
    await renderSession(player.bank, session, { to: 26, sampleRate: rate, tailSeconds: 0.1 }),
  );

  // Find out how far apart the two started: roughly first, then to the sample.
  const probe = 3 * rate;
  const length = Math.floor(WINDOW * rate);
  let lag = 0;
  let best = -1;
  const search = (from: number, to: number, step: number, stride: number): void => {
    for (let candidate = from; candidate <= to; candidate += step) {
      const match = correlation(reference, probe, live, probe + candidate, length, stride);
      if (match > best) [best, lag] = [match, candidate];
    }
  };
  search(-rate, rate, 4, 8);
  const coarse = lag;
  best = -1;
  search(coarse - 6, coarse + 6, 1, 2);

  const matches: number[] = [];
  const limit = Math.min(END - 1.5, reference.length / rate - 1);
  for (let time = 1 + LEAD_IN; time < limit; time += WINDOW / 2) {
    const at = Math.floor(time * rate);
    matches.push(correlation(reference, at, live, at + lag, length, 2));
  }
  const worst = Math.min(...matches);
  return {
    slept,
    worst,
    worstAt: 1 + (matches.indexOf(worst) * WINDOW) / 2,
    average: matches.reduce((a, b) => a + b, 0) / matches.length,
  };
}
