import { clamp } from '../core/math';

/** Encode audio as a 16-bit PCM WAV file with triangular dither. */
export function encodeWav(channels: readonly Float32Array[], sampleRate: number): Blob {
  const count = channels.length;
  const frames = channels[0]?.length ?? 0;
  const bytes = new ArrayBuffer(44 + frames * count * 2);
  const view = new DataView(bytes);
  const text = (offset: number, value: string): void => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * count * 2, true);
  const samples = new Int16Array(bytes, 44);
  let index = 0;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < count; channel++) {
      const dither = (Math.random() - Math.random()) / 32768;
      const value = (channels[channel] as Float32Array)[frame] as number;
      samples[index++] = Math.round(clamp(value + dither, -1, 1) * 32767);
    }
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
