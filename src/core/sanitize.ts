import { ATMOSPHERE_IDS } from '../catalog/atmospheres';
import { ARP_STYLE_IDS, GENRES, GENRE_IDS } from '../catalog/genres';
import { KIT_IDS } from '../catalog/kits';
import { PALETTE_IDS } from '../catalog/palettes';
import { PATCH_IDS } from '../catalog/patches';
import { SCENE_IDS } from '../catalog/scenes';
import { SECTION_KINDS, type SectionSpec } from './arrangement';
import { CHANNELS, DRUM_VOICES, MELODIC_CHANNELS } from './channels';
import { DELAY_TIME_IDS, FX_KNOBS, type FxKnob } from './fx';
import { MACROS } from './macros';
import { clamp } from './math';
import { parseNotes } from './notation';
import { isSeed } from './rng';
import { createSession, INGREDIENTS, LOCKS, type Overrides, type Session, type ShapeKnob } from './session';
import { CHORD_COLOR_IDS, SCALE_IDS } from './theory';

/*
 * Sessions arrive from links, files and old versions of the app, so nothing about them is trusted.
 * Every known field is checked and clamped, everything unknown is dropped.
 */

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const object = (value: unknown): Unknown => (isObject(value) ? value : {});
const number = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : undefined;
const integer = (value: unknown, min: number, max: number): number | undefined => {
  const n = number(value, min, max);
  return n === undefined ? undefined : Math.round(n);
};
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
  options.find((option) => option === value);
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

function notes(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 64) return undefined;
  try {
    parseNotes(value);
    return value;
  } catch {
    return undefined;
  }
}

/** Keep only the entries whose value survives its check. Empty results become undefined. */
function entries<K extends string, V>(
  value: unknown,
  keys: readonly K[],
  check: (value: unknown) => V | undefined,
): Partial<Record<K, V>> | undefined {
  const source = object(value);
  const result: Partial<Record<K, V>> = {};
  for (const key of keys) {
    const checked = check(source[key]);
    if (checked !== undefined) result[key] = checked;
  }
  return Object.keys(result).length ? result : undefined;
}

function form(value: unknown): SectionSpec[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const sections = value.slice(0, 32).flatMap((item): SectionSpec[] => {
    const kind = oneOf(object(item).kind, SECTION_KINDS);
    const bars = integer(object(item).bars, 1, 64);
    if (!kind || !bars) return [];
    const rests = object(item).rests;
    const channels = Array.isArray(rests) ? CHANNELS.filter((id) => rests.includes(id)) : [];
    return [{ kind, bars, ...(channels.length && { rests: channels }) }];
  });
  return sections.length ? sections : undefined;
}

function drumRow(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || (value.length !== 16 && value.length !== 32)) return undefined;
  return value.map((v) => number(v, 0, 1) ?? 0);
}

function sanitizeOverrides(value: unknown, genre: Session['genre']): Overrides {
  const o = object(value);
  const [slowest, fastest] = GENRES[genre].bpmRange;
  const progression = Array.isArray(o.progression)
    ? o.progression.slice(0, 8).flatMap((degree) => integer(degree, 0, 6) ?? [])
    : undefined;
  const fx = object(o.fx);
  const delayTime = oneOf(fx.delayTime, DELAY_TIME_IDS);
  const knobs = entries(fx, Object.keys(FX_KNOBS) as FxKnob[], (v) => number(v, 0, 1));
  // Mapped over the full type, so a new override cannot be forgotten here.
  const candidates: { [K in keyof Required<Overrides>]: Required<Overrides>[K] | undefined } = {
    rolls: entries(o.rolls, INGREDIENTS, (v) => integer(v, 1, 9999)),
    tempo: number(o.tempo, Math.min(30, slowest), Math.max(220, fastest)),
    swing: number(o.swing, 0, 0.5),
    key: integer(o.key, 0, 11),
    scale: oneOf(o.scale, SCALE_IDS),
    progression: progression?.length ? progression : undefined,
    barsPerChord: integer(o.barsPerChord, 1, 4),
    color: oneOf(o.color, CHORD_COLOR_IDS),
    kit: oneOf(o.kit, KIT_IDS),
    drums: entries(o.drums, DRUM_VOICES, drumRow),
    bassline: notes(o.bassline),
    chordRhythm: notes(o.chordRhythm),
    arpStyle: oneOf(o.arpStyle, ARP_STYLE_IDS),
    arpRate: o.arpRate === 1 || o.arpRate === 2 ? o.arpRate : undefined,
    instruments: entries(o.instruments, MELODIC_CHANNELS, (v) => oneOf(v, PATCH_IDS)),
    fx: knobs || delayTime ? { ...knobs, ...(delayTime && { delayTime }) } : undefined,
    form: form(o.form),
    scene: oneOf(o.scene, SCENE_IDS),
    palette: oneOf(o.palette, PALETTE_IDS),
  };
  return Object.fromEntries(Object.entries(candidates).filter(([, v]) => v !== undefined)) as Overrides;
}

const SHAPE_KNOBS: readonly ShapeKnob[] = [
  'tone',
  'resonance',
  'attack',
  'release',
  'drive',
  'density',
  'reverb',
  'delay',
];

export function sanitizeSession(value: unknown): Session | null {
  if (!isObject(value) || !isSeed(value.seed)) return null;
  const genre = oneOf(value.genre, GENRE_IDS);
  if (!genre) return null;
  const clean = createSession({ seed: value.seed, genre });

  const macros = object(value.macros);
  for (const id of MACROS) clean.macros[id] = number(macros[id], 0, 1) ?? clean.macros[id];

  const mix = object(value.mix);
  for (const id of CHANNELS) {
    const strip = object(mix[id]);
    clean.mix[id] = {
      level: number(strip.level, 0, 1) ?? clean.mix[id].level,
      pan: number(strip.pan, -1, 1) ?? 0,
      mute: flag(strip.mute, false),
      solo: flag(strip.solo, false),
    };
  }

  const shape = object(value.shape);
  for (const id of MELODIC_CHANNELS) {
    const knobs = object(shape[id]);
    for (const knob of SHAPE_KNOBS) clean.shape[id][knob] = number(knobs[knob], -1, 1) ?? 0;
    clean.shape[id].octave = integer(knobs.octave, -2, 2) ?? 0;
  }

  const master = object(value.master);
  clean.master = {
    volume: number(master.volume, 0, 1) ?? clean.master.volume,
    low: number(master.low, -1, 1) ?? 0,
    mid: number(master.mid, -1, 1) ?? 0,
    high: number(master.high, -1, 1) ?? 0,
  };

  clean.mood = typeof value.mood === 'string' && value.mood.length < 64 ? value.mood : null;
  clean.overrides = sanitizeOverrides(value.overrides, genre);
  clean.atmosphere = entries(value.atmosphere, ATMOSPHERE_IDS, (v) => number(v, 0, 1)) ?? {};
  clean.locks = Array.isArray(value.locks)
    ? LOCKS.filter((id) => (value.locks as unknown[]).includes(id))
    : [];
  clean.hold = flag(value.hold, false);
  clean.endless = flag(value.endless, true);
  return clean;
}
