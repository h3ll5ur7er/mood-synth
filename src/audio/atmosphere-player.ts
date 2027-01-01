import type { AtmosphereId } from '../catalog/atmospheres';
import type { Session } from '../core/session';
import { gainNode } from './nodes';
import type { SoundBank } from './sound-bank';

interface Bed {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Keeps the looping sound beds that are turned up, and lets go of the others. */
export class AtmospherePlayer {
  #ctx: BaseAudioContext;
  #bank: SoundBank;
  #out: AudioNode;
  #beds = new Map<AtmosphereId, Bed>();
  #levels: Session['atmosphere'] = {};

  constructor(ctx: BaseAudioContext, bank: SoundBank, out: AudioNode) {
    this.#ctx = ctx;
    this.#bank = bank;
    this.#out = out;
  }

  async set(levels: Session['atmosphere']): Promise<void> {
    this.#levels = { ...levels };
    for (const [id, bed] of this.#beds) if (!levels[id]) this.#drop(id, bed);
    const wanted = Object.entries(levels).filter(([, level]) => level > 0) as [AtmosphereId, number][];
    await Promise.all(wanted.map(([id]) => this.#raise(id)));
  }

  async #raise(id: AtmosphereId): Promise<void> {
    let bed = this.#beds.get(id);
    if (!bed) {
      const buffer = await this.#bank.atmosphere(id);
      bed = this.#beds.get(id);
      if (!this.#levels[id]) return; // Turned down again while rendering.
      if (!bed) {
        const source = this.#ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        bed = { source, gain: gainNode(this.#ctx, 0) };
        source.connect(bed.gain).connect(this.#out);
        source.start(0, Math.random() * buffer.duration);
        this.#beds.set(id, bed);
      }
    }
    const level = this.#levels[id] ?? 0;
    bed.gain.gain.setTargetAtTime(level ** 1.6 * 3, this.#ctx.currentTime, 0.3);
  }

  #drop(id: AtmosphereId, { source, gain }: Bed): void {
    this.#beds.delete(id);
    const now = this.#ctx.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.2);
    source.stop(now + 1.5);
    source.onended = () => gain.disconnect();
  }

  stop(): void {
    for (const [id, bed] of this.#beds) this.#drop(id, bed);
  }
}
