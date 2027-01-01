import { BackgroundAudio } from '../audio/background';
import { Player, type PlayedStep } from '../audio/player';
import { resolveTempo, sessionFx } from '../audio/settings';
import type { AtmosphereId } from '../catalog/atmospheres';
import { GENRES, GENRE_IDS, type GenreId } from '../catalog/genres';
import { MOODS, MOOD_IDS, type Mood, type MoodId } from '../catalog/moods';
import { PALETTES, type PaletteId } from '../catalog/palettes';
import type { SceneId } from '../catalog/scenes';
import { SECTION_PROFILES, type SectionKind } from '../core/arrangement';
import type { ChannelId, MelodicChannel } from '../core/channels';
import { compose } from '../core/compose';
import type { FxSettings } from '../core/fx';
import { pickScale, resolveHarmony } from '../core/harmony';
import { MACROS, type MacroId, type Macros } from '../core/macros';
import { clamp01 } from '../core/math';
import { blendMacros, dragMacros, nearestMood, type FieldPoint } from '../core/mood-field';
import { createSeed, pick } from '../core/rng';
import { sanitizeSession } from '../core/sanitize';
import {
  createSession,
  LOCKED_OVERRIDES,
  neutralMix,
  neutralShape,
  type ChannelMix,
  type ChannelShape,
  type Ingredient,
  type LockId,
  type MasterSettings,
  type Overrides,
  type Session,
} from '../core/session';
import { KEY_NAMES, SCALES } from '../core/theory';
import { library, type OwnMood } from './library.svelte';
import { load, save } from './persist';
import { preferences } from './preferences.svelte';

const KEY = 'mood-synth:session';
const UNDO_LIMIT = 80;
/** Changes of the same kind within this time become one undo step. */
const UNDO_MERGE_MS = 900;
const TRAIL_LIMIT = 60;

const HAND_MADE: Record<Ingredient, readonly (keyof Overrides)[]> = {
  beat: ['drums'],
  bass: ['bassline'],
  chords: ['chordRhythm'],
  arp: ['arpStyle'],
  melody: [],
  harmony: ['progression', 'barsPerChord'],
  instruments: ['instruments'],
};

/** Where the music is, updated on every audible step. */
export interface Position {
  songBar: number;
  section: number;
  sectionBar: number;
  step: number;
  chord: number;
}

const START: Position = { songBar: 0, section: 0, sectionBar: 0, step: -1, chord: 0 };

function firstSession(): Session {
  const stored = sanitizeSession(load(KEY));
  if (stored) return stored;
  const mood: Mood = MOODS['night-drive'];
  return createSession({ genre: mood.genre, macros: mood.macros, mood: 'night-drive' });
}

/**
 * The one place that changes the music. The session is an immutable value: every action replaces
 * it, which makes undo, comparison and hand-over to the audio side trivial.
 */
class Studio {
  session = $state.raw<Session>(firstSession());
  playing = $state(false);
  loading = $state(false);
  error = $state<string | null>(null);
  position = $state.raw<Position>(START);
  /** Section that starts at the next bar line, if a jump is waiting. */
  pendingSection = $state<number | null>(null);

  readonly song = $derived(compose(this.session.seed, this.session.genre, this.session.overrides));
  readonly genre = $derived(GENRES[this.session.genre]);
  readonly tempo = $derived(resolveTempo(this.session));
  readonly fx = $derived(sessionFx(this.session));
  readonly scene = $derived<SceneId>(this.session.overrides.scene ?? this.genre.scene);
  readonly paletteId = $derived<PaletteId>(this.session.overrides.palette ?? this.genre.palette);
  readonly palette = $derived(PALETTES[this.paletteId]);
  readonly scaleId = $derived(pickScale(this.song, this.session.macros.euphoria));
  readonly keyName = $derived(`${KEY_NAMES[this.song.key]} ${SCALES[this.scaleId].name.toLowerCase()}`);
  readonly harmony = $derived(
    resolveHarmony(this.song, this.session.macros.euphoria, this.session.macros.complexity, 0),
  );
  /** Built-in moods plus the listener's own. */
  readonly moods = $derived<Record<string, Mood>>({
    ...MOODS,
    ...Object.fromEntries(library.moods.map((mood) => [mood.id, { ...mood, group: 'play' as const }])),
  });
  readonly currentMood = $derived(this.session.mood ? (this.moods[this.session.mood] ?? null) : null);
  readonly saved = $derived(library.isSaved(this.session));

