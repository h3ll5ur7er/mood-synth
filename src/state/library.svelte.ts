import { GENRE_IDS } from '../catalog/genres';
import type { Mood } from '../catalog/moods';
import type { Journey, JourneyStop } from '../core/journey';
import { clamp, clamp01 } from '../core/math';
import { sanitizeSession } from '../core/sanitize';
import type { Session } from '../core/session';
import { titleOf } from '../core/titles';
import { isRecord, load, save } from './persist';

const KEY = 'mood-synth:library';
const LIMIT = 500;

export interface SavedTrack {
  id: string;
  name: string;
  savedAt: number;
  session: Session;
}

/** A mood the listener made: a full session without the seed, placed on the field. */
export interface OwnMood extends Omit<Mood, 'group'> {
  id: string;
  session: Session;
}

export interface OwnJourney extends Journey {
  id: string;
}

const createId = (): string => crypto.randomUUID();
const text = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 60) : fallback;
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord).slice(0, LIMIT) : [];

function readTracks(value: unknown): SavedTrack[] {
  return list(value).flatMap((item) => {
    const session = sanitizeSession(item.session);
    if (!session) return [];
    const savedAt = typeof item.savedAt === 'number' ? item.savedAt : Date.now();
    return [
      { id: text(item.id, createId()), name: text(item.name, titleOf(session.seed)), savedAt, session },
    ];
  });
}

function readMoods(value: unknown): OwnMood[] {
  return list(value).flatMap((item) => {
    const session = sanitizeSession(item.session);
    if (!session) return [];
    return [
      {
        id: text(item.id, createId()),
        name: text(item.name, 'My mood'),
        genre: session.genre,
        macros: session.macros,
        session,
      },
    ];
  });
}

function readJourneys(value: unknown): OwnJourney[] {
  return list(value).flatMap((item) => {
    const stops = list(item.stops).flatMap((stop): JourneyStop[] => {
      const { at, x, y } = stop;
      if (typeof at !== 'number' || typeof x !== 'number' || typeof y !== 'number') return [];
      const genre = GENRE_IDS.find((id) => id === stop.genre);
      return [{ at: clamp01(at), x: clamp01(x), y: clamp01(y), ...(genre && { genre }) }];
    });
    if (stops.length < 2) return [];
    const minutes = typeof item.minutes === 'number' ? clamp(item.minutes, 1, 600) : 20;
    return [
      {
        id: text(item.id, createId()),
        name: text(item.name, 'My route'),
        minutes,
        loop: item.loop === true,
        stops,
      },
    ];
  });
}

/** Everything the listener keeps. */
class Library {
  tracks = $state.raw<SavedTrack[]>([]);
  moods = $state.raw<OwnMood[]>([]);
  journeys = $state.raw<OwnJourney[]>([]);

  constructor() {
    this.#read(load(KEY));
  }

  #read(stored: unknown): void {
    if (!isRecord(stored)) return;
    this.tracks = readTracks(stored.tracks);
    this.moods = readMoods(stored.moods);
    this.journeys = readJourneys(stored.journeys);
  }

  #store(): void {
    save(KEY, this.export());
  }

  isSaved(session: Session): boolean {
    return this.tracks.some(
      (track) => track.session.seed === session.seed && track.session.genre === session.genre,
    );
  }

  saveTrack(session: Session, name = titleOf(session.seed)): void {
    this.tracks = [{ id: createId(), name, savedAt: Date.now(), session }, ...this.tracks].slice(0, LIMIT);
    this.#store();
  }

  /** Save when it is new, remove when it is there. Returns whether it is saved now. */
  toggleTrack(session: Session): boolean {
    if (!this.isSaved(session)) {
      this.saveTrack(session);
      return true;
    }
    this.tracks = this.tracks.filter(
      (track) => track.session.seed !== session.seed || track.session.genre !== session.genre,
    );
    this.#store();
    return false;
  }

  renameTrack(id: string, name: string): void {
    this.tracks = this.tracks.map((track) =>
      track.id === id ? { ...track, name: text(name, track.name) } : track,
    );
    this.#store();
  }

  removeTrack(id: string): void {
    this.tracks = this.tracks.filter((track) => track.id !== id);
    this.#store();
  }

  saveMood(session: Session, name: string): void {
    const { genre, macros } = session;
    this.moods = [
      { id: createId(), name: text(name, 'My mood'), genre, macros, session },
      ...this.moods,
    ].slice(0, LIMIT);
    this.#store();
  }

  removeMood(id: string): void {
    this.moods = this.moods.filter((mood) => mood.id !== id);
    this.#store();
  }

  saveJourney(journey: Journey): OwnJourney {
    const own = { ...journey, id: createId() };
    this.journeys = [own, ...this.journeys].slice(0, LIMIT);
    this.#store();
    return own;
  }

  removeJourney(id: string): void {
    this.journeys = this.journeys.filter((journey) => journey.id !== id);
    this.#store();
  }

  export(): { tracks: SavedTrack[]; moods: OwnMood[]; journeys: OwnJourney[] } {
    return { tracks: this.tracks, moods: this.moods, journeys: this.journeys };
  }

  /** Add the contents of a backup. Returns how many items were new. */
  import(data: unknown): number {
    if (!isRecord(data)) return 0;
    const before = this.tracks.length + this.moods.length + this.journeys.length;
    const merge = <T extends { id: string }>(own: T[], added: T[]): T[] => [
      ...own,
      ...added.filter((item) => !own.some((x) => x.id === item.id)),
    ];
    this.tracks = merge(this.tracks, readTracks(data.tracks));
    this.moods = merge(this.moods, readMoods(data.moods));
    this.journeys = merge(this.journeys, readJourneys(data.journeys));
    this.#store();
    return this.tracks.length + this.moods.length + this.journeys.length - before;
  }
}

export const library = new Library();
