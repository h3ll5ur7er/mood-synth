import type { Palette } from '../catalog/palettes';
import { clamp } from '../core/math';
import { contrast, ensureContrast, hexToOklch, oklchToHex, type Oklch } from './color';

export type Appearance = 'dark' | 'light';

/** Colour tokens of the interface. They become CSS custom properties of the same name. */
export interface Theme {
  bg: string;
  panel: string;
  raised: string;
  well: string;
  line: string;
  ink: string;
  soft: string;
  accent: string;
  'on-accent': string;
  lit: string;
  'on-lit': string;
  cap: string;
  'cap-ink': string;
}

/**
 * Derive the interface from a palette. Hues come from the palette, lightness is fixed per role, and
 * text colours are pushed until they are readable on the surface they sit on.
 */
export function createTheme(palette: Palette, appearance: Appearance): Theme {
  const surface = hexToOklch(palette.surface);
  const accent = hexToOklch(palette.accent);
  const lit = hexToOklch(palette.lit);
  const glow = hexToOklch(palette.glow[0]);
  const chroma = clamp(surface.c, 0, 0.085);
  const tone = (l: number, c: number, h = surface.h): Oklch => ({ l, c, h });

  if (appearance === 'light') {
    const panel = oklchToHex(tone(0.955, chroma * 0.22));
    const well = oklchToHex(tone(0.865, chroma * 0.5));
    const accentHex = ensureContrast({ ...onPaper(accent), l: Math.min(accent.l, 0.64) }, panel, 3.1, -1);
    const litHex = ensureContrast({ ...onPaper(lit), l: 0.56 }, well, 4.6, -1);
    return {
      bg: oklchToHex(tone(0.905, chroma * 0.4)),
      panel,
      raised: oklchToHex(tone(0.99, chroma * 0.08)),
      well,
      line: oklchToHex(tone(0.76, chroma * 0.5)),
      ink: oklchToHex(tone(0.25, chroma * 0.8)),
      soft: ensureContrast(tone(0.46, chroma * 0.75), well, 4.6, -1),
      accent: accentHex,
      'on-accent': readableOn(accentHex, accent.h),
      lit: litHex,
      'on-lit': readableOn(litHex, lit.h),
      cap: '#ffffff',
      'cap-ink': oklchToHex(tone(0.25, chroma * 0.8)),
    };
  }

  const panel = oklchToHex(tone(0.3, chroma * 0.82));
  const raised = oklchToHex(tone(0.37, chroma * 0.9));
  const accentHex = ensureContrast(accent, panel, 3.1, 1);
  const litHex = ensureContrast({ ...lit, l: Math.max(lit.l, 0.8) }, raised, 4.6, 1);
  return {
    bg: oklchToHex(tone(0.225, chroma * 0.72)),
    panel,
    raised,
    well: oklchToHex(tone(0.185, chroma * 0.6)),
    line: oklchToHex(tone(0.45, chroma * 0.85)),
    ink: oklchToHex({ l: 0.965, c: Math.min(glow.c, 0.022), h: glow.h }),
    soft: ensureContrast(tone(0.81, Math.min(chroma, 0.045)), raised, 4.6, 1),
    accent: accentHex,
    'on-accent': readableOn(accentHex, accent.h),
    lit: litHex,
    'on-lit': readableOn(litHex, lit.h),
    cap: oklchToHex({ l: 0.94, c: Math.min(glow.c * 0.5, 0.03), h: glow.h }),
    'cap-ink': oklchToHex(tone(0.25, chroma * 0.6)),
  };
}

/** Yellow and lime turn to mud when they get dark enough for a light page. Their neighbours do not. */
function onPaper(color: Oklch): Oklch {
  const h = color.h > 62 && color.h < 106 ? 52 : color.h >= 106 && color.h < 138 ? 146 : color.h;
  return { ...color, h, c: Math.max(color.c, 0.13) };
}

/** Dark or light text for a coloured surface, whichever reads better. */
function readableOn(background: string, hue: number): string {
  const dark = ensureContrast({ l: 0.24, c: 0.05, h: hue }, background, 4.6, -1);
  const light = ensureContrast({ l: 0.97, c: 0.01, h: hue }, background, 4.6, 1);
  return contrast(dark, background) >= contrast(light, background) ? dark : light;
}
