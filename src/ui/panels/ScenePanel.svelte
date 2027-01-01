<script lang="ts">
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { ATMOSPHERES, ATMOSPHERE_IDS } from '../../catalog/atmospheres';
  import { PALETTES, PALETTE_IDS } from '../../catalog/palettes';
  import { SCENES, SCENE_IDS } from '../../catalog/scenes';
  import { preferences } from '../../state/preferences.svelte';
  import { studio } from '../../state/studio.svelte';
  import Section from '../controls/Section.svelte';
  import Sleeve from '../controls/Sleeve.svelte';
  import Slider from '../controls/Slider.svelte';
  import SmallAction from '../controls/SmallAction.svelte';
  import Switch from '../controls/Switch.svelte';

  const overrides = $derived(studio.session.overrides);
</script>

<Section title="Around you" lock="atmosphere">
  <div class="beds">
    {#each ATMOSPHERE_IDS as id (id)}
      {const level = $derived(studio.session.atmosphere[id] ?? 0)}
      <Slider
        label={ATMOSPHERES[id].name}
        value={level}
        initial={0}
        text={level ? `${Math.round(level * 100)}` : 'off'}
        onchange={(value) => studio.setAtmosphere(id, value)}
      />
    {/each}
  </div>
</Section>

<Section title="Picture" lock="look">
  {#snippet actions()}<SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.scene}
      onclick={() => studio.override('scene', undefined)}
    />{/snippet}
  <div class="scenes">
    {#each SCENE_IDS as id (id)}
      <button
        class="tile"
        aria-pressed={studio.scene === id}
        title={SCENES[id].hint}
        onclick={() => studio.override('scene', id)}
      >
        <Sleeve palette={studio.palette} scene={id} />
        <span>{SCENES[id].name}</span>
      </button>
    {/each}
  </div>
</Section>

<Section title="Colours">
  {#snippet actions()}<SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.palette}
      onclick={() => studio.override('palette', undefined)}
    />{/snippet}
  <div class="palettes">
    {#each PALETTE_IDS as id (id)}
      {const { name, sky, glow, accent } = $derived(PALETTES[id])}
      <button
        class="swatch"
        aria-pressed={studio.paletteId === id}
        aria-label={name}
        title={name}
        style:background="radial-gradient(circle at 68% 62%, {glow[0]} 0 22%, {accent} 24% 34%, transparent 36%),
        linear-gradient({sky.join()})"
        onclick={() => studio.override('palette', id)}
      ></button>
    {/each}
  </div>
</Section>

<Section title="On the picture">
  <Switch
    label="Show the notes"
    hint="Every note drifts by as it plays"
    checked={preferences.notes}
    onchange={(value) => (preferences.notes = value)}
  />
  <Switch
    label="Calm pictures"
    hint="Slower, without flashes on the beat"
    checked={preferences.calm}
    onchange={(value) => (preferences.calm = value)}
  />
</Section>

<style>
  .beds {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.35rem 1.2rem;
  }
  .scenes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr));
    gap: 0.55rem;
  }
  .tile {
    display: grid;
    grid-template-rows: 3.9rem auto;
    padding: 0;
    border: 0;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--raised);
    font-size: 0.8125rem;
    font-weight: 600;
    box-shadow: var(--key);
  }
  .tile span {
    padding: 0.35rem 0.3rem;
  }
  .tile[aria-pressed='true'] {
    background: var(--lit);
    color: var(--on-lit);
  }
  .palettes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(2.8rem, 1fr));
    gap: 0.5rem;
  }
  .swatch {
    aspect-ratio: 1;
    border: 0;
    border-radius: var(--radius);
    box-shadow: var(--key);
  }
  .swatch[aria-pressed='true'] {
    outline: 0.18rem solid var(--ink);
    outline-offset: 0.12rem;
  }
</style>
