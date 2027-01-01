# Mood Synth

A generative music instrument for the browser. Pick a mood, press play, then drag anywhere on the
picture: left to right is dark to happy, bottom to top is calm to wild, and the music follows your
finger. It never repeats and never runs out.

![The studio on a 4K screen](docs/wall.jpg)

|                                                             |                                                        |                                              |
| ----------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------- |
| ![The mood field on a phone](public/screenshots/narrow.jpg) | ![Genres as a shelf of records](docs/phone-genres.jpg) | ![The eight big knobs](docs/phone-shape.jpg) |

## What it does

- **42 genres**, from synthwave, trance and drum and bass to amapiano, bossa nova, dub techno and deep sleep.
- **53 moods** on one continuous map. Everything between them is playable too.
- **Everything adjustable**: eight big knobs, 75 instruments, 13 drum kits, a step sequencer, bass and
  chord editors, key, scale and progression, song structure, mixer, ten effects, 14 soundscapes,
  13 living pictures and 41 colour schemes. Whatever you leave alone stays automatic.
- **Re-roll one ingredient** and keep the rest. Lock a group and take it along to the next genre.
- **Journeys** move the mood on their own: deep work, workout, wind down, or a route you draw by hand.
  A sleep timer fades out at the end.
- **Share a track as a link.** The link contains the whole piece. Export it as WAV or MIDI.
- **An app**: installs on phones and desktops, works offline, keeps playing with the screen off and
  listens to the media keys.
- **Every screen**: a sheet-based layout on phones, a full studio with four panels on a 4K wall.

There are no samples and no server. Every sound is synthesised on your device.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
```

| Command             | What it does                                                   |
| ------------------- | -------------------------------------------------------------- |
| `npm run build`     | Production build in `dist/`, including the service worker      |
| `npm run preview`   | Serve the build under `/mood-synth/`, like GitHub Pages does   |
| `npm test`          | Unit tests: theory, composer, DSP, sessions, themes            |
| `npm run test:e2e`  | Browser tests against the build. Run `npm run build` first     |
| `npm run check`     | Types of TypeScript and Svelte files                           |
| `npm run lint`      | Prettier and ESLint. `npm run format` fixes what it can        |
| `npm run calibrate` | Measure and balance the loudness of all instruments and genres |

## Deploy it

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**. This is needed once.
2. Push to the default branch.

The workflow lints, type-checks, tests and builds every push. On the default branch it then publishes
the very build that was tested. The build uses relative paths, so it also works on a custom domain or
in any folder of a static host.

## How it works

```text
seed + genre + edits ──► compose() ──► Song
                                        │
macros + song position ─────────────────┴──► performStep() ──► notes, drums, transitions
                                                                  │
                                         ┌────────────────────────┼───────────────────┐
                                     Web Audio engine        MIDI and WAV         the picture
```

- `src/core` is the musician. Pure TypeScript without browser APIs: a seed always gives the same
  song. Harmony lives in scale degrees, so any combination of edits stays in key. ESLint keeps this
  folder pure.
- `src/catalog` is the record collection: genres, moods, instruments, kits and palettes as plain data.
- `src/audio` turns events into sound. `dsp/` renders drums, strings, pianos and soundscapes in workers,
  `mixer.ts` is the desk, `player.ts` the transport.
- `src/visuals` draws the WebGL scenes and derives the interface colours from the palette.
- `src/state` holds the session, an immutable value that every action replaces. Undo, sharing and
  persistence follow from that.
- `src/ui` is Svelte 5.

More detail is in [docs/architecture.md](docs/architecture.md).

### Add a genre

Genres read like tracker rows. Copy an entry in `src/catalog/genres/`, change it, and it shows up
everywhere:

```ts
beats: [{ kick: 'X... X... X... X...', clap: '.... X... .... X...', open: '..x. ..x. ..x. ..x.' }],
bass: ['R-.R -.R- R-.R -.R-'],
chords: ['X..X ..X. .X.. X...'],
```

The tests check every pattern and play every genre at the extremes of every knob. Afterwards run
`npm run calibrate`, so the newcomer is as loud as the others.

## Licence

MIT. The fonts Anybody and Instrument Sans are under the SIL Open Font License.
