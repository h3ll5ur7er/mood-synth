<script lang="ts">
  import Dices from '@lucide/svelte/icons/dices';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { PATCHES, PATCH_IDS, type Patch, type PatchId } from '../../catalog/patches';
  import { CHANNEL_NAMES, MELODIC_CHANNELS, type MelodicChannel } from '../../core/channels';
  import type { ShapeKnob } from '../../core/session';
  import { studio } from '../../state/studio.svelte';
  import Knob from '../controls/Knob.svelte';
  import Section from '../controls/Section.svelte';
  import Segmented from '../controls/Segmented.svelte';
  import SmallAction from '../controls/SmallAction.svelte';

  let channel = $state<MelodicChannel>('lead');
  const shape = $derived(studio.session.shape[channel]);
  const current = $derived(studio.song.instruments[channel]);
  const chosen = $derived(studio.session.overrides.instruments?.[channel]);

  const fitting = $derived(PATCH_IDS.filter((id) => (PATCHES[id] as Patch).roles.includes(channel)));
  const others = $derived(PATCH_IDS.filter((id) => !fitting.includes(id)));
  const touched = $derived(Object.values(shape).some((value) => value !== 0));

  const KNOBS: readonly { id: ShapeKnob; name: string; hint: string }[] = [
    { id: 'tone', name: 'Tone', hint: 'Filter: darker or brighter' },
    { id: 'resonance', name: 'Bite', hint: 'Resonance of the filter' },
    { id: 'attack', name: 'Attack', hint: 'Sudden or slow start' },
    { id: 'release', name: 'Release', hint: 'How long notes ring' },
    { id: 'drive', name: 'Drive', hint: 'Distortion' },
    { id: 'density', name: 'Density', hint: 'Fewer or more notes' },
    { id: 'reverb', name: 'Reverb', hint: 'How much goes into the room' },
    { id: 'delay', name: 'Echo', hint: 'How much goes into the echo' },
  ];

  function choose(patch: PatchId | undefined): void {
    const instruments = { ...studio.session.overrides.instruments };
    if (patch) instruments[channel] = patch;
    else delete instruments[channel];
    studio.override('instruments', Object.keys(instruments).length ? instruments : undefined);
  }
</script>

<Section title="Instrument" lock="sound">
  {#snippet actions()}<SmallAction
      label="Re-roll all"
      icon={Dices}
      onclick={() => studio.reroll('instruments')}
    />{/snippet}
  <Segmented
    label="Channel"
    value={channel}
    options={MELODIC_CHANNELS.map((id) => ({ value: id, name: CHANNEL_NAMES[id] }))}
    onchange={(value) => (channel = value)}
  />
  <div class="patches">
    <button class="key" aria-pressed={!chosen} onclick={() => choose(undefined)}>
      Auto{chosen ? '' : `: ${PATCHES[current].name}`}
    </button>
    {#each fitting as id (id)}
      <button class="key" aria-pressed={chosen === id} onclick={() => choose(id)}>{PATCHES[id].name}</button>
    {/each}
  </div>
  <select
    class="field"
    aria-label="Any other instrument"
    value={chosen && others.includes(chosen) ? chosen : ''}
    onchange={(event) => choose((event.currentTarget.value || undefined) as PatchId | undefined)}
  >
    <option value="">Any other instrument…</option>
    {#each others as id (id)}<option value={id}>{PATCHES[id].name}</option>{/each}
  </select>
</Section>

<Section title="{CHANNEL_NAMES[channel]} shape">
  {#snippet actions()}<SmallAction
      label="Reset"
      icon={RotateCcw}
      disabled={!touched}
      onclick={() => studio.resetShape(channel)}
    />{/snippet}
  <div class="knobs">
    {#each KNOBS as knob (knob.id)}
      <Knob
        label={knob.name}
        hint={knob.hint}
        min={knob.id === 'drive' ? 0 : -1}
        value={shape[knob.id]}
        initial={0}
        onchange={(value) => studio.setShape(channel, { [knob.id]: value })}
      />
    {/each}
  </div>
</Section>

<Section title="Octave">
  <Segmented
    label="Octave"
    value={shape.octave}
    options={[-2, -1, 0, 1, 2].map((value) => ({ value, name: value > 0 ? `+${value}` : `${value}` }))}
    onchange={(octave) => studio.setShape(channel, { octave })}
  />
</Section>

<style>
  .patches {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.4rem, 1fr));
    gap: 0.5rem;
    margin-block: 0.8rem;
  }
  .patches .key:first-child {
    grid-column: 1 / -1;
  }
  .knobs {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.9rem 0.2rem;
  }
</style>
