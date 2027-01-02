import { CHANNELS, type ChannelId } from '../core/channels';
import { filterNode, gainNode, glideTo, lowOscillator, shaperCurve, shaperNode } from './nodes';
import type { SoundBank } from './sound-bank';

/** A parallel path that joins the graph the first time it is turned up. Unused effects cost nothing. */
class SidePath {
  #from: AudioNode;
  #entry: AudioNode;
  #level: GainNode;
  #open = false;

  /** `entry` is where the path begins, `level` the gain that controls it. Often they are the same. */
  constructor(from: AudioNode, level: GainNode, entry: AudioNode = level) {
    this.#from = from;
    this.#entry = entry;
    this.#level = level;
    level.gain.value = 0;
  }

  set(level: number, time: number): void {
    if (level > 0.0005 && !this.#open) {
      this.#from.connect(this.#entry);
      this.#open = true;
    }
    if (this.#open) glideTo(this.#level.gain, level, time);
  }
}

/** One channel of the desk: drive, fader, pan, and sends after the fader. */
class Strip {
  readonly input: GainNode;
  #ctx: BaseAudioContext;
  #clean: GainNode;
  #push: GainNode;
  #dirty: SidePath;
  #pan: StereoPannerNode;
  #reverb: SidePath;
  #delay: SidePath;
  #meter: AnalyserNode | null = null;

