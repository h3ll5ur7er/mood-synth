<script lang="ts">
  import Dices from '@lucide/svelte/icons/dices';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { ARP_STYLES, ARP_STYLE_IDS } from '../../catalog/genres';
  import { KITS, KIT_IDS, type KitId } from '../../catalog/kits';
  import { createPerformance } from '../../core/perform';
  import { studio } from '../../state/studio.svelte';
  import NoteLane from '../controls/NoteLane.svelte';
  import Section from '../controls/Section.svelte';
  import Segmented from '../controls/Segmented.svelte';
  import Slider from '../controls/Slider.svelte';
  import SmallAction from '../controls/SmallAction.svelte';
  import StepGrid from '../controls/StepGrid.svelte';

  const overrides = $derived(studio.session.overrides);
  const swing = $derived(createPerformance(studio.song, studio.session).swing);
  const style = $derived(ARP_STYLE_IDS.find((id) => ARP_STYLES[id].order === studio.song.arp.order));
</script>

<Section title="Tempo" lock="tempo">
  {#snippet actions()}<SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={overrides.tempo === undefined}
      onclick={() => studio.override('tempo', undefined)}
    />{/snippet}
  <Slider
    label="Beats per minute"
    value={studio.tempo}
    min={40}
    max={200}
    step={1}
    text={Math.round(studio.tempo)}
    onchange={(value) => studio.override('tempo', value)}
    onreset={() => studio.override('tempo', undefined)}
  />
  <Slider
    label="Swing"
    value={swing}
    max={0.5}
    text="{Math.round(swing * 200)}%"
    onchange={(value) => studio.override('swing', value)}
    onreset={() => studio.override('swing', undefined)}
  />
</Section>

<Section title="Drums" lock="beat">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.drums && !overrides.kit}
      onclick={() => studio.resetOverrides(['drums', 'kit'])}
    />
    <SmallAction label="Re-roll" icon={Dices} onclick={() => studio.reroll('beat')} />
  {/snippet}
  <select
    class="field"
    aria-label="Drum kit"
    value={overrides.kit ?? ''}
    onchange={(event) =>
      studio.override('kit', (event.currentTarget.value || undefined) as KitId | undefined)}
  >
    <option value="">Auto: {KITS[studio.genre.kit].name}</option>
    {#each KIT_IDS as id (id)}<option value={id}>{KITS[id].name}</option>{/each}
  </select>
  <StepGrid />
</Section>

<Section title="Bassline">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.bassline}
      onclick={() => studio.override('bassline', undefined)}
    />
    <SmallAction label="Re-roll" icon={Dices} onclick={() => studio.reroll('bass')} />
  {/snippet}
  <NoteLane
    label="Bassline"
    pattern={studio.song.bass}
    rows={['O', 'S', 'F', 'T', 'R', 'L']}
    onchange={(notes) => studio.override('bassline', notes)}
  />
</Section>

<Section title="Chord rhythm">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.chordRhythm}
      onclick={() => studio.override('chordRhythm', undefined)}
    />
    <SmallAction label="Re-roll" icon={Dices} onclick={() => studio.reroll('chords')} />
  {/snippet}
  <NoteLane
    label="Chord rhythm"
    pattern={studio.song.chords}
    rows={['X']}
    onchange={(notes) => studio.override('chordRhythm', notes)}
  />
</Section>

<Section title="Arpeggio">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.arpStyle && !overrides.arpRate}
      onclick={() => studio.resetOverrides(['arpStyle', 'arpRate'])}
    />
    <SmallAction label="Re-roll" icon={Dices} onclick={() => studio.reroll('arp')} />
  {/snippet}
  <div class="styles">
    {#each ARP_STYLE_IDS as id (id)}
      <button class="key" aria-pressed={style === id} onclick={() => studio.override('arpStyle', id)}>
        {ARP_STYLES[id].name}
      </button>
    {/each}
  </div>
  <Segmented
    label="Speed"
    value={studio.song.arp.rate}
    options={[
      { value: 1, name: 'Sixteenths' },
      { value: 2, name: 'Eighths' },
    ]}
    onchange={(rate) => studio.override('arpRate', rate === 1 ? 1 : 2)}
  />
</Section>

<style>
  .styles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
</style>
