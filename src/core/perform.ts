import { CHIP_PATCH, type PatchId } from '../catalog/patches';
import { locate, SECTION_PROFILES, type SongPosition } from './arrangement';
import { DRUM_VOICES, channelOfVoice, type DrumVoice, type MelodicChannel } from './channels';
import { DICE, type Song } from './compose';
import { resolveHarmony, type Harmony } from './harmony';
import { clamp, clamp01, lerp, mod, ramp } from './math';
import type { Macros } from './macros';
import { STEPS_PER_BAR, type NoteCell } from './notation';
import type { Session } from './session';
import { degreeToMidi } from './theory';

/*
 * The performer. Given a song, the macros and a position it says exactly what happens in one
 * sixteenth step. It knows nothing about audio: the live player, the WAV renderer, the MIDI export,
 * the pictures and the tests all read the same events.
 *
 * Times and lengths are in steps, so tempo stays a concern of the caller.
 */

export interface NoteEvent {
  channel: MelodicChannel;
  patch: PatchId;
  midi: number;
  /** Delay after the start of the step. */
  at: number;
  length: number;
  velocity: number;
  /** Notes for instruments that fake chords by cycling quickly. */
  cycle?: readonly number[];
}

export interface DrumEvent {
  voice: DrumVoice;
  at: number;
  velocity: number;
  /** Semitones, used for rolls that climb and for tuned toms. */
  pitch: number;
  /** MIDI root for kits with a tuned kick. */
  root: number;
  /** True when Retro hands this hit to the console kit. */
  chip: boolean;
}

export interface TransitionEvent {
  kind: 'riser' | 'impact' | 'fall';
  at: number;
  length: number;
  velocity: number;
}

export interface StepEvents {
  position: SongPosition;
  step: number;
  notes: NoteEvent[];
  drums: DrumEvent[];
  transitions: TransitionEvent[];
  /** Opening of the music filter, 0-1. */
  filter: number;
  kick: boolean;
  /** Index into the current progression. */
  chord: number;
  harmony: Harmony;
  transpose: number;
}

export interface Performance {
  song: Song;
  macros: Macros;
  /** Share of a step that every second sixteenth is late. */
  swing: number;
  shape: Session['shape'];
}

export function createPerformance(song: Song, session: Session): Performance {
  const { groove } = session.macros;
  const base = session.overrides.swing;
  const swing = base ?? song.genre.swing * (0.6 + groove * 1.1) + Math.max(0, groove - 0.6) * 0.25;
  return { song, macros: session.macros, swing: clamp(swing, 0, 0.5), shape: session.shape };
}

interface StepContext extends Performance {
  position: SongPosition;
  step: number;
  /** Progress through the section, 0-1. */
  progress: number;
  harmony: Harmony;
  chord: number;
  transpose: number;
  out: StepEvents;
  /** Hard stop on the last beat before something big. */
  stop: boolean;
  lastBar: boolean;
  /** Fixed random number for this bar, step and purpose. */
  dice: (salt: number) => number;
  /** Small timing error, larger with Groove. */
  loose: (salt: number) => number;
}

/**
 * `resume` marks the first step after starting somewhere in the middle. Pads that should already be
 * sounding then join in.
 */
export function performStep(
  performance: Performance,
  songBar: number,
  step: number,
  resume = false,
): StepEvents {
  const { song, macros, swing } = performance;
  const position = locate(song.sections, songBar);
  const { section, bar } = position;
  const part = section.kind === 'build' || section.kind === 'break' || section.kind === 'bridge' ? 1 : 0;
  const harmony = resolveHarmony(song, macros.euphoria, macros.complexity, part);
  const chord = mod(Math.floor(bar / song.barsPerChord), harmony.progression.length);
  const profile = SECTION_PROFILES[section.kind];
  const progress = (bar + step / STEPS_PER_BAR) / section.bars;
  const lastBar = bar === section.bars - 1;
  const driving = song.genre.feel === 'driving';

  const out: StepEvents = {
    position,
    step,
    notes: [],
    drums: [],
    transitions: [],
    filter: lerp(profile.filter[0], profile.filter[1], progress),
    kick: false,
    chord,
    harmony,
    transpose: liftOf(song, position.index, macros.euphoria),
  };
  const dice = (salt: number): number => song.dice[(songBar * 37 + step * 11 + salt * 53) % DICE] as number;
  const late = step % 2 ? swing : 0;
  const context: StepContext = {
    ...performance,
    position,
    step,
    progress,
    harmony,
    chord,
    transpose: out.transpose,
    out,
    lastBar,
    stop: driving && lastBar && step >= 12 && (section.kind === 'build' || section.kind === 'verse'),
    dice,
    loose: (salt) => late + dice(salt) * (0.01 + macros.groove * 0.11),
  };

  playDrums(context);
  playTransitions(context);
  playBass(context);
  playChords(context);
  playPad(context, resume);
  playArp(context);
  playLead(context);
  out.kick = out.drums.some((hit) => hit.voice === 'kick');
  return out;
}

