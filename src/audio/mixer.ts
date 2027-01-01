import { CHANNELS, type ChannelId } from '../core/channels';
import { filterNode, gainNode, glideTo, lowOscillator, shaperCurve, shaperNode } from './nodes';
import type { SoundBank } from './sound-bank';

/** One channel of the desk: drive, fader, pan, and sends after the fader. */
class Strip {
  readonly input: GainNode;
  readonly meter: AnalyserNode;
  #clean: GainNode;
  #push: GainNode;
  #dirty: GainNode;
  #fader: GainNode;
  #pan: StereoPannerNode;
  #reverb: GainNode;
  #delay: GainNode;

  constructor(ctx: BaseAudioContext, bus: AudioNode, reverb: AudioNode, delay: AudioNode) {
    this.input = gainNode(ctx, 1);
    this.#clean = gainNode(ctx, 1);
    this.#push = gainNode(ctx, 1);
    this.#dirty = gainNode(ctx, 0);
    this.#fader = gainNode(ctx, 0);
    this.#pan = ctx.createStereoPanner();
    this.#reverb = gainNode(ctx, 0);
    this.#delay = gainNode(ctx, 0);
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 512;
    const shaper = shaperNode(
      ctx,
      shaperCurve((x) => Math.tanh(x * 3)),
    );
    this.input.connect(this.#clean).connect(this.#fader);
    this.input.connect(this.#push).connect(shaper).connect(this.#dirty).connect(this.#fader);
    this.#fader.connect(this.#pan).connect(bus);
    this.#pan.connect(this.#reverb).connect(reverb);
    this.#pan.connect(this.#delay).connect(delay);
    this.#pan.connect(this.meter);
  }

  set(state: StripState, time: number): void {
    glideTo(this.#fader.gain, state.level, time);
    glideTo(this.#pan.pan, state.pan, time);
    glideTo(this.#reverb.gain, state.reverb, time);
    glideTo(this.#delay.gain, state.delay, time);
    glideTo(this.#clean.gain, 1 - state.drive, time);
    glideTo(this.#push.gain, 1 + state.drive * 7, time);
    glideTo(this.#dirty.gain, state.drive * 0.55, time);
  }
}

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
 *   chords … lead ─ filter ─ crush ─ chorus ─ wow ─ width ─ pump ─┼─ EQ ─ drive ─ glue ─ volume ─ limiter ─ out
 *   reverb, echo returns ───────────────────────── pump ─────┤
 *   atmosphere ──────────────────────────────────────────────┘
 */
export class Mixer {
  readonly strips: Record<ChannelId, Strip>;
  readonly analyser: AnalyserNode;
  readonly output: GainNode;
  /** Input for risers and impacts. */
  readonly effects: GainNode;

  #ctx: BaseAudioContext;
  #bank: SoundBank;
  #musicFilter: BiquadFilterNode;
  #bassFilter: BiquadFilterNode;
  #pump: GainNode;
  #crushDry: GainNode;
  #crushWet: GainNode;
  #chorusWet: GainNode;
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
  #driveWet: GainNode;
  #volume: GainNode;

  constructor(ctx: BaseAudioContext, bank: SoundBank) {
    this.#ctx = ctx;
    this.#bank = bank;

    // Master, back to front.
    this.output = gainNode(ctx, 1);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.72;
    const ceiling = shaperNode(
      ctx,
      shaperCurve((x) => Math.tanh(x * 1.25) / Math.tanh(1.25)),
      '2x',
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
    this.#driveWet = gainNode(ctx, 0);
    const tape = shaperNode(
      ctx,
      shaperCurve((x) => Math.tanh(x * 2.2 + 0.12) - Math.tanh(0.12)),
      '2x',
    );
    const unDc = filterNode(ctx, 'highpass', 24, 0.5);
    this.#low.connect(this.#mid).connect(this.#high);
    this.#high.connect(this.#driveDry).connect(unDc);
    this.#high.connect(this.#drivePush).connect(tape).connect(this.#driveWet).connect(unDc);
    unDc.connect(glue).connect(this.#volume).connect(limiter).connect(ceiling).connect(this.output);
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
    this.#crushWet = gainNode(ctx, 0);
    const afterCrush = gainNode(ctx, 1);
    const steps = 9;
    const crusher = shaperNode(
      ctx,
      shaperCurve((x) => Math.round(x * steps) / steps, 4097),
    );
    this.#musicFilter.connect(this.#crushDry).connect(afterCrush);
    this.#musicFilter.connect(crusher).connect(this.#crushWet).connect(afterCrush);

    const wow = ctx.createDelay(0.1);
    wow.delayTime.value = 0.012;
    this.#wowDepth = gainNode(ctx, 0);
    this.#flutterDepth = gainNode(ctx, 0);
    lowOscillator(ctx, 0.47).connect(this.#wowDepth).connect(wow.delayTime);
    lowOscillator(ctx, 6.3).connect(this.#flutterDepth).connect(wow.delayTime);

    afterCrush.connect(wow);
    this.#chorusWet = gainNode(ctx, 0);
    const merger = ctx.createChannelMerger(2);
    for (const [side, rate, base] of [
      [0, 0.61, 0.016],
      [1, 0.83, 0.021],
    ] as const) {
      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = base;
      lowOscillator(ctx, rate).connect(gainNode(ctx, 0.0032)).connect(delay.delayTime);
      afterCrush.connect(delay);
      delay.connect(merger, 0, side);
    }
    merger.connect(this.#chorusWet).connect(wow);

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
      atmos: master,
    };
    this.strips = Object.fromEntries(
      CHANNELS.map((id) => [id, new Strip(ctx, busOf[id], this.#reverbSend, delayInput)]),
    ) as Record<ChannelId, Strip>;
    this.effects = gainNode(ctx, 1);
    this.effects.connect(this.#pump);
    this.effects.connect(gainNode(ctx, 0.5)).connect(this.#reverbSend);
  }

  set(state: MixerState, time: number): void {
    for (const id of CHANNELS) this.strips[id].set(state.strips[id], time);
    glideTo(this.#crushWet.gain, state.crush * 0.8, time);
    glideTo(this.#crushDry.gain, 1 - state.crush * 0.8, time);
    glideTo(this.#chorusWet.gain, state.chorus * 0.7, time);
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
    glideTo(this.#driveWet.gain, state.drive * 0.62, time);
    glideTo(this.#volume.gain, state.volume, time);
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
