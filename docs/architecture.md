# Architecture

## One direction of data

```text
ui ──► state/studio ──► audio/player ──► audio/engine ──► speakers
             ▲                │
             └── heard steps ─┘──► visuals
```

The **session** (`core/session.ts`) is the complete description of a piece of music: seed, genre,
macros, edits, mix, soundscape. It is an immutable value. `state/studio.svelte.ts` is the only place
that replaces it. Three features fall out of that:

- _Undo_ is a list of earlier sessions.
- _Sharing_ is the difference to an empty session, compressed into a link (`core/share.ts`).
- _Cheap updates_: the player compares references to tell a knob movement from an edit that needs
  a new composition.

Sessions from links and files are untrusted. `core/sanitize.ts` checks and clamps every field.

## Automatic until you say otherwise

`session.overrides` only holds what the listener decided. A missing value means "auto" and is filled
in by the genre, the seed or the macros. That is why every section in the interface has an _Auto_
button, and why switching genre can drop the edits that no longer fit and keep the locked ones.

## Composing and performing

`compose()` makes all decisions that give a track its identity: key, motifs, patterns, instruments.
Each ingredient draws from its own random stream, so re-rolling the bassline leaves the melody alone.

`performStep()` says what happens in one sixteenth. It is a pure function of song, macros and
position, which makes jumping, looping and exporting trivial: there is no hidden playback state.

Harmony is expressed in degrees of a seven-note scale. Pentatonic and folk scales are subsets that
only restrict the melody. Chords of a progression are voiced together so that the notes move as
little as possible. Euphoria picks scale and progression from lists ordered from dark to bright, and
is read once per bar, so chords never change in the middle of one.

## Sound

- **Sources.** Native oscillators and FM pairs, plus instruments rendered once into buffers by the
  DSP code: detuned ensembles that loop without a seam, struck objects as decaying partials, plucked
  strings after Karplus and Strong. Rendering happens in workers.
- **Desk.** Channel strips with sends, a filter that follows the song sections, sidechain pump, tape
  wow, chorus, width, convolution reverb with generated rooms, ping-pong echo, master EQ, saturation,
  compressor and limiter. The signal flow is drawn in `audio/mixer.ts`.
- **Loudness.** `npm run calibrate` renders every instrument and every genre in a headless browser,
  measures them after ITU-R BS.1770 and writes the corrections to `catalog/loudness.ts`.
  `node tools/stems.mjs` prints the balance inside each genre.

## Timing and the background

A worker ticks every 25 ms. The player plans the next 160 ms with sample accuracy, or 2.5 s while the
page is hidden. Each planned step is also queued with the time at which it becomes audible, including
the latency of the device. The picture takes steps from that queue, so light and sound agree even
over Bluetooth.

Browsers only grant lock-screen controls and background playback to media elements. A nearly silent
audio element plays along to claim them (`audio/background.ts`).

## Picture

Every scene is one fragment shader in `visuals/scenes`, wrapped by `common.glsl` and `finish.glsl`.
The renderer draws at most 1.5 megapixels, lowers that when frames get slow and crossfades between
scenes. Notes are drawn on top as instanced quads.

The palette of a scene also colours the interface. `visuals/theme.ts` keeps the hues and sets lightness
by role in OKLCH. Unit tests check the contrast of all palettes in both appearances.

## Layout

`state/layout.svelte.ts` decides between three layouts and how many panels fit. The root font size
grows with the screen, so a 4K display on the wall is readable from the sofa.
