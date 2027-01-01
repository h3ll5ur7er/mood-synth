import { CHANNEL_NAMES, channelOfVoice, type ChannelId, type DrumVoice } from './channels';
import { clamp } from './math';
import { performSong, type Performance } from './perform';

const TICKS_PER_BEAT = 480;
const TICKS_PER_STEP = TICKS_PER_BEAT / 4;
const DRUM_CHANNEL = 9;

/** General MIDI percussion. */
const DRUM_NOTES: Record<DrumVoice, number> = {
  kick: 36,
  snare: 38,
  clap: 39,
  hat: 42,
  open: 46,
  ride: 51,
  crash: 49,
  tom: 45,
  rim: 37,
  shaker: 82,
  conga: 63,
  bongo: 60,
  cowbell: 56,
};

const TRACKS: readonly { id: ChannelId; channel: number; program: number }[] = [
  { id: 'drums', channel: DRUM_CHANNEL, program: 0 },
  { id: 'perc', channel: DRUM_CHANNEL, program: 0 },
  { id: 'bass', channel: 0, program: 38 },
  { id: 'chords', channel: 1, program: 4 },
  { id: 'pad', channel: 2, program: 89 },
  { id: 'arp', channel: 3, program: 81 },
  { id: 'lead', channel: 4, program: 80 },
];

interface TimedMessage {
  tick: number;
  bytes: number[];
}

function variableLength(value: number): number[] {
  const bytes = [value & 0x7f];
  for (let rest = value >> 7; rest > 0; rest >>= 7) bytes.unshift((rest & 0x7f) | 0x80);
  return bytes;
}

const text = (value: string): number[] => [...new TextEncoder().encode(value)];
const uint32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const meta = (type: number, data: number[]): number[] => [
  0xff,
  type,
  ...variableLength(data.length),
  ...data,
];

function trackChunk(messages: TimedMessage[]): number[] {
  let previous = 0;
  const body = messages
    .sort((a, b) => a.tick - b.tick)
    .flatMap(({ tick, bytes }) => {
      const delta = variableLength(tick - previous);
      previous = tick;
      return [...delta, ...bytes];
    });
  body.push(0, ...meta(0x2f, []));
  return [...text('MTrk'), ...uint32(body.length), ...body];
}

/** Render a whole song as a Standard MIDI File, type 1 with one track per channel. */
export function songToMidi(performance: Performance, bpm: number): Uint8Array<ArrayBuffer> {
  const messages = new Map<ChannelId, TimedMessage[]>(TRACKS.map((track) => [track.id, []]));
  const channelNumber = new Map(TRACKS.map((track) => [track.id, track.channel]));

  const addNote = (
    id: ChannelId,
    midi: number,
    startStep: number,
    length: number,
    velocity: number,
  ): void => {
    const channel = channelNumber.get(id) ?? 0;
    const key = clamp(Math.round(midi), 0, 127);
    const tick = Math.max(0, Math.round(startStep * TICKS_PER_STEP));
    const end = tick + Math.max(10, Math.round(length * TICKS_PER_STEP) - 1);
    const force = clamp(Math.round(velocity * 110), 1, 127);
    messages
      .get(id)
      ?.push({ tick, bytes: [0x90 | channel, key, force] }, { tick: end, bytes: [0x80 | channel, key, 0] });
  };

  for (const events of performSong(performance)) {
    for (const note of events.notes) {
      addNote(note.channel, note.midi, events.songStep + note.at, note.length, note.velocity);
    }
    for (const hit of events.drums) {
      addNote(channelOfVoice(hit.voice), DRUM_NOTES[hit.voice], events.songStep + hit.at, 0.5, hit.velocity);
    }
  }

  const tempo = Math.round(60_000_000 / bpm);
  const conductor = trackChunk([
    { tick: 0, bytes: meta(0x03, text(performance.song.title)) },
    { tick: 0, bytes: meta(0x51, [(tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255]) },
    { tick: 0, bytes: meta(0x58, [4, 2, 24, 8]) },
    ...performance.song.sections.map((section) => ({
      tick: section.start * 16 * TICKS_PER_STEP,
      bytes: meta(0x06, text(performance.song.genre.labels?.[section.kind] ?? section.kind)),
    })),
  ]);
  const used = TRACKS.filter((track) => messages.get(track.id)?.length);
  const tracks = used.map(({ id, channel, program }) =>
    trackChunk([
      { tick: 0, bytes: meta(0x03, text(CHANNEL_NAMES[id])) },
      ...(channel === DRUM_CHANNEL ? [] : [{ tick: 0, bytes: [0xc0 | channel, program] }]),
      ...(messages.get(id) ?? []),
    ]),
  );
  const header = [
    ...text('MThd'),
    ...uint32(6),
    0,
    1,
    0,
    tracks.length + 1,
    TICKS_PER_BEAT >> 8,
    TICKS_PER_BEAT & 255,
  ];
  return Uint8Array.from([...header, ...conductor, ...tracks.flat()]);
}