/** Every event of a whole song, for export. */
export function* performSong(performance: Performance): Generator<StepEvents & { songStep: number }> {
  const steps = performance.song.bars * STEPS_PER_BAR;
  for (let songStep = 0; songStep < steps; songStep++) {
    const bar = Math.floor(songStep / STEPS_PER_BAR);
    yield { ...performStep(performance, bar, songStep % STEPS_PER_BAR), songStep };
  }
}

function liftOf(song: Song, sectionIndex: number, euphoria: number): number {
  if (!song.keyLift || euphoria < 0.72) return 0;
  const drops = song.sections.flatMap((section, i) => (section.kind === 'drop' ? [i] : []));
  const last = drops.at(-1);
  return drops.length > 1 && last !== undefined && sectionIndex >= last ? 2 : 0;
}

const rests = (c: StepContext, channel: keyof typeof SECTION_PROFILES.drop.levels): boolean =>
  c.position.section.rests?.includes(channel) ?? false;

const levelOf = (c: StepContext, channel: keyof typeof SECTION_PROFILES.drop.levels): number =>
  rests(c, channel) ? 0 : SECTION_PROFILES[c.position.section.kind].levels[channel];

const densityOf = (c: StepContext, channel: MelodicChannel): number =>
  clamp01(c.macros.complexity + c.shape[channel].density * 0.6);

/* Drums --------------------------------------------------------------------------------------- */

/** Energy a voice needs before it joins in. */
const ENTRY: Record<DrumVoice, number> = {
  kick: 0.1,
  snare: 0.12,
  clap: 0.16,
  rim: 0.12,
  hat: 0.08,
  open: 0.3,
  ride: 0.28,
  crash: 0.3,
  tom: 0.24,
  shaker: 0.14,
  conga: 0.2,
  bongo: 0.24,
  cowbell: 0.36,
};

/** Genres that float keep their drums away until the listener really asks for them. */
const FLOATING_ENTRY = 0.34;

const BACKBEAT: ReadonlySet<DrumVoice> = new Set(['snare', 'clap']);

