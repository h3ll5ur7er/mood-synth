<script lang="ts">
  import Dices from '@lucide/svelte/icons/dices';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import SkipBack from '@lucide/svelte/icons/skip-back';
  import SkipForward from '@lucide/svelte/icons/skip-forward';
  import { studio } from '../state/studio.svelte';
</script>

<div class="transport" role="group" aria-label="Transport">
  <button
    class="key side"
    aria-label="Previous track"
    title="Previous track (P)"
    disabled={!studio.canGoBack}
    onclick={() => studio.previousTrack()}
  >
    <SkipBack size="1.3rem" />
  </button>
  <button
    class="key primary play"
    aria-label={studio.playing ? 'Pause' : 'Play'}
    title="Play or pause (Space)"
    aria-busy={studio.loading}
    onclick={() => studio.toggle()}
  >
    {#if studio.loading}
      <span class="spin"><LoaderCircle size="1.8rem" /></span>
    {:else if studio.playing}
      <Pause size="1.8rem" fill="currentColor" strokeWidth={1} />
    {:else}
      <Play size="1.8rem" fill="currentColor" strokeWidth={1} />
    {/if}
  </button>
  <button
    class="key side"
    aria-label="New track"
    title="New track, same settings (N)"
    onclick={() => studio.newTrack()}
  >
    <SkipForward size="1.3rem" />
  </button>
  <button class="key side" aria-label="Surprise me" title="Surprise me (R)" onclick={() => studio.surprise()}>
    <Dices size="1.3rem" />
  </button>
</div>

<style>
  .transport {
    display: flex;
    align-items: stretch;
    gap: 0.5rem;
  }
  .key {
    height: var(--transport-height, 3.6rem);
    padding: 0;
  }
  .side {
    flex: 1 1 3.1rem;
    min-width: 2.9rem;
    max-width: 5rem;
  }
  .play {
    flex: 2 1 5.6rem;
    min-width: 5rem;
  }
  .spin {
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to {
      rotate: 1turn;
    }
  }
</style>
