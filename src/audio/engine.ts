import { KITS, type KitId } from '../catalog/kits';
import { CHIP_PATCH, PATCHES, type Patch, type PatchId } from '../catalog/patches';
import {
  channelOfVoice,
  DRUM_VOICES,
  MELODIC_CHANNELS,
  type DrumVoice,
  type MelodicChannel,
} from '../core/channels';
import type { Song } from '../core/compose';
import type { DrumEvent, NoteEvent, StepEvents, TransitionEvent } from '../core/perform';
import type { Session } from '../core/session';
import { AtmospherePlayer } from './atmosphere-player';
import { Mixer } from './mixer';
import { filterNode, gainNode } from './nodes';
import { brightnessOctaves, mixerState, pumpDepth } from './settings';
import type { SoundBank } from './sound-bank';
import { VoiceFactory } from './voices';

/** Balance inside the kit, and where each piece sits in the stereo picture. */
const DRUM_PLACES: Record<DrumVoice, readonly [level: number, pan: number]> = {
  kick: [0.95, 0],
  snare: [0.6, 0],
  clap: [0.5, 0.04],
  hat: [0.2, 0.12],
  open: [0.2, 0.14],
  ride: [0.15, -0.22],
  crash: [0.26, -0.12],
  tom: [0.58, 0.1],
  rim: [0.42, 0.2],
  shaker: [0.34, -0.3],
  conga: [0.48, 0.34],
  bongo: [0.44, -0.36],
  cowbell: [0.3, 0.26],
};

/** MIDI note the distorted kit's kick was rendered at. */
const TUNED_KICK_ROOT = 31;

/**
 * Turns step events into sound. Works on a live context and, for exports, on an offline one.
 */
export class Engine {
  readonly mixer: Mixer;
  #ctx: BaseAudioContext;
  #bank: SoundBank;
  #voices: VoiceFactory;
  #atmospheres: AtmospherePlayer;
  #session: Session | null = null;
  #kit: KitId = 'club';
  #lastNotes: Partial<Record<MelodicChannel, { midi: number; end: number }>> = {};
  #openHat: GainNode | null = null;
  /** One panner per drum, shared by all its hits. */
  #places: Record<DrumVoice, StereoPannerNode>;

