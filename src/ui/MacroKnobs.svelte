<script lang="ts">
  import { DEFAULT_MACROS, MACRO_INFO, MACROS } from '../core/macros';
  import { studio } from '../state/studio.svelte';
  import Knob from './controls/Knob.svelte';

  let { size = 'medium' }: { size?: 'small' | 'medium' | 'large' } = $props();
</script>

<div class="macros">
  {#each MACROS as id (id)}
    {const info = $derived(MACRO_INFO[id])}
    <Knob
      label={info.name}
      hint="From {info.low} to {info.high}"
      {size}
      value={studio.session.macros[id]}
      initial={DEFAULT_MACROS[id]}
      onchange={(value) => studio.setMacro(id, value)}
    />
  {/each}
</div>

<style>
  .macros {
    display: grid;
    grid-template-columns: repeat(var(--knob-columns, 4), minmax(0, 1fr));
    gap: 0.9rem 0.25rem;
  }
</style>