  #past = $state.raw<Session[]>([]);
  #future = $state.raw<Session[]>([]);
  #trail = $state.raw<Session[]>([]);
  #lastEdit = { kind: '', at: 0 };
  #dragStart: { macros: Macros; session: Session } | null = null;

  readonly player = new Player(this.session, { onSongEnd: () => this.#continueWithNewSong() });
  #background = new BackgroundAudio({
    onPlay: () => void this.play(),
    onPause: () => this.stop(),
    onNext: () => this.newTrack(),
    onPrevious: () => this.previousTrack(),
  });

  get canUndo(): boolean {
    return this.#past.length > 0;
  }
  get canRedo(): boolean {
    return this.#future.length > 0;
  }
  get canGoBack(): boolean {
    return this.#trail.length > 0;
  }
  /** Tracks heard before this one, newest first. */
  get trail(): readonly Session[] {
    return [...this.#trail].reverse();
  }

  sectionName(kind: SectionKind): string {
    return this.genre.labels?.[kind] ?? SECTION_PROFILES[kind].name;
  }

  /* Transport ---------------------------------------------------------------------------------- */

  async play(): Promise<void> {
    if (this.playing) this.player.resume();
    if (this.playing || this.loading) return;
    this.loading = true;
    this.error = null;
    this.#background.start();
    try {
      await this.player.play();
      this.playing = true;
      this.#describe();
    } catch (error) {
      this.#background.stop();
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.loading = false;
    }
  }

  stop(): void {
    this.player.stop();
    this.#background.stop();
    this.playing = false;
    this.pendingSection = null;
  }

  toggle(): void {
    if (this.playing) this.stop();
    else void this.play();
  }

  jumpToSection(index: number): void {
    const section = this.song.sections[index];
    if (!section) return;
    this.player.jumpTo(section.start);
    if (this.playing) this.pendingSection = index;
    else this.position = { ...START, songBar: section.start, section: index };
  }

  /** Called by the picture loop with each step that became audible. */
  hear(step: PlayedStep): void {
    const { index, bar } = step.position;
    if (this.pendingSection === index && bar === 0) this.pendingSection = null;
    this.position = {
      songBar: step.songBar,
      section: index,
      sectionBar: bar,
      step: step.step,
      chord: step.chord,
    };
  }

  /* Changing the session ------------------------------------------------------------------------ */

  /**
   * Replace parts of the session. `kind` names the edit, so that a whole knob movement becomes a
   * single undo step.
   */
  #edit(kind: string, change: Partial<Session>, { keepMood = false, undoable = true } = {}): void {
    const before = this.session;
    const now = performance.now();
    if (undoable) {
      const merges = kind === this.#lastEdit.kind && now - this.#lastEdit.at < UNDO_MERGE_MS;
      if (!merges) this.#past = [...this.#past, before].slice(-UNDO_LIMIT);
      this.#lastEdit = { kind, at: now };
      this.#future = [];
    }
    this.session = { ...before, ...(keepMood ? {} : { mood: null }), ...change };
    this.player.update(this.session);
    this.#persist();
  }

