import { clamp } from '../core/math';
import type { Quality } from '../visuals/renderer';
import { isRecord, load, save } from './persist';

const KEY = 'mood-synth:preferences';

export type AppearanceChoice = 'dark' | 'light' | 'auto';

/** Choices about the app itself. They stay on this device and are never part of a shared track. */
class Preferences {
  appearance = $state<AppearanceChoice>('dark');
  /** Interface size, 1 is normal. */
  scale = $state(1);
  quality = $state<Quality>('auto');
  /** Draw the notes across the picture. */
  notes = $state(true);
  /** Slower pictures without beat flashes. */
  calm = $state(false);
  /** Keep the screen on while music plays. */
  awake = $state(false);
  /** Let the mood field switch genres as well. */
  fieldPicksGenre = $state(false);
  welcomed = $state(false);

  constructor() {
    const stored = load(KEY);
    if (!isRecord(stored)) return;
    if (stored.appearance === 'light' || stored.appearance === 'auto') this.appearance = stored.appearance;
    if (typeof stored.scale === 'number') this.scale = clamp(stored.scale, 0.8, 1.5);
    if (stored.quality === 'low' || stored.quality === 'high') this.quality = stored.quality;
    for (const key of ['notes', 'calm', 'awake', 'fieldPicksGenre', 'welcomed'] as const) {
      if (typeof stored[key] === 'boolean') this[key] = stored[key];
    }
  }

  /** Call inside an effect: reads every field, so any change is written. */
  persist(): void {
    save(KEY, {
      appearance: this.appearance,
      scale: this.scale,
      quality: this.quality,
      notes: this.notes,
      calm: this.calm,
      awake: this.awake,
      fieldPicksGenre: this.fieldPicksGenre,
      welcomed: this.welcomed,
    });
  }
}

export const preferences = new Preferences();