function playDrums(c: StepContext): void {
  const { song, macros, step, position, progress } = c;
  const { kind } = position.section;
  const { energy, complexity } = macros;
  const { feel } = song.genre;
  const entryShift = feel === 'floating' ? FLOATING_ENTRY : 0;
  const songStep = position.bar * STEPS_PER_BAR + step;
  const fill = fillAt(c);
  const chipShare = ramp(macros.retro, 0.55, 0.85);

  const play = (voice: DrumVoice, velocity: number, at = 0, pitch = 0): void => {
    const level = levelOf(c, channelOfVoice(voice));
    if (level <= 0 || velocity <= 0.01) return;
    const accent = 1 - 0.16 * c.dice(3 + voice.length);
    c.out.drums.push({
      voice,
      at: at + (voice === 'kick' ? 0 : c.loose(voice.length)),
      velocity: velocity * level * (voice === 'kick' ? 1 : accent),
      pitch,
      root: bassNote(c, harmonyRoot(c), 31),
      chip: c.dice(voice.charCodeAt(0)) < chipShare,
    });
  };

  const silentKick =
    (kind === 'intro' && progress < 0.5) ||
    (kind === 'build' && (progress >= 0.5 || (feel !== 'driving' && c.lastBar))) ||
    (kind === 'outro' && progress > 0.75) ||
    c.stop ||
    fill === 'dropout';
  const silentBackbeat = kind === 'intro' || kind === 'build' || kind === 'outro' || c.stop || fill !== null;

  const layers = [song.drums, kind === 'drop' && energy > 0.56 ? song.lift : null];
  for (const patterns of layers) {
    if (!patterns) continue;
    for (const voice of DRUM_VOICES) {
      const pattern = patterns[voice];
      const hit = pattern?.[songStep % pattern.length];
      if (!hit || energy < ENTRY[voice] + entryShift) continue;
      if (hit.threshold > complexity) continue;
      if (voice === 'kick' && silentKick) continue;
      if (BACKBEAT.has(voice) && silentBackbeat) continue;
      if (c.stop && channelOfVoice(voice) === 'drums') continue;
      if (fill === 'dropout' && voice !== 'hat') continue;
      // Ghost notes of the backbeat belong to busy playing.
      if (BACKBEAT.has(voice) && hit.velocity < 0.4 && complexity < 0.25) continue;
      const force = voice === 'kick' ? 0.74 + energy * 0.26 : 0.58 + energy * 0.42;
      const rolls = complexity > 0.22 ? hit.ratchet : 1;
      for (let i = 0; i < rolls; i++) {
        play(voice, hit.velocity * force * (1 - 0.1 * i), i / rolls);
      }
    }
  }

  if (fill === 'snare') play('snare', (0.3 + 0.12 * (step - 11)) * (0.6 + energy * 0.4));
  if (fill === 'tom') play('tom', 0.55 + 0.1 * (step - 11), 0, [7, 4, 0, -4][step - 12] ?? 0);
  if (fill === 'soft' && step >= 14) play(step === 14 ? 'rim' : 'snare', 0.3);
  if (fill === 'roll') {
    const count = step >= 14 ? 2 : 1;
    for (let i = 0; i < count; i++) play('snare', 0.34 + 0.1 * (step - 11), i / count, (step - 12) * 0.7);
  }

  if (kind === 'build' && feel === 'driving' && energy > 0.18 && !c.stop) {
    const every = progress < 0.5 ? 4 : progress < 0.75 ? 2 : 1;
    if (step % every === 0) play('snare', 0.14 + 0.44 * progress, 0, progress * 5);
  }

  if (step === 0 && position.bar === 0 && energy > ENTRY.crash + entryShift) {
    if (kind === 'drop') play('crash', 0.5 + energy * 0.3);
    else if (kind === 'verse' || kind === 'bridge') play('crash', 0.22 + energy * 0.18);
  }
}

type Fill = 'snare' | 'tom' | 'roll' | 'dropout' | 'soft' | null;

/** The last beat of every eight-bar phrase turns the corner. */
function fillAt(c: StepContext): Fill {
  const { kind } = c.position.section;
  const phraseEnd = c.lastBar || c.position.bar % 8 === 7;
  if (!phraseEnd || c.step < 12 || (kind !== 'drop' && kind !== 'bridge' && kind !== 'verse')) return null;
  if (c.stop || c.macros.complexity < 0.18 || c.song.genre.feel === 'floating') return null;
  const choice = c.song.dice[(c.position.section.start + c.position.bar) % DICE] as number;
  if (c.song.genre.feel === 'laidback') return choice < 0.55 ? 'soft' : null;
  if (choice < 0.3) return 'snare';
  if (choice < 0.55) return 'tom';
  if (choice < 0.8) return 'roll';
  return 'dropout';
}

function playTransitions(c: StepContext): void {
  const { section, bar, index } = c.position;
  if (c.song.genre.feel === 'floating' || c.step !== 0) return;
  const soft = c.song.genre.feel === 'laidback' ? 0.4 : 1;
  const strength = soft * (0.35 + c.macros.energy * 0.65);
  const next = c.song.sections[index + 1]?.kind;
  const riseBars = Math.min(section.bars, section.kind === 'build' ? 4 : 1);
  if (next === 'drop' && section.kind !== 'drop' && bar === section.bars - riseBars) {
    c.out.transitions.push({
      kind: 'riser',
      at: 0,
      length: riseBars * STEPS_PER_BAR - 1,
      velocity: strength,
    });
  }
  if (section.kind === 'drop' && bar === 0) {
    c.out.transitions.push({ kind: 'impact', at: 0, length: 24, velocity: strength });
  }
  if (section.kind === 'break' && bar === 0) {
    c.out.transitions.push({ kind: 'fall', at: 0, length: 32, velocity: strength * 0.7 });
  }
}

/* Pitched parts ------------------------------------------------------------------------------- */