  constructor(ctx: BaseAudioContext, bus: AudioNode, reverb: AudioNode, delay: AudioNode) {
    this.#ctx = ctx;
    this.input = gainNode(ctx, 1);
    this.#clean = gainNode(ctx, 0);
    this.#pan = ctx.createStereoPanner();
    this.input.connect(this.#clean).connect(this.#pan).connect(bus);

    this.#push = gainNode(ctx, 1);
    const dirty = gainNode(ctx, 0);
    this.#push.connect(shaperNode(ctx, DRIVE_CURVE)).connect(dirty).connect(this.#pan);
    this.#dirty = new SidePath(this.input, dirty, this.#push);

    const reverbSend = gainNode(ctx, 0);
    reverbSend.connect(reverb);
    this.#reverb = new SidePath(this.#pan, reverbSend);
    const delaySend = gainNode(ctx, 0);
    delaySend.connect(delay);
    this.#delay = new SidePath(this.#pan, delaySend);
  }

  set(state: StripState, time: number): void {
    glideTo(this.#clean.gain, state.level * (1 - state.drive), time);
    glideTo(this.#pan.pan, state.pan, time);
    glideTo(this.#push.gain, 1 + state.drive * 7, time);
    this.#dirty.set(state.level * state.drive * 0.55, time);
    this.#reverb.set(state.reverb, time);
    this.#delay.set(state.delay, time);
  }

  /** Meters keep the graph busy, so they only exist while somebody looks at them. */
  openMeter(): AnalyserNode {
    if (!this.#meter) {
      this.#meter = this.#ctx.createAnalyser();
      this.#meter.fftSize = 512;
      this.#pan.connect(this.#meter);
    }
    return this.#meter;
  }

  closeMeter(): void {
    if (this.#meter) this.#pan.disconnect(this.#meter);
    this.#meter = null;
  }
}

const DRIVE_CURVE = shaperCurve((x) => Math.tanh(x * 3));
const ROOM_DELAY_MS = 220;

export interface StripState {
  level: number;
  pan: number;
  reverb: number;
  delay: number;
  drive: number;
}

export interface MixerState {
  strips: Record<ChannelId, StripState>;
  crush: number;
  chorus: number;
  wow: number;
  /** 0 mono, 1 natural, 2 extra wide. */
  width: number;
  reverb: number;
  reverbSize: number;
  delay: number;
  delayFeedback: number;
  delaySeconds: number;
  drive: number;
  /** Shelves in dB. */
  low: number;
  mid: number;
  high: number;
  volume: number;
}

/**
 * The fixed part of the audio graph.
 *
 *   drums, perc ─────────────────────────────────────────────┐
 *   bass ───────── filter ──────────────────────── pump ─────┤
 *   chords … lead ─ filter ─ crush ─ chorus ─ wow ─ width ─ pump ─┼─ EQ ─ drive ─ glue ─ volume ─ limiter ─ live ─┐
 *   reverb, echo returns ───────────────────────── pump ─────┘                                              │
 *   atmosphere ─────────────────────────────────────────────────────────────────────────────────────────────┼─ out
 *   tape ───────────────────────────────────────────────────────────────────────────────────────────────────┘
 *
 * While music comes from the tape (see `tape.ts`), `live` is unplugged and everything to the left of
 * it stops computing.
 */
export class Mixer {
  readonly strips: Record<ChannelId, Strip>;
  readonly analyser: AnalyserNode;
  readonly output: GainNode;
  /** Everything that is synthesised right now, as opposed to played from tape. */
  readonly live: GainNode;
  /** Input for risers and impacts. */
  readonly effects: GainNode;

  #ctx: BaseAudioContext;
  #bank: SoundBank;
  #musicFilter: BiquadFilterNode;
  #bassFilter: BiquadFilterNode;
  #pump: GainNode;
  #crushDry: GainNode;
  #crush: SidePath;
  #chorus: SidePath;
  #wowDepth: GainNode;
  #flutterDepth: GainNode;
  #direct: GainNode[];
  #cross: GainNode[];
  #reverbSend: GainNode;
  #reverbReturn: GainNode;
  #reverb: { node: ConvolverNode; gain: GainNode } | null = null;
  #roomBuffer: AudioBuffer | null = null;
  #roomRequest = 0;
  #delays: DelayNode[];
  #delayReturn: GainNode;
  #delayFeedback: GainNode;
  #low: BiquadFilterNode;
  #mid: BiquadFilterNode;
  #high: BiquadFilterNode;
  #driveDry: GainNode;
  #drivePush: GainNode;
  #drive: SidePath;
  #volume: GainNode;
  #asleep = false;
  /** Settings that arrived while the desk was unplugged. */
  #missed: MixerState | null = null;

  constructor(ctx: BaseAudioContext, bank: SoundBank) {
    this.#ctx = ctx;
    this.#bank = bank;

    // Master, back to front.
    this.output = gainNode(ctx, 1);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.72;
    this.live = gainNode(ctx, 1);
    const ceiling = shaperNode(
      ctx,
      shaperCurve((x) => Math.tanh(x * 1.25) / Math.tanh(1.25)),
    );
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.ratio.value = 16;
    limiter.knee.value = 3;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.09;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.ratio.value = 2.4;
    glue.knee.value = 10;
    glue.attack.value = 0.018;
    glue.release.value = 0.18;
    this.#volume = gainNode(ctx, 0.8);
    this.#low = filterNode(ctx, 'lowshelf', 130);
    this.#mid = filterNode(ctx, 'peaking', 950, 0.6);
    this.#high = filterNode(ctx, 'highshelf', 5200);
    this.#driveDry = gainNode(ctx, 1);
    this.#drivePush = gainNode(ctx, 1);
    const driveWet = gainNode(ctx, 0);
    this.#drive = new SidePath(this.#high, driveWet, this.#drivePush);
    const tape = shaperNode(
      ctx,
      shaperCurve((x) => Math.tanh(x * 2.2 + 0.12) - Math.tanh(0.12)),
      '2x',
    );
    const unDc = filterNode(ctx, 'highpass', 24, 0.5);
    this.#low.connect(this.#mid).connect(this.#high);
    this.#high.connect(this.#driveDry).connect(unDc);
    this.#drivePush.connect(tape).connect(driveWet).connect(unDc);
    unDc
      .connect(glue)
      .connect(this.#volume)
      .connect(limiter)
      .connect(ceiling)
      .connect(this.live)
      .connect(this.output);
    this.output.connect(this.analyser);
    this.output.connect(ctx.destination);
    const master = this.#low;

    this.#pump = gainNode(ctx, 1);
    this.#pump.connect(master);

    // Insert effects of the music bus.
    this.#musicFilter = filterNode(ctx, 'lowpass', 18000, 0.6);
    this.#bassFilter = filterNode(ctx, 'lowpass', 18000, 0.6);
    this.#bassFilter.connect(this.#pump);
    this.#crushDry = gainNode(ctx, 1);
    const crushWet = gainNode(ctx, 0);
    const afterCrush = gainNode(ctx, 1);
    const steps = 9;
    const crusher = shaperNode(
      ctx,
      shaperCurve((x) => Math.round(x * steps) / steps, 4097),
    );
    this.#musicFilter.connect(this.#crushDry).connect(afterCrush);
    crusher.connect(crushWet).connect(afterCrush);
    this.#crush = new SidePath(this.#musicFilter, crushWet, crusher);

    const wow = ctx.createDelay(0.1);
    wow.delayTime.value = 0.012;
    this.#wowDepth = gainNode(ctx, 0);
    this.#flutterDepth = gainNode(ctx, 0);
    lowOscillator(ctx, 0.47).connect(this.#wowDepth).connect(wow.delayTime);
    lowOscillator(ctx, 6.3).connect(this.#flutterDepth).connect(wow.delayTime);

    afterCrush.connect(wow);
    const chorusIn = gainNode(ctx, 1);
    const chorusWet = gainNode(ctx, 0);
    this.#chorus = new SidePath(afterCrush, chorusWet, chorusIn);
    const merger = ctx.createChannelMerger(2);
    for (const [side, rate, base] of [
      [0, 0.61, 0.016],
      [1, 0.83, 0.021],
    ] as const) {
      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = base;
      lowOscillator(ctx, rate).connect(gainNode(ctx, 0.0032)).connect(delay.delayTime);
      chorusIn.connect(delay);
      delay.connect(merger, 0, side);
    }
    merger.connect(chorusWet).connect(wow);

    // Width as a mid/side matrix.
    const splitter = ctx.createChannelSplitter(2);
    const joined = ctx.createChannelMerger(2);
    this.#direct = [gainNode(ctx, 1), gainNode(ctx, 1)];
    this.#cross = [gainNode(ctx, 0), gainNode(ctx, 0)];
    const stereo = gainNode(ctx, 1);
    stereo.channelCount = 2;
    stereo.channelCountMode = 'explicit';
    wow.connect(stereo).connect(splitter);
    for (const side of [0, 1] as const) {
      splitter.connect(this.#direct[side] as GainNode, side);
      splitter.connect(this.#cross[side] as GainNode, side);
      this.#direct[side]?.connect(joined, 0, side);
      this.#cross[side]?.connect(joined, 0, 1 - side);
    }
    joined.connect(this.#pump);

    // Reverb. The convolver itself arrives with the first impulse response.
    this.#reverbSend = gainNode(ctx, 1);
    this.#reverbReturn = gainNode(ctx, 0);
    this.#reverbReturn.connect(filterNode(ctx, 'highpass', 210, 0.5)).connect(this.#pump);

    // Ping-pong echo.
    const delayInput = filterNode(ctx, 'bandpass', 1300, 0.35);
    this.#delays = [ctx.createDelay(3), ctx.createDelay(3)];
    this.#delayFeedback = gainNode(ctx, 0.4);
    this.#delayReturn = gainNode(ctx, 0);
    const [first, second] = this.#delays as [DelayNode, DelayNode];
    const echo = ctx.createChannelMerger(2);
    delayInput
      .connect(first)
      .connect(second)
      .connect(filterNode(ctx, 'lowpass', 3600, 0.4))
      .connect(this.#delayFeedback)
      .connect(first);
    first.connect(echo, 0, 0);
    second.connect(echo, 0, 1);
    echo.connect(this.#delayReturn).connect(this.#pump);
    this.#delayReturn.connect(gainNode(ctx, 0.25)).connect(this.#reverbSend);

    const busOf: Record<ChannelId, AudioNode> = {
      drums: master,
      perc: master,
      bass: this.#bassFilter,
      chords: this.#musicFilter,
      pad: this.#musicFilter,
      arp: this.#musicFilter,
      lead: this.#musicFilter,
      // Rain does not need a compressor, and it goes on while the desk is unplugged.
      atmos: this.output,
    };
    this.strips = Object.fromEntries(
      CHANNELS.map((id) => [id, new Strip(ctx, busOf[id], this.#reverbSend, delayInput)]),
    ) as Record<ChannelId, Strip>;
    this.effects = gainNode(ctx, 1);
    this.effects.connect(this.#pump);
    this.effects.connect(gainNode(ctx, 0.5)).connect(this.#reverbSend);
  }

  set(state: MixerState, time: number): void {
    this.strips.atmos.set(state.strips.atmos, time);
    if (this.#asleep) {
      this.#missed = state;
      return;
    }
    for (const id of CHANNELS) if (id !== 'atmos') this.strips[id].set(state.strips[id], time);
    this.#crush.set(state.crush * 0.8, time);
    glideTo(this.#crushDry.gain, 1 - state.crush * 0.8, time);
    this.#chorus.set(state.chorus * 0.7, time);
    glideTo(this.#wowDepth.gain, state.wow * 0.0026, time);
    glideTo(this.#flutterDepth.gain, state.wow * 0.00012, time);
    for (const node of this.#direct) glideTo(node.gain, (1 + state.width) / 2, time);
    for (const node of this.#cross) glideTo(node.gain, (1 - state.width) / 2, time);
    glideTo(this.#reverbReturn.gain, state.reverb, time);
    glideTo(this.#delayReturn.gain, state.delay, time);
    glideTo(this.#delayFeedback.gain, Math.min(state.delayFeedback, 0.88), time);
    for (const node of this.#delays) glideTo(node.delayTime, Math.min(state.delaySeconds, 2.9), time, 0.05);
    glideTo(this.#low.gain, state.low, time);
    glideTo(this.#mid.gain, state.mid, time);
    glideTo(this.#high.gain, state.high, time);
    glideTo(this.#driveDry.gain, 1 - state.drive * 0.75, time);
    glideTo(this.#drivePush.gain, 0.6 + state.drive * 1.8, time);
    this.#drive.set(state.drive * 0.62, time);
    glideTo(this.#volume.gain, state.volume, time);
  }

  get asleep(): boolean {
    return this.#asleep;
  }

  /** Unplug the synthesised side. The browser skips nodes that lead nowhere. */
  sleep(): void {
    if (this.#asleep) return;
    this.#asleep = true;
    this.live.disconnect();
  }

  wake(): void {
    if (!this.#asleep) return;
    this.#asleep = false;
    this.live.connect(this.output);
    if (this.#missed) this.set(this.#missed, this.#ctx.currentTime);
    this.#missed = null;
  }

  /** Load a room and crossfade into it. */
  async setRoom(size: number): Promise<void> {
    const request = ++this.#roomRequest;
    // While a knob is turning, wait for it to come to rest. Convolvers are expensive to set up.
    if (this.#reverb) await new Promise((resolve) => setTimeout(resolve, ROOM_DELAY_MS));
    if (request !== this.#roomRequest) return;
    const buffer = await this.#bank.impulse(size, this.#ctx.sampleRate);
    if (buffer === this.#roomBuffer) return;
    this.#roomBuffer = buffer;
    const now = this.#ctx.currentTime;
    const old = this.#reverb;
    const node = this.#ctx.createConvolver();
    node.normalize = false;
    node.buffer = buffer;
    const gain = gainNode(this.#ctx, old ? 0 : 1);
    this.#reverbSend.connect(node).connect(gain).connect(this.#reverbReturn);
    this.#reverb = { node, gain };
    if (!old) return;
    gain.gain.setTargetAtTime(1, now, 0.15);
    old.gain.gain.setTargetAtTime(0, now, 0.15);
    setTimeout(() => {
      this.#reverbSend.disconnect(old.node);
      old.node.disconnect();
      old.gain.disconnect();
    }, 1200);
  }

  /** Move the music filter. `opening` runs from 0 to 1. */
  filter(opening: number, time: number): void {
    const hz = 240 * 2 ** (opening * 6.4);
    glideTo(this.#musicFilter.frequency, hz, time, 0.05);
    glideTo(this.#bassFilter.frequency, Math.max(hz, 700), time, 0.05);
  }

  /** The kick pushes everything else down for a moment. */
  duck(depth: number, time: number, recovery: number): void {
    if (depth < 0.01) return;
    const { gain } = this.#pump;
    gain.setTargetAtTime(1 - depth, time, 0.004);
    gain.setTargetAtTime(1, time + 0.045, recovery);
  }
}
