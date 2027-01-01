import { clamp } from '../core/math';
import { preferences } from './preferences.svelte';
import { isRecord, load, save } from './persist';

const KEY = 'mood-synth:layout';

export const PANELS = [
  'moods',
  'genres',
  'shape',
  'sound',
  'beat',
  'harmony',
  'arrange',
  'mix',
  'scene',
  'library',
  'settings',
] as const;
export type PanelId = (typeof PANELS)[number];

/** Sizes in rem. */
export const COLUMN = 24.5;
const RAIL = 5;
const NARROWEST_STAGE = 38;
/** On big screens the picture keeps its share. */
const STAGE_SHARE = 0.36;
const MOST_COLUMNS = 5;

/**
 * phone  one column, panels slide up as a sheet
 * short  a phone on its side: stage and one panel next to each other
 * desk   stage, control deck and as many panels as fit
 */
export type LayoutMode = 'phone' | 'short' | 'desk';

const STARTERS: readonly (readonly PanelId[])[] = [
  ['moods'],
  ['moods'],
  ['moods', 'genres'],
  ['moods', 'sound', 'mix'],
  ['moods', 'sound', 'beat', 'mix'],
  ['moods', 'genres', 'sound', 'beat', 'mix'],
];

/** Decides what fits on the screen in front of us, from a phone to a wall of pixels. */
class Layout {
  width = $state(window.innerWidth);
  height = $state(window.innerHeight);
  /** Hide everything but the picture. */
  immersive = $state(false);
  /** Panels in the order they were opened. The newest survive when space gets tight. */
  #opened = $state.raw<PanelId[]>([]);

  readonly #coarse = window.matchMedia('(pointer: coarse)').matches;

  /** Pixels per rem: type and controls grow with the screen, so a 4K wall is readable from the sofa. */
  readonly rem = $derived(clamp(11.4 + this.width * 0.00285, 16, 23) * preferences.scale);
  readonly mode = $derived.by<LayoutMode>(() => {
    if (this.height < 30 * this.rem && this.width > this.height * 1.2) return 'short';
    return this.width < 58 * this.rem ? 'phone' : 'desk';
  });
  /** An upright tablet: one column, but with room for the big knobs. */
  readonly roomy = $derived(
    this.mode === 'phone' && this.width >= 42 * this.rem && this.height >= 54 * this.rem,
  );
  readonly columns = $derived.by(() => {
    if (this.mode !== 'desk') return 1;
    const width = this.width / this.rem;
    const free = width - RAIL - Math.max(NARROWEST_STAGE, width * STAGE_SHARE);
    return clamp(Math.floor(free / COLUMN), 1, MOST_COLUMNS);
  });
  /** Fingers need wider steps, so narrow panels show a sequencer in pages of eight. */
  readonly stepsPerPage = $derived(
    this.#coarse && (this.mode === 'phone' ? this.width / this.rem : COLUMN) < 32 ? 8 : 16,
  );
  readonly visible = $derived.by<PanelId[]>(() => {
    const newest = this.#opened.slice(-this.columns);
    return PANELS.filter((id) => newest.includes(id));
  });

  constructor() {
    const stored = load(KEY);
    if (isRecord(stored) && Array.isArray(stored.opened)) {
      this.#opened = PANELS.filter((id) => (stored.opened as unknown[]).includes(id));
    } else if (this.mode !== 'phone') {
      this.#opened = [...(STARTERS[this.columns] ?? ['moods'])];
    }
    // A sheet over the picture is a bad first impression.
    if (this.mode === 'phone') this.#opened = [];
    window.addEventListener('resize', () => {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
    });
  }

  isOpen(id: PanelId): boolean {
    return this.visible.includes(id);
  }

  toggle(id: PanelId): void {
    if (this.isOpen(id)) this.close(id);
    else this.open(id);
  }

  open(id: PanelId): void {
    this.#opened = [...this.visible.filter((x) => x !== id), id];
    this.#store();
  }

  close(id: PanelId): void {
    this.#opened = this.visible.filter((x) => x !== id);
    this.#store();
  }

  closeAll(): void {
    this.#opened = [];
    this.#store();
  }

  #store(): void {
    if (this.mode === 'desk') save(KEY, { opened: this.#opened });
  }
}

export const layout = new Layout();
