import { AMBIENT } from './ambient';
import { BASS } from './bass';
import { CHILL } from './chill';
import { HOUSE } from './house';
import { RAVE } from './rave';
import { RETRO } from './retro';
import { TECHNO } from './techno';
import type { Genre } from './types';
import { WORLD } from './world';

export * from './types';

const CATALOG = { ...RETRO, ...RAVE, ...HOUSE, ...TECHNO, ...BASS, ...CHILL, ...WORLD, ...AMBIENT };

export type GenreId = keyof typeof CATALOG;
/** To add a genre, add an entry to one of the family files. Nothing else needs to change. */
export const GENRES: Record<GenreId, Genre> = CATALOG;
export const GENRE_IDS = Object.keys(CATALOG) as GenreId[];
