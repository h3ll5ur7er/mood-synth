/* Measurement bench for the sound engine. Driven by tools/*.mjs in a headless browser. */
import { GENRES, type GenreId } from '../../src/catalog/genres';
import { GENRE_TRIM, PATCH_TRIM } from '../../src/catalog/loudness';
import { PATCHES, type PatchId } from '../../src/catalog/patches';
import { MELODIC_CHANNELS, type ChannelId } from '../../src/core/channels';
import { compose } from '../../src/core/compose';
import { DEFAULT_MACROS } from '../../src/core/macros';
import { createPerformance, performStep } from '../../src/core/perform';
import { createSession, neutralShape } from '../../src/core/session';
import { Engine } from '../../src/audio/engine';
import { renderSession } from '../../src/audio/render';
import { SoundBank } from '../../src/audio/sound-bank';
import { VoiceFactory } from '../../src/audio/voices';
import { encodeWav } from '../../src/audio/wav';
import { measureHandover } from './background';

const RATE = 48_000;
const bank = new SoundBank(1);
const CHANNELS_MEASURED: readonly ChannelId[] = ['drums', 'perc', ...MELODIC_CHANNELS];

/** Block powers after the K-weighting of ITU-R BS.1770. Coefficients are for 48 kHz. */
function blockPowers(buffer: AudioBuffer, weighted: boolean): number[] {
  const block = Math.floor(0.4 * RATE);
  const hop = Math.floor(0.1 * RATE);
  const sums = new Float64Array(Math.floor(buffer.length / hop) + 1);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const x = buffer.getChannelData(c);
    let [a1, a2, b1, b2, c1, c2, d1, d2] = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < x.length; i++) {
      let y = x[i] as number;
      if (weighted) {
        const s =
          1.53512485958697 * y -
          2.69169618940638 * a1 +
          1.19839281085285 * a2 +
          1.69065929318241 * b1 -
          0.73248077421585 * b2;
        [a2, a1, b2, b1] = [a1, y, b1, s];
        const h = s - 2 * c1 + c2 + 1.99004745483398 * d1 - 0.99007225036621 * d2;
        [c2, c1, d2, d1] = [c1, s, d1, h];
        y = h;
      }
      (sums[Math.floor(i / hop)] as number) += y * y;
    }
  }
  const powers: number[] = [];
  const perBlock = block / hop;
  for (let i = 0; i + perBlock <= sums.length; i++) {
    let sum = 0;
    for (let j = 0; j < perBlock; j++) sum += sums[i + j] as number;
    powers.push(sum / block);
  }
  return powers;
}

const toLufs = (power: number): number => -0.691 + 10 * Math.log10(power + 1e-12);

function loudness(buffer: AudioBuffer, weighted = true): number {
  const powers = blockPowers(buffer, weighted).filter((p) => toLufs(p) > -70);
  if (!powers.length) return -99;
  const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
  const gate = toLufs(mean(powers)) - 10;
  return toLufs(mean(powers.filter((p) => toLufs(p) > gate)));
}

function peak(buffer: AudioBuffer): number {
  let max = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++)
    for (const v of buffer.getChannelData(c)) max = Math.max(max, Math.abs(v));
  return max;
}

/** Phrases that resemble what a channel really plays. */
const PHRASES = {
  bass: { notes: [[36], [36], [43], [36], [39], [36], [41], [36]], length: 0.22, every: 0.25, velocity: 0.9 },
  chords: {
    notes: [
      [55, 58, 62, 65],
      [55, 58, 62, 65],
      [53, 57, 60, 63],
      [53, 57, 60, 63],
    ],
    length: 0.3,
    every: 0.5,
    velocity: 0.88,
  },
  pad: {
    notes: [
      [53, 57, 60, 64],
      [55, 58, 62, 65],
    ],
    length: 2,
    every: 2,
    velocity: 0.8,
  },
  arp: {
    notes: [[65], [69], [72], [77], [72], [69], [65], [69], [72], [77], [81], [77], [72], [69], [65], [69]],
    length: 0.1,
    every: 0.125,
    velocity: 0.8,
  },
  lead: { notes: [[69], [72], [76], [74], [72], [67], [69], [64]], length: 0.36, every: 0.4, velocity: 0.9 },
} as const;

async function measurePatch(id: PatchId): Promise<number> {
  await bank.preparePatches([id]);
  const role = PATCHES[id].roles[0];
  const phrase = PHRASES[role];
  const duration = phrase.notes.length * phrase.every;
  const ctx = new OfflineAudioContext(2, Math.ceil((duration + 0.3) * RATE), RATE);
  const voices = new VoiceFactory(ctx, bank);
  phrase.notes.forEach((chord, i) => {
    for (const midi of chord) {
      voices.play({
        patch: id,
        midi,
        start: 0.02 + i * phrase.every,
        duration: phrase.length,
        velocity: phrase.velocity,
        shape: neutralShape(),
        brightness: 0,
        stepSeconds: 0.125,
        cycle: chord,
        out: ctx.destination,
      });
    }
  });
  const buffer = await ctx.startRendering();
  // Weighted loudness underrates deep bass and raw power overrates it. The middle is about right.
  return role === 'bass' ? (loudness(buffer) + loudness(buffer, false)) / 2 : loudness(buffer);
}

