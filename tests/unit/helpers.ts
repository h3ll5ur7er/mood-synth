import type { GenreId } from '../../src/catalog/genres';
import { compose } from '../../src/core/compose';
import type { Macros } from '../../src/core/macros';
import { createPerformance, type Performance } from '../../src/core/perform';
import { createSession, type Session } from '../../src/core/session';

export function perform(
  genre: GenreId,
  seed: string,
  macros: Partial<Macros> = {},
  more: Partial<Session> = {},
): Performance {
  const session = createSession({ seed, genre, ...more });
  Object.assign(session.macros, macros);
  return createPerformance(compose(seed, genre, session.overrides), session);
}
