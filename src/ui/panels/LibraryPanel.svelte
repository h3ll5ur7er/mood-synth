<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import Download from '@lucide/svelte/icons/download';
  import Heart from '@lucide/svelte/icons/heart';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import { renderSession } from '../../audio/render';
  import { encodeWav } from '../../audio/wav';
  import { GENRES, type GenreId } from '../../catalog/genres';
  import { PALETTES } from '../../catalog/palettes';
  import { songToMidi } from '../../core/midi';
  import { createPerformance } from '../../core/perform';
  import { decodeSession } from '../../core/share';
  import { titleOf } from '../../core/titles';
  import { library, type SavedTrack } from '../../state/library.svelte';
  import { studio } from '../../state/studio.svelte';
  import Section from '../controls/Section.svelte';
  import { copyText, createLink, download, shareTrack } from '../share';
  import { notify, toast } from '../toast.svelte';

  let code = $state('');
  let exporting = $state<number | null>(null);
  let abort: AbortController | null = null;

  const recent = $derived(studio.trail.slice(0, 12));
  const fileName = $derived(studio.song.title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-'));
  const swatch = (genre: GenreId): string => {
    const { sky, glow } = PALETTES[GENRES[genre].palette];
    return `linear-gradient(135deg, ${sky[0]}, ${sky[1]} 45%, ${glow[1]})`;
  };

  async function copyLink(): Promise<void> {
    code = await createLink();
    notify((await copyText(code)) ? 'Link copied' : 'Select the link above and copy it');
  }
  async function open(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const session = await decodeSession(code);
    if (!session) return notify('That link or code does not hold a track');
    studio.load(session);
    code = '';
    notify(`Loaded ${titleOf(session.seed)}`);
  }
  async function exportWav(): Promise<void> {
    exporting = 0;
    abort = new AbortController();
    try {
      const buffer = await renderSession(studio.player.bank, studio.session, {
        onProgress: (share) => (exporting = share),
        signal: abort.signal,
      });
      download(
        encodeWav([buffer.getChannelData(0), buffer.getChannelData(1)], buffer.sampleRate),
        `${fileName}.wav`,
      );
      notify('WAV file saved');
    } catch (error) {
      const cancelled = error instanceof DOMException && error.name === 'AbortError';
      notify(cancelled ? 'Export cancelled' : 'The export failed. Try a shorter arrangement.');
    } finally {
      exporting = null;
    }
  }
  function exportMidi(): void {
    const bytes = songToMidi(createPerformance(studio.song, studio.session), studio.tempo);
    download(new Blob([bytes], { type: 'audio/midi' }), `${fileName}.mid`);
    notify('MIDI file saved');
  }
  function backUp(): void {
    download(
      new Blob([JSON.stringify(library.export())], { type: 'application/json' }),
      'mood-synth-library.json',
    );
  }
  async function restore(event: Event & { currentTarget: HTMLInputElement }): Promise<void> {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const added = library.import(JSON.parse(await file.text()));
      notify(added ? `${added} items added` : 'Nothing new in that file');
    } catch {
      notify('That file is not a Mood Synth library');
    }
  }
  function rename(track: SavedTrack): void {
    const name = prompt('Rename this track', track.name);
    if (name) library.renameTrack(track.id, name);
  }
  function remove(track: SavedTrack): void {
    library.removeTrack(track.id);
    toast.show(
      `Deleted ${track.name}`,
      { label: 'Undo', run: () => library.saveTrack(track.session, track.name) },
      6,
    );
  }
</script>

