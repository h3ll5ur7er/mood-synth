<script lang="ts">
  import Download from '@lucide/svelte/icons/download';
  import { preferences } from '../../state/preferences.svelte';
  import { studio } from '../../state/studio.svelte';
  import { pwa } from '../../pwa/pwa.svelte';
  import Section from '../controls/Section.svelte';
  import Segmented from '../controls/Segmented.svelte';
  import Slider from '../controls/Slider.svelte';
  import Switch from '../controls/Switch.svelte';
  import { SHORTCUTS } from '../shortcuts';
  import { toast } from '../toast.svelte';

  /** Resizing while the thumb is held would pull the slider from under the finger. */
  let scale = $state(preferences.scale);

  function reset(): void {
    studio.resetEverything();
    toast.show('All edits cleared', { label: 'Undo', run: () => studio.undo() }, 8);
  }
</script>

<Section title="App">
  {#if pwa.installed}
    <p class="note">Installed. Mood Synth works offline and keeps playing in the background.</p>
  {:else if pwa.canInstall}
    <p class="note">Install it to play offline, in its own window and with the screen off.</p>
    <button class="key primary wide" onclick={() => void pwa.install()}>
      <Download size="1.1rem" />Install Mood Synth
    </button>
  {:else if pwa.isAppleMobile}
    <p class="note">
      To install: tap Share in Safari, then “Add to Home Screen”. It then works offline and with the screen
      off.
    </p>
  {:else}
    <p class="note">
      {pwa.offlineReady ? 'Ready to work offline.' : 'Getting ready for offline use.'} Your browser’s menu may offer
      to install it as an app.
    </p>
  {/if}
</Section>

<Section title="Appearance">
  <Segmented
    label="Appearance"
    value={preferences.appearance}
    options={[
      { value: 'dark', name: 'Dark' },
      { value: 'light', name: 'Light' },
      { value: 'auto', name: 'Like the system' },
    ]}
    onchange={(value) => (preferences.appearance = value)}
  />
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="size"
    onpointerup={() => (preferences.scale = scale)}
    onkeyup={() => (preferences.scale = scale)}
  >
    <Slider
      label="Size of controls and text"
      value={scale}
      min={0.8}
      max={1.5}
      step={0.05}
      text="{Math.round(scale * 100)}%"
      onchange={(value) => (scale = value)}
    />
  </div>
</Section>

<Section title="Picture quality">
  <Segmented
    label="Picture quality"
    value={preferences.quality}
    options={[
      { value: 'low', name: 'Save power' },
      { value: 'auto', name: 'Automatic' },
      { value: 'high', name: 'Sharpest' },
    ]}
    onchange={(value) => (preferences.quality = value)}
  />
</Section>

<Section title="While it plays">
  <Switch
    label="Keep the screen on"
    checked={preferences.awake}
    onchange={(value) => (preferences.awake = value)}
  />
</Section>

<Section title="Start over">
  <p class="note">Clears the mix, effects, patterns and locks. Your library stays.</p>
  <button class="key wide" onclick={reset}>Clear all edits</button>
</Section>

<Section title="Keyboard">
  <dl>
    {#each SHORTCUTS as { keys, does } (keys)}
      <dt>
        {#each keys.split(' ') as key (key)}<kbd>{key}</kbd>{/each}
      </dt>
      <dd>{does}</dd>
    {/each}
  </dl>
</Section>

<p class="note version">Mood Synth {__APP_VERSION__}. Every sound is synthesised on your device.</p>

<style>
  .wide {
    width: 100%;
    margin-top: 0.7rem;
  }
  .size {
    margin-top: 1rem;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 0.5rem 1rem;
    margin: 0;
    font-size: 0.9375rem;
  }
  dt {
    display: flex;
    gap: 0.25rem;
  }
  dd {
    margin: 0;
  }
  kbd {
    min-width: 1.8rem;
    padding: 0.15rem 0.45rem;
    border-radius: 0.3rem;
    background: var(--raised);
    font: 600 0.8125rem var(--body);
    text-align: center;
    box-shadow: 0 0.1rem 0 var(--edge);
  }
  .version {
    padding-top: 1rem;
  }
</style>