  #override(kind: string, change: Partial<Overrides>): void {
    const overrides = { ...this.session.overrides, ...change };
    for (const key of Object.keys(overrides) as (keyof Overrides)[]) {
      if (overrides[key] === undefined) delete overrides[key];
    }
    this.#edit(kind, { overrides }, { keepMood: true });
  }

  #persistTimer: ReturnType<typeof setTimeout> | undefined;
  #persist(): void {
    clearTimeout(this.#persistTimer);
    this.#persistTimer = setTimeout(() => save(KEY, this.session), 250);
  }

  #describe(): void {
    this.#background.describe(this.song.title, this.currentMood?.name ?? this.genre.name, 'Mood Synth');
  }

  undo(): void {
    const previous = this.#past.at(-1);
    if (!previous) return;
    this.#past = this.#past.slice(0, -1);
    this.#future = [...this.#future, this.session];
    this.#restore(previous);
  }

  redo(): void {
    const next = this.#future.at(-1);
    if (!next) return;
    this.#future = this.#future.slice(0, -1);
    this.#past = [...this.#past, this.session];
    this.#restore(next);
  }

  #restore(session: Session): void {
    this.#lastEdit = { kind: '', at: 0 };
    this.session = session;
    this.player.update(session);
    this.#persist();
    this.#describe();
  }

  setMacro(id: MacroId, value: number): void {
    this.#edit(`macro:${id}`, { macros: { ...this.session.macros, [id]: clamp01(value) } });
  }

  override<K extends keyof Overrides>(key: K, value: Overrides[K] | undefined): void {
    this.#override(`override:${key}`, { [key]: value });
  }

  /** Give a group of decisions back to the genre, the seed and the macros. */
  resetOverrides(keys: readonly (keyof Overrides)[]): void {
    this.#override(`reset:${keys.join()}`, Object.fromEntries(keys.map((key) => [key, undefined])));
  }

  setFx<K extends keyof FxSettings>(key: K, value: FxSettings[K] | undefined): void {
    const fx = { ...this.session.overrides.fx };
    if (value === undefined) delete fx[key];
    else fx[key] = value;
    this.#override(`fx:${key}`, { fx: Object.keys(fx).length ? fx : undefined });
  }

  setMix(channel: ChannelId, change: Partial<ChannelMix>): void {
    const mix = { ...this.session.mix, [channel]: { ...this.session.mix[channel], ...change } };
    this.#edit(`mix:${channel}:${Object.keys(change).join()}`, { mix }, { keepMood: true });
  }

  setShape(channel: MelodicChannel, change: Partial<ChannelShape>): void {
    const shape = { ...this.session.shape, [channel]: { ...this.session.shape[channel], ...change } };
    this.#edit(`shape:${channel}:${Object.keys(change).join()}`, { shape }, { keepMood: true });
  }

  resetMix(): void {
    const mix = Object.fromEntries(Object.keys(this.session.mix).map((id) => [id, neutralMix()]));
    this.#edit('mix:reset', { mix: mix as Session['mix'] }, { keepMood: true });
  }

  resetShape(channel: MelodicChannel): void {
    this.#edit(
      'shape:reset',
      { shape: { ...this.session.shape, [channel]: neutralShape() } },
      { keepMood: true },
    );
  }

  setMaster(change: Partial<MasterSettings>): void {
    const master = { ...this.session.master, ...change };
    this.#edit(`master:${Object.keys(change).join()}`, { master }, { keepMood: true });
  }

  setAtmosphere(id: AtmosphereId, level: number): void {
    const atmosphere = { ...this.session.atmosphere };
    if (level > 0.005) atmosphere[id] = clamp01(level);
    else delete atmosphere[id];
    this.#edit(`atmosphere:${id}`, { atmosphere }, { keepMood: true });
  }

  toggleLock(id: LockId): void {
    const { locks } = this.session;
    const next = locks.includes(id) ? locks.filter((lock) => lock !== id) : [...locks, id];
    this.#edit('locks', { locks: next }, { keepMood: true });
  }

  setHold(hold: boolean): void {
    this.#edit('hold', { hold }, { keepMood: true });
  }

  setEndless(endless: boolean): void {
    this.#edit('endless', { endless }, { keepMood: true });
  }

  /** Roll new dice for one ingredient and leave the rest of the song alone. */
  reroll(ingredient: Ingredient): void {
    const rolls = { ...this.session.overrides.rolls };
    rolls[ingredient] = (rolls[ingredient] ?? 0) + 1;
    // A hand-made version would hide the new roll, so it goes.
    const replaced = Object.fromEntries(HAND_MADE[ingredient].map((key) => [key, undefined]));
    this.#override(`reroll:${ingredient}`, { ...replaced, rolls });
  }

  /* Moods and genres ---------------------------------------------------------------------------- */

  /** What survives a change of genre: only the groups the listener locked. */
  #lockedOverrides(): Overrides {
    const { overrides, locks } = this.session;
    const kept = locks.flatMap((lock) => LOCKED_OVERRIDES[lock]);
    return Object.fromEntries(Object.entries(overrides).filter(([key]) => kept.includes(key as never)));
  }

  #atmosphereFor(genre: GenreId, mood?: Mood): Session['atmosphere'] {
    if (this.session.locks.includes('atmosphere')) return this.session.atmosphere;
    return { ...GENRES[genre].atmosphere, ...mood?.atmosphere };
  }

  pickMood(id: string): void {
    const mood = this.moods[id];
    if (!mood) return;
    const own = library.moods.find((m) => m.id === id);
    if (own) return this.#loadOwnMood(own);
    this.#startTrack({
      mood: id,
      genre: mood.genre,
      macros: { ...mood.macros },
      overrides: this.#lockedOverrides(),
      atmosphere: this.#atmosphereFor(mood.genre, mood),
      seed: createSeed(),
    });
  }

  #loadOwnMood(mood: OwnMood): void {
    const { locks, master } = this.session;
    const overrides = { ...this.#withoutRolls(mood.session.overrides), ...this.#lockedOverrides() };
    this.#startTrack({ ...mood.session, overrides, locks, master, mood: mood.id, seed: createSeed() });
  }

  /** Change the genre and keep the place in the song, the seed and the macros. */
  pickGenre(genre: GenreId): void {
    if (genre === this.session.genre) return;
    this.#edit('genre', {
      genre,
      overrides: this.#lockedOverrides(),
      atmosphere: this.#atmosphereFor(genre),
    });
    this.#describe();
  }

  /** Everything new: a random place on the field with a genre that suits it. */
  surprise(): void {
    const x = 0.08 + Math.random() * 0.84;
    const y = 0.15 + Math.random() * 0.8;
    const suited = [...MOOD_IDS]
      .sort((a, b) => this.#distance(MOODS[a].macros, { x, y }) - this.#distance(MOODS[b].macros, { x, y }))
      .slice(0, 7);
    const genre =
      Math.random() < 0.7 ? MOODS[pick<MoodId>(Math.random, suited)].genre : pick(Math.random, GENRE_IDS);
    const macros = blendMacros({ x, y });
    for (const id of MACROS) {
      if (id !== 'energy' && id !== 'euphoria')
        macros[id] = clamp01(macros[id] + (Math.random() - 0.5) * 0.3);
    }
    this.#startTrack({
      mood: null,
      genre,
      macros,
      overrides: this.#lockedOverrides(),
      atmosphere: this.#atmosphereFor(genre),
      seed: createSeed(),
    });
  }

  #distance(macros: Macros, point: FieldPoint): number {
    return Math.hypot(macros.euphoria - point.x, macros.energy - point.y);
  }

  /* The puck ------------------------------------------------------------------------------------ */

  beginDrag(): void {
    this.#dragStart = { macros: this.session.macros, session: this.session };
  }

  drag(to: FieldPoint): void {
    const start = this.#dragStart;
    if (!start) return;
    this.#edit('drag', { macros: dragMacros(start.macros, to, Object.values(this.moods)) });
    this.#maybeSwitchGenre(to);
  }

  endDrag(): void {
    this.#dragStart = null;
    this.#lastEdit.kind = '';
  }

  #maybeSwitchGenre(point: FieldPoint): void {
    if (!preferences.fieldPicksGenre) return;
    const nearest = nearestMood(point, this.moods);
    const genre = nearest && nearest.distance < 0.07 ? this.moods[nearest.id]?.genre : undefined;
    if (genre && genre !== this.session.genre) this.pickGenre(genre);
  }

  /** Small automatic steps along a journey. They do not fill the undo history. */
  glide(to: FieldPoint, genre: GenreId | null): void {
    const macros = { ...blendMacros(to) };
    if (genre && genre !== this.session.genre) {
      this.#edit(
        'glide',
        { macros, genre, overrides: this.#lockedOverrides(), atmosphere: this.#atmosphereFor(genre) },
        { undoable: false },
      );
      this.#describe();
    } else {
      this.#edit('glide', { macros }, { undoable: false });
    }
  }

  /* Tracks -------------------------------------------------------------------------------------- */

  /** What belongs to one track only and must not leak into the next. */
  #withoutRolls(overrides: Overrides): Overrides {
    const { rolls: _, ...rest } = overrides;
    return rest;
  }

  #startTrack(change: Partial<Session>): void {
    this.#trail = [...this.#trail, this.session].slice(-TRAIL_LIMIT);
    this.#edit('track', change);
    this.#lastEdit.kind = '';
    this.player.restart(this.session);
    this.position = START;
    this.pendingSection = null;
    this.#describe();
  }

  /** Same settings, new composition. */
  newTrack(): void {
    this.#startTrack({
      seed: createSeed(),
      overrides: this.#withoutRolls(this.session.overrides),
      mood: this.session.mood,
    });
  }

  previousTrack(): void {
    const previous = this.#trail.at(-1);
    if (!previous) return;
    this.load(previous);
    this.#trail = this.#trail.slice(0, -2);
  }

  load(session: Session): void {
    this.#startTrack({ ...session });
  }

  #continueWithNewSong(): Session {
    this.#trail = [...this.#trail, this.session].slice(-TRAIL_LIMIT);
    this.session = {
      ...this.session,
      seed: createSeed(),
      overrides: this.#withoutRolls(this.session.overrides),
    };
    this.#persist();
    queueMicrotask(() => this.#describe());
    return this.session;
  }

  /** Forget all hand-made changes and return to what the genre suggests. */
  resetEverything(): void {
    const { seed, genre, macros, master } = this.session;
    this.#edit(
      'reset',
      createSession({ seed, genre, macros, master, atmosphere: { ...GENRES[genre].atmosphere } }),
    );
  }
}

export const studio = new Studio();
