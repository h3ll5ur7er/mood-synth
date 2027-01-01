import { sanitizeSession } from './sanitize';
import { createSession, type Session } from './session';

/*
 * A share code is the session minus everything that equals the defaults, as compressed JSON in
 * URL-safe Base64. A plain track fits in about a hundred characters.
 */

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Recursively drop what matches the defaults, and round floats. */
function difference(value: unknown, defaults: unknown): unknown {
  if (typeof value === 'number') return Math.round(value * 1000) / 1000;
  if (Array.isArray(value)) return value.map((item) => difference(item, undefined));
  if (!isPlainObject(value)) return value;
  const base = isPlainObject(defaults) ? defaults : {};
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const changed = difference(item, base[key]);
    if (isPlainObject(changed) && Object.keys(changed).length === 0) continue;
    if (JSON.stringify(changed) === JSON.stringify(difference(base[key], undefined))) continue;
    result[key] = changed;
  }
  return result;
}

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const piped = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(piped).arrayBuffer());
}

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export async function encodeSession(session: Session): Promise<string> {
  const { seed, genre, ...rest } = session;
  const compact = { seed, genre, ...(difference(rest, createSession({ seed, genre })) as object) };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  return toBase64Url(await pipe(new Uint8Array(bytes), new CompressionStream('deflate-raw')));
}

const LONGEST_CODE = 20_000;

/** Returns null for anything that is not a valid code. Also accepts a full link. */
export async function decodeSession(input: string): Promise<Session | null> {
  const code = input.trim().replace(/^.*#t=/, '');
  if (!/^[\w-]+$/.test(code) || code.length > LONGEST_CODE) return null;
  try {
    const bytes = await pipe(fromBase64Url(code), new DecompressionStream('deflate-raw'));
    return sanitizeSession(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}
