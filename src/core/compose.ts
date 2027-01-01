import { ARP_STYLES, GENRES, type Genre, type GenreId } from '../catalog/genres';
import type { KitId } from '../catalog/kits';
import type { PatchId } from '../catalog/patches';
import { FORMS, layOut, type Section } from './arrangement';
import { DRUM_VOICES, MELODIC_CHANNELS, type DrumVoice, type MelodicChannel } from './channels';
import { mod } from './math';
import { createPhrase, type Phrase } from './melody';
import { drumsFromVelocities, parseDrums, parseNotes, type DrumPattern, type NotePattern } from './notation';
import { createRng, pick } from './rng';
import type { Ingredient, Overrides } from './session';
import type { ChordColor, ScaleId } from './theory';
import { titleOf } from './titles';

export type DrumPatterns = Partial<Record<DrumVoice, DrumPattern>>;

/**
 * A composed track. It fixes everything that gives a track its identity, while the macros stay free
 * and shape the performance bar by bar (see `perform.ts`).
 */
export interface Song {
  seed: string;
  genreId: GenreId;
  genre: Genre;
  title: string;
  /** Pitch class of the tonic, 0 is C. */
  key: number;
  /** MIDI note of the tonic around A2 to G#3. */
  base: number;
  /** Candidate scales from dark to bright. One entry when the listener fixed the scale. */
  scales: readonly ScaleId[];
  /** Hand-made progression in scale degrees, or null to follow Euphoria. */
  progression: readonly number[] | null;
  barsPerChord: number;
  color: ChordColor;
  sections: readonly Section[];
  bars: number;
  kit: KitId;
  drums: DrumPatterns;
  lift: DrumPatterns;
  bass: NotePattern;
  chords: NotePattern;
  arp: { order: readonly number[]; gate: readonly number[]; rate: 1 | 2; octave: number };
  phrase: Phrase;
  instruments: Record<MelodicChannel, PatchId>;
  /** Channels whose instrument was chosen by hand. Retro leaves those alone. */
  pinned: ReadonlySet<MelodicChannel>;
  /** Shifts the progression choice, so equal settings still differ between seeds. */
  jitter: readonly [number, number];
  /** The last drop moves up a whole tone when Euphoria is high. */
  keyLift: boolean;
  /** Pool of fixed random numbers for humanising and fills. */
  dice: readonly number[];
}

export const DICE = 256;

function parseBeat(beat: Partial<Record<DrumVoice, string>>): DrumPatterns {
  return Object.fromEntries(Object.entries(beat).map(([voice, row]) => [voice, parseDrums(row)]));
}

/**
 * Compose a track. Every ingredient draws from its own random stream, so overriding the bassline
 * never changes the melody, and adding a genre feature never reshuffles existing seeds.
 */
export function compose(seed: string, genreId: GenreId, overrides: Overrides = {}): Song {
  const genre = GENRES[genreId];
  const stream = (name: string, ingredient?: Ingredient) => {
    const rolls = ingredient && overrides.rolls?.[ingredient];
    return createRng(`${seed}:${genreId}:${name}${rolls ? `:${rolls}` : ''}`);
  };

  const key = overrides.key ?? Math.floor(stream('key')() * 12);
  const beat = {
    ...parseBeat(pick(stream('percussion', 'beat'), genre.percussion)),
    ...parseBeat(pick(stream('beat', 'beat'), genre.beats)),
  };
  const lift = parseBeat(genre.lift);
  for (const voice of DRUM_VOICES) {
    const row = overrides.drums?.[voice];
    if (!row) continue;
    beat[voice] = drumsFromVelocities(row);
    delete lift[voice];
  }

  const arpRng = stream('arp', 'arp');
  const arpStyle = overrides.arpStyle ?? pick(arpRng, genre.arp.styles);
  const harmonyRng = stream('harmony', 'harmony');
  const instrumentRng = stream('instruments', 'instruments');
  const diceRng = stream('dice');

  return {
    seed,
    genreId,
    genre,
    title: titleOf(seed),
    key,
    base: 45 + mod(key - 9, 12),
    scales: overrides.scale ? [overrides.scale] : genre.scales,
    progression: overrides.progression?.length ? overrides.progression : null,
    barsPerChord: overrides.barsPerChord ?? pick(harmonyRng, genre.barsPerChord),
    color: overrides.color ?? genre.color,
    ...layOut(overrides.form?.length ? overrides.form : FORMS[genre.form].sections),
    kit: overrides.kit ?? genre.kit,
    drums: beat,
    lift,
    bass: parseNotes(overrides.bassline ?? pick(stream('bass', 'bass'), genre.bass)),
    chords: parseNotes(overrides.chordRhythm ?? pick(stream('chords', 'chords'), genre.chords)),
    arp: {
      order: ARP_STYLES[arpStyle].order,
      // Beats open first, off-beats need more density.
      gate: Array.from({ length: 16 }, (_, i) => (i % 2 ? arpRng() : arpRng() * 0.45)),
      rate: overrides.arpRate ?? genre.arp.rate,
      octave: genre.arp.octave ?? 1,
    },
    phrase: createPhrase(stream('melody', 'melody'), genre.melody.rhythms, genre.melody.phrasing),
    instruments: Object.fromEntries(
      MELODIC_CHANNELS.map((channel) => {
        const automatic = pick(instrumentRng, genre.patches[channel]);
        return [channel, overrides.instruments?.[channel] ?? automatic];
      }),
    ) as Record<MelodicChannel, PatchId>,
    pinned: new Set(MELODIC_CHANNELS.filter((channel) => overrides.instruments?.[channel])),
    jitter: [harmonyRng(), harmonyRng()],
    keyLift: genre.feel === 'driving' && harmonyRng() < 0.45,
    dice: Array.from({ length: DICE }, diceRng),
  };
}