interface GenreOptions {
  seed?: string;
  bars?: number;
  solo?: ChannelId;
  section?: string;
  macros?: Partial<typeof DEFAULT_MACROS>;
}

async function renderGenre(genre: GenreId, options: GenreOptions = {}): Promise<AudioBuffer> {
  const seed = options.seed ?? 'CALIBR';
  const session = createSession({ seed, genre });
  Object.assign(session.macros, { energy: 0.65, complexity: 0.45, ...options.macros });
  if (options.solo) session.mix[options.solo].solo = true;
  const song = compose(seed, genre);
  const section = song.sections.find((s) => s.kind === (options.section ?? 'drop'));
  const from = section?.start ?? 0;
  return renderSession(bank, session, {
    from,
    to: from + (options.bars ?? 4),
    sampleRate: RATE,
    tailSeconds: 0.2,
  });
}

async function measureGenre(genre: GenreId, options?: GenreOptions): Promise<{ lufs: number; peak: number }> {
  const buffer = await renderGenre(genre, options);
  return { lufs: loudness(buffer), peak: peak(buffer) };
}

/** Loudness of every channel after its fader, all from a single render. */
async function measureStems(genre: GenreId, seed = 'CALIBR'): Promise<Record<string, number>> {
  const session = createSession({ seed, genre });
  Object.assign(session.macros, { energy: 0.65, complexity: 0.45 });
  const song = compose(seed, genre);
  const from = song.sections.find((s) => s.kind === 'drop')?.start ?? 0;
  const bars = 4;
  const engineStep = 15 / GENRES[genre].bpm;
  const ctx = new OfflineAudioContext(
    CHANNELS_MEASURED.length * 2,
    Math.ceil((bars * 16 * engineStep + 0.3) * RATE),
    RATE,
  );
  const engine = new Engine(ctx, bank);
  await Engine.prepare(bank, song, session);
  await engine.configure(session, song);
  engine.mixer.output.disconnect();
  const merger = ctx.createChannelMerger(CHANNELS_MEASURED.length * 2);
  CHANNELS_MEASURED.forEach((id, i) => {
    const split = ctx.createChannelSplitter(2);
    engine.mixer.strips[id].openMeter().connect(split);
    split.connect(merger, 0, i * 2);
    split.connect(merger, 1, i * 2 + 1);
  });
  ctx.destination.channelInterpretation = 'discrete';
  merger.connect(ctx.destination);
  const performance = createPerformance(song, session);
  for (let i = 0; i < bars * 16; i++) {
    engine.play(
      performStep(performance, from + Math.floor(i / 16), i % 16),
      0.1 + i * engineStep,
      engineStep,
    );
  }
  const rendered = await ctx.startRendering();
  return Object.fromEntries(
    CHANNELS_MEASURED.map((id, i) => {
      const stem = new AudioBuffer({ numberOfChannels: 2, length: rendered.length, sampleRate: RATE });
      for (const side of [0, 1]) stem.copyToChannel(rendered.getChannelData(i * 2 + side), side);
      return [id, Math.round(loudness(stem) * 10) / 10];
    }),
  );
}

/** Share of one core, in percent, that it takes to synthesise a drop the way the live player does. */
async function measureLoad(genre: GenreId, seed = 'LOAD01'): Promise<{ load: number; instruments: string }> {
  const session = createSession({ seed, genre });
  Object.assign(session.macros, { energy: 0.7, complexity: 0.5 });
  const song = compose(seed, genre);
  const performance_ = createPerformance(song, session);
  await Engine.prepare(bank, song, session);
  const from = song.sections.find((s) => s.kind === 'drop')?.start ?? 0;
  const stepSeconds = 15 / GENRES[genre].bpm;
  const seconds = 5;
  let best = Infinity;
  for (let pass = 0; pass < 2; pass++) {
    const ctx = new OfflineAudioContext(2, seconds * RATE, RATE);
    const engine = new Engine(ctx, bank);
    await engine.configure(session, song);
    let step = 0;
    const plan = (until: number): void => {
      for (; step * stepSeconds < Math.min(until, seconds); step++) {
        const events = performStep(performance_, from + Math.floor(step / 16), step % 16);
        engine.play(events, 0.05 + step * stepSeconds, stepSeconds);
      }
    };
    plan(0.3);
    for (let time = 0.1; time < seconds; time += 0.1) {
      void ctx.suspend(time).then(() => {
        plan(time + 0.2);
        void ctx.resume();
      });
    }
    const begin = performance.now();
    await ctx.startRendering();
    best = Math.min(best, (performance.now() - begin) / seconds / 10);
  }
  return { load: best, instruments: Object.values(song.instruments).join(', ') };
}

async function wavOf(genre: GenreId, options?: GenreOptions): Promise<string> {
  const buffer = await renderGenre(genre, options);
  const blob = encodeWav([buffer.getChannelData(0), buffer.getChannelData(1)], RATE);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

const lab = {
  patches: Object.keys(PATCHES),
  genres: Object.keys(GENRES),
  /** Try corrections without writing them to disk. */
  setTrims(patches: typeof PATCH_TRIM, genres: typeof GENRE_TRIM): void {
    Object.assign(PATCH_TRIM, patches);
    Object.assign(GENRE_TRIM, genres);
  },
  measurePatch,
  measureGenre,
  measureStems,
  measureLoad,
  measureHandover,
  wavOf,
};
export type Lab = typeof lab;
Object.assign(window, { lab });
