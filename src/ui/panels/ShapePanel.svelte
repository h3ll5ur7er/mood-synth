<script lang="ts">
  import Endless from '@lucide/svelte/icons/infinity';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Repeat from '@lucide/svelte/icons/repeat';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { studio } from '../../state/studio.svelte';
  import Section from '../controls/Section.svelte';
  import Slider from '../controls/Slider.svelte';
  import MacroKnobs from '../MacroKnobs.svelte';
</script>

<Section title="Character">
  <MacroKnobs size="large" />
</Section>
<Section title="Playback">
  <Slider
    label="Volume"
    value={studio.session.master.volume}
    initial={0.85}
    text={Math.round(studio.session.master.volume * 100)}
    onchange={(volume) => studio.setMaster({ volume })}
  />
  <div class="row">
    <button
      class="key"
      aria-pressed={studio.session.hold}
      onclick={() => studio.setHold(!studio.session.hold)}
    >
      <Repeat size="1.1rem" />Repeat section
    </button>
    <button
      class="key"
      aria-pressed={studio.session.endless}
      onclick={() => studio.setEndless(!studio.session.endless)}
    >
      <Endless size="1.1rem" />Endless
    </button>
    <button class="key" disabled={!studio.canUndo} onclick={() => studio.undo()}>
      <Undo2 size="1.1rem" />Undo
    </button>
    <button class="key" disabled={!studio.canRedo} onclick={() => studio.redo()}>
      <Redo2 size="1.1rem" />Redo
    </button>
  </div>
</Section>

<style>
  .row {
    margin-top: 0.6rem;
  }
  .row .key {
    flex: 1 1 40%;
  }
</style>
