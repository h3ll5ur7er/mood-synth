<script lang="ts">
  import { onMount } from 'svelte';
  import { layout } from '../../state/layout.svelte';
  import { preferences } from '../../state/preferences.svelte';
  import { studio } from '../../state/studio.svelte';
  import { Renderer } from '../../visuals/renderer';
  import { Signals } from '../../visuals/signals';
  import { createTheme } from '../../visuals/theme';
  import Masthead from './Masthead.svelte';
  import MoodField from './MoodField.svelte';

  let { sheet = false }: { sheet?: boolean } = $props();

  let host: HTMLElement;
  let canvas: HTMLCanvasElement;
  let renderer = $state.raw<Renderer | null>(null);
  let clock = 0;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let systemCalm = $state(reducedMotion.matches);
  const calm = $derived(preferences.calm || systemCalm);
  const signals = new Signals();

  /** Everything on top of the picture stays light on dark, also when the panels are light. */
  const overlayColors = $derived(
    Object.entries(createTheme(studio.palette, 'dark'))
      .map(([name, value]) => `--${name}:${value}`)
      .join(';'),
  );

  const IDLE_FRAME_MS = 1000 / 30;

  onMount(() => {
    try {
      renderer = new Renderer(canvas);
    } catch {
      renderer = null; // The CSS gradient behind the canvas takes over.
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) renderer?.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(canvas);
    const onMotion = () => (systemCalm = reducedMotion.matches);
    reducedMotion.addEventListener('change', onMotion);

    let last = performance.now();
    let wasPlaying = false;
    let request = requestAnimationFrame(frame);

    function frame(time: number): void {
      request = requestAnimationFrame(frame);
      const { playing, player } = studio;
      // Nothing moves fast while the music rests, so half the frames will do.
      if (!playing && time - last < IDLE_FRAME_MS) return;
      const delta = Math.min((time - last) / 1000, 0.3);
      last = time;
      if (playing && !wasPlaying) signals.notes = [];
      wasPlaying = playing;
      if (playing) {
        for (const step of player.takeDue()) {
          signals.hear(step);
          studio.hear(step);
        }
        clock = player.now;
      } else {
        clock += delta;
      }
      signals.energy = studio.session.macros.energy;
      signals.update(delta, clock, player.analyser, playing);
      host.style.setProperty('--kick', signals.kick.toFixed(3));
      renderer?.draw(signals, delta, clock);
    }

    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      reducedMotion.removeEventListener('change', onMotion);
      renderer?.dispose();
    };
  });

  $effect(() => {
    signals.calm = calm;
  });
  $effect(() => {
    if (!renderer) return;
    renderer.quality = preferences.quality;
    renderer.showNotes = preferences.notes;
  });
  $effect(() => {
    renderer?.setPalette(studio.palette);
    void renderer?.setScene(studio.scene);
  });
</script>

<main
  class={['stage', { sheet }]}
  bind:this={host}
  style:--sky-top={studio.palette.sky[0]}
  style:--sky-middle={studio.palette.sky[1]}
  style:--sky-low={studio.palette.sky[2]}
>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  {#if layout.immersive}
    <button class="return" aria-label="Show the controls" onclick={() => (layout.immersive = false)}></button>
  {:else}
    <div class="overlay" style={overlayColors}>
      <Masthead />
      <MoodField />
    </div>
  {/if}
</main>

<style>
  .stage {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    background: linear-gradient(var(--sky-top), var(--sky-middle) 60%, var(--sky-low));
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  /* The scene centres itself in what the sheet leaves open, with a little left for its round corners. */
  .sheet canvas {
    height: calc(100% - var(--sheet-height, 0px) + 1rem);
  }
  /* Everything on the picture adapts to this box, which is what an open sheet leaves uncovered. */
  .overlay {
    container: stage / size;
    --edge: color-mix(in oklab, var(--well) 72%, black);
    color: var(--ink);
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: auto 1fr;
    padding-top: var(--safe-top);
  }
  .sheet .overlay {
    bottom: var(--sheet-height, 0);
  }
  .return {
    position: absolute;
    inset: 0;
    width: 100%;
    border: 0;
    background: none;
  }
</style>
