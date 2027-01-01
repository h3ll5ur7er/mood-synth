import { clamp, clamp01, lerp } from '../core/math';

/** Colour maths in OKLCH, where equal numbers look equally bright. */
export interface Oklch {
  l: number;
  c: number;
  /** Hue in degrees. */
  h: number;
}

export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const toHex = (x: number): string =>
  Math.round(clamp01(x) * 255)
    .toString(16)
    .padStart(2, '0');
export const rgbToHex = ([r, g, b]: Rgb): string => `#${toHex(r)}${toHex(g)}${toHex(b)}`;

const linear = (x: number): number => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const encoded = (x: number): number => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(linear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(a, bb),
    h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
  };
}

function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

/** Convert to hex. Colours outside sRGB lose chroma until they fit, and keep lightness and hue. */
export function oklchToHex(color: Oklch): string {
  let c = Math.max(0, color.c);
  for (let i = 0; i < 24; i++) {
    const rgb = oklchToLinear({ ...color, c });
    if (rgb.every((x) => x >= -0.0005 && x <= 1.0005))
      return rgbToHex(rgb.map((x) => encoded(clamp01(x))) as [number, number, number]);
    c *= 0.9;
  }
  return rgbToHex(
    oklchToLinear({ ...color, c: 0 }).map((x) => encoded(clamp01(x))) as [number, number, number],
  );
}

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

const luminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map(linear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Contrast ratio after WCAG 2. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Shift lightness, up or down, until the colour reaches a contrast against a background. */
export function ensureContrast(color: Oklch, background: string, ratio: number, direction: 1 | -1): string {
  let current = color;
  for (let i = 0; i < 60; i++) {
    const hex = oklchToHex(current);
    if (contrast(hex, background) >= ratio) return hex;
    current = { ...current, l: clamp(current.l + direction * 0.015, 0, 1) };
  }
  return oklchToHex(current);
}
