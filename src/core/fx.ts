export const DELAY_TIMES = {
  '1/16': { name: '1/16', steps: 1 },
  '1/8': { name: '1/8', steps: 2 },
  '1/8d': { name: '1/8 dotted', steps: 3 },
  '1/4': { name: '1/4', steps: 4 },
  '1/4d': { name: '1/4 dotted', steps: 6 },
  '1/2': { name: '1/2', steps: 8 },
} as const;
export type DelayTime = keyof typeof DELAY_TIMES;
export const DELAY_TIME_IDS = Object.keys(DELAY_TIMES) as DelayTime[];

/** Everything after the instruments. All numbers run from 0 to 1. */
export interface FxSettings {
  /** How far the kick pushes the music down. */
  pump: number;
  drive: number;
  crush: number;
  /** Unsteady tape speed. */
  wow: number;
  chorus: number;
  /** 0.5 is the natural stereo image. */
  width: number;
  reverb: number;
  reverbSize: number;
  delay: number;
  delayFeedback: number;
  delayTime: DelayTime;
}

export type FxKnob = Exclude<keyof FxSettings, 'delayTime'>;

export const FX_KNOBS: Record<FxKnob, { name: string; hint: string }> = {
  reverb: { name: 'Reverb', hint: 'How much room' },
  reverbSize: { name: 'Room size', hint: 'Booth to cathedral' },
  delay: { name: 'Echo', hint: 'How loud the echoes are' },
  delayFeedback: { name: 'Repeats', hint: 'How long the echoes last' },
  pump: { name: 'Pump', hint: 'The kick ducks the music' },
  drive: { name: 'Drive', hint: 'Saturation on everything' },
  crush: { name: 'Crush', hint: 'Fewer bits' },
  wow: { name: 'Tape wow', hint: 'Unsteady tape speed' },
  chorus: { name: 'Chorus', hint: 'Shimmering width' },
  width: { name: 'Width', hint: 'Mono to wide' },
};

export const DEFAULT_FX: FxSettings = {
  pump: 0.3,
  drive: 0.2,
  crush: 0,
  wow: 0,
  chorus: 0.1,
  width: 0.5,
  reverb: 0.45,
  reverbSize: 0.5,
  delay: 0.3,
  delayFeedback: 0.42,
  delayTime: '1/8d',
};

/** What the FX rack shows: the listener's choice, else the genre's, else the default. */
export const resolveFx = (genre: Partial<FxSettings>, own: Partial<FxSettings> = {}): FxSettings => ({
  ...DEFAULT_FX,
  ...genre,
  ...own,
});