interface Note {
  midi: number;
  length: number;
  velocity: number;
  at?: number;
  cycle?: readonly number[];
}

/**
 * Send a note to its instrument. Retro crossfades into the matching console sound, unless the
 * listener picked the instrument by hand.
 */
function emit(c: StepContext, channel: MelodicChannel, note: Note): void {
  const patch = c.song.instruments[channel];
  const chipPatch = CHIP_PATCH[channel];
  const shift = c.transpose + c.shape[channel].octave * 12;
  const event = {
    channel,
    midi: note.midi + shift,
    at: note.at ?? 0,
    length: note.length,
    ...(note.cycle && { cycle: note.cycle.map((midi) => midi + shift) }),
  };
  const fixed = c.song.pinned.has(channel) || patch === chipPatch;
  const modern = fixed ? 1 : 1 - ramp(c.macros.retro, 0.35, 0.8);
  const chip = fixed ? 0 : ramp(c.macros.retro, 0.25, 0.7);
  if (modern > 0.04) c.out.notes.push({ ...event, patch, velocity: note.velocity * modern });
  if (chip > 0.04) c.out.notes.push({ ...event, patch: chipPatch, velocity: note.velocity * chip });
}

const harmonyRoot = (c: StepContext): number => c.harmony.progression[c.chord] as number;

/** MIDI note of a scale degree, folded into the octave that starts at `floor`. */
function bassNote(c: StepContext, degree: number, floor: number): number {
  return floor + mod(degreeToMidi(c.song.base, c.harmony.scale, degree) - floor, 12);
}

/** Bass sounds that live an octave below the others. */
const LOW_BASS: ReadonlySet<PatchId> = new Set([
  'bass-808',
  'sub-bass',
  'wobble-bass',
  'growl-bass',
  'log-drum',
]);

function playBass(c: StepContext): void {
  const level = levelOf(c, 'bass');
  const { song, step, position } = c;
  if (level <= 0 || c.stop) return;
  const cell = cellAt(song.bass, position.bar, step);
  if (!cell || cell.threshold > densityOf(c, 'bass')) return;

  const floor = LOW_BASS.has(song.instruments.bass) ? 29 : 33;
  const root = harmonyRoot(c);
  const nextChord = c.harmony.progression[
    mod(Math.floor((position.bar + 1) / song.barsPerChord), c.harmony.progression.length)
  ] as number;
  const rootNote = bassNote(c, root, floor);
  const above = (offset: number): number =>
    rootNote +
    mod(degreeToMidi(0, c.harmony.scale, root + offset) - degreeToMidi(0, c.harmony.scale, root), 12);
  const pitch: Record<NoteCell['tone'], () => number> = {
    root: () => rootNote,
    octave: () => rootNote + 12,
    third: () => above(2),
    fifth: () => above(4),
    seventh: () => above(6),
    lowFifth: () => above(4) - 12,
    approach: () => bassNote(c, nextChord - 1, floor),
  };
  emit(c, 'bass', {
    midi: pitch[cell.tone](),
    length: cell.length * (cell.held ? 0.94 : 0.84),
    velocity: level * (step % 4 === 0 ? 0.96 : 0.84) * (1 - 0.08 * c.dice(21)),
    at: c.loose(21) * (step % 4 === 0 ? 0.3 : 1),
  });
}

function cellAt(pattern: Song['bass'], bar: number, step: number): NoteCell | undefined {
  const patternStep = (bar * STEPS_PER_BAR + step) % pattern.steps;
  return pattern.cells.find((cell) => cell.step === patternStep);
}

function playChords(c: StepContext): void {
  const level = levelOf(c, 'chords');
  const { song, step, position, macros } = c;
  const { kind } = position.section;
  if (level <= 0 || c.stop || (kind === 'intro' && c.progress < 0.5)) return;
  const cell = cellAt(song.chords, position.bar, step);
  if (!cell || cell.threshold > densityOf(c, 'chords')) return;
  // Quiet moments only keep the first chord of the bar.
  const sparse = kind === 'break' || kind === 'outro' || macros.energy < 0.14;
  const first = song.chords.cells.find((x) => x.threshold === 0);
  if (sparse && cell !== first) return;

  const notes = c.harmony.voicings[c.chord] as readonly number[];
  const velocity = level * (step % 4 === 0 ? 0.92 : 0.84) * (1 - 0.1 * c.dice(31));
  const length = cell.held ? cell.length * 0.95 : 1.4;
  const strum = (song.genre.strum ?? 0) * (0.5 + macros.groove);
  notes.forEach((midi, i) => {
    emitChordTone(c, 'chords', { midi, length, velocity, at: c.loose(31) + i * strum }, i, notes);
  });
}