<Section title="Saved tracks">
  {#if library.tracks.length}
    <ul>
      {#each library.tracks as track (track.id)}
        <li>
          <button class="track" onclick={() => studio.load(track.session)}>
            <i style:background={swatch(track.session.genre)}></i>
            <span><strong>{track.name}</strong><small>{GENRES[track.session.genre].name}</small></span>
          </button>
          <button class="key quiet rename" onclick={() => rename(track)}>Rename</button>
          <button class="key quiet icon" aria-label="Delete {track.name}" onclick={() => remove(track)}>
            <Trash2 size="1rem" />
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="note">Press the heart when you like a track. It is kept with every setting, on this device.</p>
    <button
      class="key wide"
      onclick={() => {
        library.toggleTrack(studio.session);
        notify('Saved to your library');
      }}
    >
      <Heart size="1.1rem" />Save “{studio.song.title}”
    </button>
  {/if}
</Section>

{#if recent.length}
  <Section title="Heard before">
    <ul>
      {#each recent as session, i (i)}
        <li>
          <button class="track" onclick={() => studio.load(session)}>
            <i style:background={swatch(session.genre)}></i>
            <span><strong>{titleOf(session.seed)}</strong><small>{GENRES[session.genre].name}</small></span>
          </button>
        </li>
      {/each}
    </ul>
  </Section>
{/if}

<Section title="Share">
  <p class="note">The link holds the whole track: seed, knobs, edits, mix. No account, no upload.</p>
  <div class="row buttons">
    <button class="key" onclick={() => void shareTrack()}><Share2 size="1.1rem" />Share</button>
    <button class="key" onclick={() => void copyLink()}><Copy size="1.1rem" />Copy link</button>
  </div>
  <form onsubmit={(event) => void open(event)}>
    <input
      class="field"
      aria-label="Link or code of a track"
      placeholder="Paste a link or code"
      autocomplete="off"
      spellcheck="false"
      bind:value={code}
    />
    <button class="key" disabled={!code.trim()}>Open</button>
  </form>
</Section>

<Section title="Export">
  {#if exporting !== null}
    <div
      class="progress"
      role="progressbar"
      aria-label="Rendering"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={Math.round(exporting * 100)}
    >
      <div style:transform="scaleX({exporting})"></div>
      <span class="numbers">Rendering, {Math.round(exporting * 100)}%</span>
    </div>
    <button class="key wide" onclick={() => abort?.abort()}>Cancel</button>
  {:else}
    <div class="row buttons">
      <button class="key" onclick={() => void exportWav()}><Download size="1.1rem" />WAV audio</button>
      <button class="key" onclick={exportMidi}><Download size="1.1rem" />MIDI notes</button>
    </div>
    <p class="note after">
      WAV is the full song in CD quality. MIDI has one track per part, ready for your DAW.
    </p>
  {/if}
</Section>

<Section title="Backup">
  <div class="row buttons">
    <button class="key" onclick={backUp}><Download size="1.1rem" />Save library</button>
    <label class="key">
      <Upload size="1.1rem" />Restore<input
        class="visually-hidden"
        type="file"
        accept="application/json,.json"
        onchange={(event) => void restore(event)}
      />
    </label>
  </div>
</Section>

<style>
  ul {
    display: grid;
    gap: 0.35rem;
  }
  li {
    display: flex;
    align-items: center;
  }
  .track {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.35rem;
    border: 0;
    border-radius: var(--radius);
    background: none;
    text-align: left;
  }
  .track i {
    flex: none;
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 0.4rem;
  }
  .track strong,
  .track small {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .track small {
    color: var(--soft);
  }
  @media (hover: hover) {
    .track:hover {
      background: var(--raised);
    }
  }
  .rename {
    padding-inline: 0.5rem;
    font-size: 0.8125rem;
  }
  .buttons {
    margin-top: 0.7rem;
  }
  .buttons .key {
    flex: 1;
    cursor: pointer;
  }
  .buttons label:focus-within {
    outline: 0.16rem solid var(--lit);
    outline-offset: 0.14rem;
  }
  form {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.7rem;
  }
  .wide {
    width: 100%;
    margin-top: 0.7rem;
  }
  .after {
    margin-top: 0.7rem;
  }
  .progress {
    position: relative;
    display: grid;
    place-items: center;
    height: 2.6rem;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--well);
    font-weight: 600;
  }
  .progress div {
    position: absolute;
    inset: 0;
    background: color-mix(in oklab, var(--lit) 34%, var(--well));
    transform-origin: left;
  }
  .progress span {
    position: relative;
  }
</style>
