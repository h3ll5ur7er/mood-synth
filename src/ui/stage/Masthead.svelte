<script lang="ts">
  import Heart from '@lucide/svelte/icons/heart';
  import Maximize from '@lucide/svelte/icons/maximize';
  import Share2 from '@lucide/svelte/icons/share-2';
  import { layout } from '../../state/layout.svelte';
  import { library } from '../../state/library.svelte';
  import { studio } from '../../state/studio.svelte';
  import { shareTrack } from '../share';
  import { notify } from '../toast.svelte';

  const energy = $derived(studio.session.macros.energy);
  const longestWord = $derived(Math.max(...studio.song.title.split(' ').map((word) => word.length)));

  function toggleSaved(): void {
    notify(library.toggleTrack(studio.session) ? 'Saved to your library' : 'Removed from your library');
  }
  function goImmersive(): void {
    layout.immersive = true;
    void document.documentElement.requestFullscreen?.().catch(() => {
      // Phones without fullscreen still get the clean picture.
    });
  }
</script>

<header style:--energy={energy}>
  <h1 style:--letters={studio.song.title.length} style:--longest-word={longestWord}>
    {#each studio.song.title.split(' ') as word, i (i)}{#if i}{' '}{/if}<span>{word}</span>{/each}
  </h1>
  <p>
    <button onclick={() => layout.open('genres')}>{studio.genre.name}</button>
    <span class="key-name">{studio.keyName}</span>
    <span class="numbers">{Math.round(studio.tempo)} BPM</span>
  </p>
  <div class="actions">
    <button
      class="key icon"
      aria-pressed={studio.saved}
      aria-label="Save this track"
      title="Save this track (S)"
      onclick={toggleSaved}
    >
      <Heart size="1.2rem" fill={studio.saved ? 'currentColor' : 'none'} />
    </button>
    <button
      class="key icon"
      aria-label="Share this track"
      title="Share this track"
      onclick={() => void shareTrack()}
    >
      <Share2 size="1.2rem" />
    </button>
    <button
      class="key icon wide-only"
      aria-label="Picture only"
      title="Picture only (F)"
      onclick={goImmersive}
    >
      <Maximize size="1.2rem" />
    </button>
  </div>
</header>

<style>
  header {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 1rem;
    padding: clamp(0.9rem, 2.6cqi, 2rem) clamp(1rem, 2.8cqi, 2.2rem) 2.5rem;
    background: linear-gradient(color-mix(in srgb, var(--bg) 78%, transparent), transparent);
    pointer-events: none;
  }
  button {
    pointer-events: auto;
  }
  /* The name gets wider and heavier as the music gets wilder. Its size leaves room for the widest
     state, so the map below never moves while a finger is on it. */
  h1 {
    --letter: 0.8;
    font-family: var(--display);
    font-size: clamp(1.6rem, (100cqi - 15rem) / (var(--letters) * var(--letter)), 5.4rem);
    font-weight: calc(380 + var(--energy) * 470);
    font-stretch: calc(64% + var(--energy) * 62%);
    line-height: 0.94;
    letter-spacing: -0.015em;
    white-space: nowrap;
    transition:
      font-weight 0.5s var(--ease),
      font-stretch 0.5s var(--ease);
  }
  /* One line, always. The name of the key is the part that may be cut short. */
  p {
    grid-row: 2;
    grid-column: 1 / -1;
    display: flex;
    gap: 1rem;
    margin-top: 0.7rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .key-name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  p button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--lit);
    font-weight: 700;
    text-decoration: underline;
    text-decoration-thickness: 0.1em;
    text-underline-offset: 0.22em;
  }
  .actions {
    grid-row: 1;
    grid-column: 2;
    display: flex;
    gap: 0.5rem;
  }
  @container stage (height < 21rem) {
    h1 {
      font-size: clamp(1.2rem, (100cqi - 11rem) / (var(--letters) * var(--letter)), 2.6rem);
    }
    p {
      margin-top: 0.35rem;
    }
    header {
      padding-bottom: 1rem;
    }
  }
  @container stage (width < 30rem) and (height >= 21rem) {
    h1 {
      font-size: clamp(1.6rem, (100cqi - 9.5rem) / (var(--longest-word) * var(--letter)), 2.5rem);
    }
    h1 span {
      display: block;
    }
  }
  @container stage (width < 30rem) {
    .wide-only {
      display: none;
    }
    p {
      font-size: 0.9375rem;
      gap: 0.8rem;
    }
  }
</style>