/** Console chords are one voice racing through the notes, so only the first note may speak. */
function emitChordTone(
  c: StepContext,
  channel: MelodicChannel,
  note: Note,
  index: number,
  chord: readonly number[],
): void {
  const before = c.out.notes.length;
  emit(c, channel, { ...note, cycle: chord });
  if (index === 0) return;
  for (let i = c.out.notes.length - 1; i >= before; i--) {
    if (c.out.notes[i]?.patch === 'chip-chord') c.out.notes.splice(i, 1);
  }
}

function playPad(c: StepContext, resume: boolean): void {
  const level = levelOf(c, 'pad');
  const { song, step, position } = c;
  const barOfChord = position.bar % song.barsPerChord;
  if (level <= 0 || (!resume && (step !== 0 || barOfChord !== 0))) return;
  const bars = Math.min(song.barsPerChord - barOfChord, position.section.bars - position.bar);
  const length = (bars * STEPS_PER_BAR - step) * 0.98;
  const notes = c.harmony.voicings[c.chord] as readonly number[];
  for (const midi of notes) emit(c, 'pad', { midi, length, velocity: level * 0.9 });
  // Without a bass the pad carries the root, otherwise the chord would hang in the air.
  if (levelOf(c, 'bass') === 0) {
    emit(c, 'pad', { midi: bassNote(c, harmonyRoot(c), 41), length, velocity: level * 0.7 });
  }
}

function playArp(c: StepContext): void {
  const level = levelOf(c, 'arp');
  const { song, step, position, macros } = c;
  const { arp } = song;
  if (level <= 0 || c.stop || step % arp.rate !== 0) return;
  const density = song.genre.arp.density * (0.45 + densityOf(c, 'arp') * 1.1) * (0.75 + macros.energy * 0.4);
  if ((arp.gate[step] as number) > density) return;

  const notes = c.harmony.triads[c.chord] as readonly number[];
  const position16 = position.bar * STEPS_PER_BAR + step;
  const index = arp.order[(position16 / arp.rate) % arp.order.length] as number;
  const midi = (notes[index % notes.length] as number) + 12 * (Math.floor(index / notes.length) + arp.octave);
  const midGain = position.section.kind === 'drop' ? 0.85 : 1;
  emit(c, 'arp', {
    midi,
    length: arp.rate * 0.78,
    velocity: level * midGain * (step % 4 === 0 ? 0.95 : 0.74) * (1 - 0.16 * c.dice(41)),
    at: c.loose(41),
  });
}

function playLead(c: StepContext): void {
  const level = levelOf(c, 'lead');
  const { song, step, position, macros } = c;
  if (level <= 0 || macros.energy < 0.05) return;
  const gentle = position.section.kind === 'break' || song.genre.feel === 'floating';
  const detail = densityOf(c, 'lead') * (gentle ? 0.4 : 1);
  const harmony = resolveHarmony(song, macros.euphoria, detail, harmonyPart(c));
  const bar = harmony.melody[position.bar % harmony.melody.length] as Harmony['melody'][number];
  const note = bar.find((n) => n.step === step);
  if (!note) return;

  const midi = degreeToMidi(song.base, c.harmony.scale, note.degree) + 12;
  const length = Math.min(note.length, song.genre.feel === 'driving' ? 8 : 12) * 0.93;
  const velocity = level * (step % 4 === 0 ? 0.95 : 0.85) * (1 - 0.1 * c.dice(51));
  const at = c.loose(51);
  emit(c, 'lead', { midi, length, velocity, at });
  const euphoric = position.section.kind === 'drop' && macros.energy > 0.66 && c.progress >= 0.5;
  if (euphoric && song.genre.feel === 'driving' && midi < 84) {
    emit(c, 'lead', { midi: midi + 12, length, velocity: velocity * 0.38, at });
  }
}

const harmonyPart = (c: StepContext): 0 | 1 => {
  const { kind } = c.position.section;
  return kind === 'build' || kind === 'break' || kind === 'bridge' ? 1 : 0;
};
