export const CHANNELS = ['drums', 'perc', 'bass', 'chords', 'pad', 'arp', 'lead', 'atmos'] as const;
export type ChannelId = (typeof CHANNELS)[number];

/** Channels that play pitched instruments. */
export const MELODIC_CHANNELS = ['bass', 'chords', 'pad', 'arp', 'lead'] as const;
export type MelodicChannel = (typeof MELODIC_CHANNELS)[number];

export const CHANNEL_NAMES: Record<ChannelId, string> = {
  drums: 'Drums',
  perc: 'Percussion',
  bass: 'Bass',
  chords: 'Chords',
  pad: 'Pad',
  arp: 'Arp',
  lead: 'Lead',
  atmos: 'Atmosphere',
};

export const DRUM_VOICES = [
  'kick',
  'snare',
  'clap',
  'hat',
  'open',
  'ride',
  'crash',
  'tom',
  'rim',
  'shaker',
  'conga',
  'bongo',
  'cowbell',
] as const;
export type DrumVoice = (typeof DRUM_VOICES)[number];

export const DRUM_VOICE_NAMES: Record<DrumVoice, string> = {
  kick: 'Kick',
  snare: 'Snare',
  clap: 'Clap',
  hat: 'Hat',
  open: 'Open hat',
  ride: 'Ride',
  crash: 'Crash',
  tom: 'Tom',
  rim: 'Rim',
  shaker: 'Shaker',
  conga: 'Conga',
  bongo: 'Bongo',
  cowbell: 'Cowbell',
};

const PERCUSSION: ReadonlySet<DrumVoice> = new Set(['rim', 'shaker', 'conga', 'bongo', 'cowbell']);

/** Kit pieces run through the drum bus, hand percussion has a fader of its own. */
export const channelOfVoice = (voice: DrumVoice): 'drums' | 'perc' =>
  PERCUSSION.has(voice) ? 'perc' : 'drums';
