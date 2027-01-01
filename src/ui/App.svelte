<script lang="ts">
  import { onMount } from 'svelte';
  import { MOODS } from '../catalog/moods';
  import { decodeSession } from '../core/share';
  import { titleOf } from '../core/titles';
  import { pwa } from '../pwa/pwa.svelte';
  import { layout } from '../state/layout.svelte';
  import { preferences } from '../state/preferences.svelte';
  import { studio } from '../state/studio.svelte';
  import { createTheme } from '../visuals/theme';
  import Deck from './Deck.svelte';
  import Navigation from './Navigation.svelte';
  import PanelHost from './PanelHost.svelte';
  import { handleShortcut } from './shortcuts';
  import Stage from './stage/Stage.svelte';
  import Toast from './Toast.svelte';
  import { notify, toast } from './toast.svelte';
  import { keepAwake } from './wake-lock';

  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  let prefersDark = $state(systemDark.matches);
  const appearance = $derived(
    preferences.appearance === 'auto' ? (prefersDark ? 'dark' : 'light') : preferences.appearance,
  );
  const sheet = $derived(layout.mode === 'phone' && layout.visible.length > 0);
  let sheetHeight = $state(0);
  const shownSheetHeight = $derived(sheetHeight || layout.height * 0.56);

  $effect(() => {
    const root = document.documentElement;
    const theme = createTheme(studio.palette, appearance);
    for (const [name, value] of Object.entries(theme)) root.style.setProperty(`--${name}`, value);
    root.dataset.appearance = appearance;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.panel);
  });
  $effect(() => {
    document.documentElement.style.fontSize = `${layout.rem}px`;
  });
  $effect(() => preferences.persist());
  $effect(() => keepAwake(preferences.awake && studio.playing));
  $effect(() => {
    document.title = studio.playing ? `${studio.song.title} · Mood Synth` : 'Mood Synth';
  });
  $effect(() => {
    if (studio.error) notify(`Sound could not start: ${studio.error}`);
  });
  $effect(() => {
    if (pwa.updateReady)
      toast.show('A new version is ready', { label: 'Reload', run: () => void pwa.update() }, 60);
  });

  /** Tracks arrive in the hash, app shortcuts in the query. */
  async function readAddress(): Promise<void> {
    const url = new URL(location.href);
    const shared = url.hash.startsWith('#t=') ? await decodeSession(url.hash) : null;
    const mood = url.searchParams.get('mood');
    if (shared) {
      studio.load(shared);
      notify(`${titleOf(shared.seed)} is ready. Press play.`);
    } else if (url.hash.startsWith('#t=')) {
      notify('That link does not hold a track');
    } else if (mood && mood in MOODS) {
      studio.pickMood(mood);
    } else if (url.searchParams.has('surprise')) {
      studio.surprise();
    }
    if (url.hash || url.search) history.replaceState(null, '', url.pathname);
  }

  onMount(() => {
    requestAnimationFrame(() => (document.documentElement.dataset.ready = ''));
    const onScheme = () => (prefersDark = systemDark.matches);
    const onFullscreen = () => {
      if (!document.fullscreenElement) layout.immersive = false;
    };
    const onHash = () => void readAddress();
    systemDark.addEventListener('change', onScheme);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('hashchange', onHash);
    void readAddress().then(() => studio.player.warmUp());
    return () => {
      systemDark.removeEventListener('change', onScheme);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('hashchange', onHash);
    };
  });

  $effect(() => {
    if (!layout.immersive && document.fullscreenElement) void document.exitFullscreen();
  });
</script>

<svelte:window onkeydown={handleShortcut} />

<div class={['app', layout.mode, { immersive: layout.immersive }]}>
  {#if !layout.immersive && layout.mode !== 'phone'}<Navigation />{/if}
  <div class="middle" style:--sheet-height={sheet ? `${shownSheetHeight}px` : '0px'}>
    <Stage {sheet} />
    {#if !layout.immersive}
      <div class="panels">
        {#each layout.visible as id (id)}
          <PanelHost
            {id}
            onresize={sheet ? (height) => (sheetHeight = Math.min(height, layout.height * 0.76)) : undefined}
          />
        {/each}
      </div>
    {/if}
  </div>
  {#if !layout.immersive}
    <Deck compact={sheet} />
    {#if layout.mode === 'phone'}<Navigation />{/if}
  {/if}
</div>
<Toast />

<style>
  .app {
    display: grid;
    height: 100dvh;
    background: var(--bg);
  }
  .desk {
    grid-template: 'rail middle' minmax(0, 1fr) 'deck deck' auto / 5rem minmax(0, 1fr);
  }
  .app > :global(footer) {
    grid-area: deck;
  }
  .desk > :global(nav),
  .short > :global(nav) {
    grid-area: rail;
  }
  .short {
    grid-template: 'rail middle' minmax(0, 1fr) 'rail deck' auto / auto minmax(0, 1fr);
  }
  .phone {
    grid-template: 'middle' minmax(0, 1fr) 'deck' auto 'dock' auto / minmax(0, 1fr);
  }
  .immersive {
    grid-template: 'middle' minmax(0, 1fr) / minmax(0, 1fr);
  }
  .middle {
    grid-area: middle;
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    min-height: 0;
  }
  .panels {
    display: flex;
    min-height: 0;
  }
  .phone .middle {
    grid-template-columns: minmax(0, 1fr);
  }
  .phone .panels {
    position: absolute;
    inset: auto 0 0;
    height: var(--sheet-height);
  }
</style>
