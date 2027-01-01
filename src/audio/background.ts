import { encodeWav } from './wav';

/*
 * Browsers only show lock-screen controls and keep audio alive in the background for media
 * elements, and Web Audio alone does not count as one. A nearly silent loop plays along to claim
 * that place.
 */

export interface MediaControls {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

interface AudioSessionNavigator extends Navigator {
  audioSession?: { type: string };
}

const KEEP_ALIVE_SECONDS = 10;

export class BackgroundAudio {
  #element: HTMLAudioElement | null = null;
  #controls: MediaControls;
  #wanted = false;

  constructor(controls: MediaControls) {
    this.#controls = controls;
    // iOS: play through the mute switch and go on when the screen locks.
    const { audioSession } = navigator as AudioSessionNavigator;
    if (audioSession) audioSession.type = 'playback';
  }

  #create(): HTMLAudioElement {
    const rate = 8000;
    // A level of -80 dB is inaudible, yet not the digital silence that some browsers skip.
    const hush = Float32Array.from(
      { length: rate * KEEP_ALIVE_SECONDS },
      () => (Math.random() - 0.5) * 0.0002,
    );
    const element = new Audio(URL.createObjectURL(encodeWav([hush], rate)));
    element.loop = true;
    // The system pauses media when headphones are unplugged or another app takes over. Follow it,
    // or the music would carry on through the loudspeaker.
    element.onpause = () => {
      if (this.#wanted) this.#controls.onPause();
    };
    return element;
  }

  /** Call from within a user gesture. */
  start(): void {
    this.#element ??= this.#create();
    this.#wanted = true;
    void this.#element.play().catch(() => {
      // Without it the music still plays, only the lock-screen controls are missing.
    });
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = 'playing';
    const actions: [MediaSessionAction, () => void][] = [
      ['play', this.#controls.onPlay],
      ['pause', this.#controls.onPause],
      ['stop', this.#controls.onPause],
      ['nexttrack', this.#controls.onNext],
      ['previoustrack', this.#controls.onPrevious],
    ];
    for (const [action, handler] of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Not every browser knows every action.
      }
    }
  }

  stop(): void {
    this.#wanted = false;
    this.#element?.pause();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  }

  describe(title: string, artist: string, album: string): void {
    if (!('mediaSession' in navigator)) return;
    const icon = (size: number): MediaImage => ({
      src: new URL(`icons/icon-${size}.png`, document.baseURI).href,
      sizes: `${size}x${size}`,
      type: 'image/png',
    });
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album,
      artwork: [icon(192), icon(512)],
    });
  }
}