  /** `epoch` is the moment of the performance at which this context starts counting. */
  constructor(ctx: BaseAudioContext, bank: SoundBank, epoch = 0) {
    this.#ctx = ctx;
    this.#bank = bank;
    this.mixer = new Mixer(ctx, bank);
    this.#voices = new VoiceFactory(ctx, bank, epoch);
    this.#places = Object.fromEntries(
      DRUM_VOICES.map((voice) => {
        const place = ctx.createStereoPanner();
        place.pan.value = DRUM_PLACES[voice][1];
        place.connect(this.mixer.strips[channelOfVoice(voice)].input);
        return [voice, place];
      }),
    ) as Record<DrumVoice, StereoPannerNode>;
    this.#atmospheres = new AtmospherePlayer(ctx, bank, this.mixer.strips.atmos.input);
  }

  /** Everything a song needs, rendered and ready. */
  static async prepare(bank: SoundBank, song: Song, session: Session): Promise<void> {
    const patches = new Set<PatchId>(MELODIC_CHANNELS.map((channel) => song.instruments[channel]));
    if (session.macros.retro > 0.2) for (const channel of MELODIC_CHANNELS) patches.add(CHIP_PATCH[channel]);
    await Promise.all([
      bank.preparePatches(patches),
      bank.prepareKit(song.kit),
      session.macros.retro > 0.4 ? bank.prepareKit('chip') : undefined,
    ]);
  }

  /**
   * Apply mixer, effects and atmosphere. Cheap enough to call on every knob movement. Large rooms take
   * a third of all computing time, so slow devices can limit them.
   */
  configure(session: Session, song: Song, largestRoom = 1): Promise<unknown> {
    this.#session = session;
    this.#kit = song.kit;
    const state = mixerState(session);
    this.mixer.set(state, this.#ctx.currentTime);
    return Promise.all([
      this.mixer.setRoom(Math.min(state.reverbSize, largestRoom)),
      this.#atmospheres.set(session.atmosphere),
    ]);
  }

  play(events: StepEvents, time: number, stepSeconds: number): void {
    const session = this.#session;
    if (!session) return;
    this.mixer.filter(events.filter, time);
    for (const hit of events.drums) this.#drum(hit, time + hit.at * stepSeconds);
    if (events.kick) this.mixer.duck(pumpDepth(session), time, Math.min(0.13, stepSeconds * 0.9));
    for (const note of events.notes) this.#note(note, time, stepSeconds, session);
    for (const transition of events.transitions) this.#transition(transition, time, stepSeconds);
  }

  #note(note: NoteEvent, time: number, stepSeconds: number, session: Session): void {
    const start = time + note.at * stepSeconds;
    const duration = note.length * stepSeconds;
    const patch: Patch = PATCHES[note.patch];
    const last = this.#lastNotes[note.channel];
    // Slides connect neighbouring notes, they never reach across a rest.
    const from = patch.glide && last && start - last.end < stepSeconds * 0.6 ? last.midi : undefined;
    if (patch.glide) this.#lastNotes[note.channel] = { midi: note.midi, end: start + duration };
    this.#voices.play({
      patch: note.patch,
      midi: note.midi,
      start,
      duration,
      velocity: note.velocity,
      shape: session.shape[note.channel],
      brightness: brightnessOctaves(session),
      stepSeconds,
      from,
      cycle: note.cycle,
      out: this.mixer.strips[note.channel].input,
    });
  }

  #drum(hit: DrumEvent, start: number): void {
    const kit = hit.chip ? 'chip' : this.#kit;
    const buffer = this.#bank.drum(kit, hit.voice) ?? this.#bank.drum(this.#kit, hit.voice);
    if (!buffer) return;
    const ctx = this.#ctx;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const tuned = hit.voice === 'kick' && 'tunedKick' in KITS[kit];
    const semitones = hit.pitch + (tuned ? hit.root - TUNED_KICK_ROOT : 0);
    source.playbackRate.value = 2 ** (semitones / 12);

    const amp = gainNode(ctx, DRUM_PLACES[hit.voice][0] * hit.velocity ** 1.15);
    source.connect(amp).connect(this.#places[hit.voice]);

    // A closed hat chokes the open one, because it is the same pair of cymbals.
    if (hit.voice === 'hat') this.#openHat?.gain.setTargetAtTime(0, start, 0.012);
    if (hit.voice === 'open') this.#openHat = amp;
    this.#voices.launch([source], amp, start, start + buffer.duration / source.playbackRate.value);
  }

  #transition(event: TransitionEvent, time: number, stepSeconds: number): void {
    const ctx = this.#ctx;
    const start = time + event.at * stepSeconds;
    const length = event.length * stepSeconds;
    const amp = ctx.createGain();
    amp.connect(this.mixer.effects);
    const noise = ctx.createBufferSource();
    noise.buffer = this.#voices.noise;
    noise.loop = true;
    const filter = filterNode(ctx, 'bandpass', 1000, 1.4);
    noise.connect(filter).connect(amp);
    const level = event.velocity;

    if (event.kind === 'riser') {
      filter.frequency.setValueAtTime(320, start);
      filter.frequency.exponentialRampToValueAtTime(8200, start + length);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(0.2 * level, start + length);
      amp.gain.setTargetAtTime(0, start + length, 0.02);
      this.#voices.launch([noise], amp, start, start + length + 0.15);
    } else if (event.kind === 'fall') {
      filter.frequency.setValueAtTime(7000, start);
      filter.frequency.exponentialRampToValueAtTime(260, start + length);
      amp.gain.setValueAtTime(0.16 * level, start);
      amp.gain.setTargetAtTime(0, start, length * 0.3);
      this.#voices.launch([noise], amp, start, start + length);
    } else {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2600, start);
      filter.Q.value = 0.5;
      const boom = ctx.createOscillator();
      boom.frequency.setValueAtTime(92, start);
      boom.frequency.exponentialRampToValueAtTime(34, start + 0.5);
      const boomLevel = gainNode(ctx, 2.6);
      boomLevel.gain.setTargetAtTime(0, start + 0.05, 0.3);
      boom.connect(boomLevel).connect(amp);
      amp.gain.setValueAtTime(0.13 * level, start);
      amp.gain.setTargetAtTime(0, start + 0.02, length * 0.18);
      this.#voices.launch([noise, boom], amp, start, start + length);
    }
  }

  /** Cut all notes, including planned ones. Reverb and echo fade on their own. */
  silence(): void {
    this.#voices.cutAll(this.#ctx.currentTime);
    this.#lastNotes = {};
    this.#openHat = null;
  }

  stopAtmospheres(): void {
    this.#atmospheres.stop();
  }
}
