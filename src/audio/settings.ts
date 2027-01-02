import { GENRES } from '../catalog/genres';
import { GENRE_TRIM } from '../catalog/loudness';
import { CHANNELS, MELODIC_CHANNELS, type ChannelId } from '../core/channels';
import { DELAY_TIMES, resolveFx, type FxSettings } from '../core/fx';
import { clamp, clamp01, dbToGain, lerp } from '../core/math';
import { isAudible, NEUTRAL_LEVEL, type Session } from '../core/session';
import type { MixerState, StripState } from './mixer';

/** Shared balance between the channels in dB. Genres add their own offsets. */
const BALANCE: Record<ChannelId, number> = {
  drums: -8,
  perc: -6,
  bass: -0.5,
  chords: -8,
  pad: -10,
  arp: -3.5,
  lead: -4,
  atmos: -9,
};

/** How much every channel sends into reverb and echo before anybody touches a knob. */
const SENDS: Record<ChannelId, readonly [reverb: number, delay: number]> = {
  drums: [0.045, 0],
  perc: [0.2, 0.05],
  bass: [0, 0],
  chords: [0.42, 0.16],
  pad: [0.5, 0.04],
  arp: [0.36, 0.46],
  lead: [0.36, 0.36],
  atmos: [0, 0],
};

/** A knob from -1 to 1 around a given amount: fully left is none, fully right is plenty. */
const nudge = (amount: number, knob: number): number =>
  knob < 0 ? amount * (1 + knob) : amount + knob * (1 - amount) * 0.9;

export const resolveTempo = (session: Session): number =>
  session.overrides.tempo ?? GENRES[session.genre].bpm;

export const sessionFx = (session: Session): FxSettings =>
  resolveFx(GENRES[session.genre].fx, session.overrides.fx);

/** Octaves that Brightness shifts every filter. */
export const brightnessOctaves = (session: Session): number => (session.macros.brightness - 0.5) * 2.6;

export function pumpDepth(session: Session): number {
  return clamp(sessionFx(session).pump * (0.7 + session.macros.energy * 0.45), 0, 0.92);
}

/** Translate a session into numbers for the mixer. Pure, so it can be tested and reused offline. */
export function mixerState(session: Session): MixerState {
  const genre = GENRES[session.genre];
  const fx = sessionFx(session);
  const { macros, master } = session;
  const retroCrush = clamp01((macros.retro - 0.45) / 0.55) * 0.35;

  const strip = (id: ChannelId): StripState => {
    const mix = session.mix[id];
    const shape = MELODIC_CHANNELS.includes(id as never) ? session.shape[id as 'lead'] : undefined;
    const [reverb, delay] = SENDS[id];
    const level = isAudible(session.mix, id)
      ? (mix.level / NEUTRAL_LEVEL) ** 1.7 * dbToGain(BALANCE[id] + (genre.mix?.[id] ?? 0))
      : 0;
    return {
      level,
      pan: mix.pan,
      reverb: nudge(reverb, shape?.reverb ?? 0),
      delay: nudge(delay, shape?.delay ?? 0),
      drive: Math.max(0, shape?.drive ?? 0),
    };
  };

  const volume = master.volume ** 1.6;
  const strips = Object.fromEntries(CHANNELS.map((id) => [id, strip(id)])) as MixerState['strips'];
  // The atmosphere bypasses the master section, so it gets the volume here.
  strips.atmos.level *= volume;

  return {
    strips,
    crush: clamp01(fx.crush + retroCrush),
    chorus: clamp01(fx.chorus * lerp(1, 0.4, macros.retro)),
    wow: clamp01(fx.wow * (0.6 + macros.warmth * 0.8)),
    width: fx.width * 2,
    reverb: fx.reverb ** 1.4 * lerp(0.08, 2.1, macros.space ** 1.2),
    reverbSize: clamp01(fx.reverbSize * lerp(0.6, 1.3, macros.space)),
    delay: fx.delay * lerp(0.1, 1.15, macros.space),
    delayFeedback: clamp(fx.delayFeedback * lerp(0.7, 1.15, macros.space), 0, 0.88),
    delaySeconds: (DELAY_TIMES[fx.delayTime].steps * 15) / resolveTempo(session),
    drive: clamp01(fx.drive * lerp(0.4, 1.6, macros.warmth)),
    low: master.low * 9 + (macros.warmth - 0.35) * 3,
    mid: master.mid * 8,
    high: master.high * 9 + (macros.brightness - 0.5) * 7 - (macros.warmth - 0.35) * 2.5,
    volume: volume * dbToGain(GENRE_TRIM[session.genre] ?? 0),
  };
}
