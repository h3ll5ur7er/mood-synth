<script lang="ts">
  import Dices from '@lucide/svelte/icons/dices';
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { CHORD_COLORS, CHORD_COLOR_IDS, chordName, KEY_NAMES, SCALES, SCALE_IDS } from '../../core/theory';
  import { studio } from '../../state/studio.svelte';
  import Section from '../controls/Section.svelte';
  import Segmented from '../controls/Segmented.svelte';
  import SmallAction from '../controls/SmallAction.svelte';

  const overrides = $derived(studio.session.overrides);
  const scale = $derived(SCALES[studio.scaleId]);
  const progression = $derived(studio.harmony.progression);
  const degrees = $derived(
    Array.from({ length: 7 }, (_, degree) => ({ degree, ...chordName(studio.song.key, scale, degree) })),
  );

  let slot = $state(0);
  const active = $derived(Math.min(slot, progression.length - 1));

  function setChord(degree: number): void {
    studio.override(
      'progression',
      progression.map((d, i) => (i === active ? degree : d)),
    );
    slot = (active + 1) % progression.length;
  }
  function resize(change: 1 | -1): void {
    const next = change > 0 ? [...progression, progression[0] ?? 0] : progression.slice(0, -1);
    studio.override('progression', next);
  }
  const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);
</script>

<Section title="Key" lock="harmony">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={overrides.key === undefined}
      onclick={() => studio.override('key', undefined)}
    />
  {/snippet}
  <div class="piano" role="group" aria-label="Key">
    {#each KEY_NAMES as name, key (name)}
      <button
        class={{ black: BLACK_KEYS.has(key) }}
        aria-pressed={studio.song.key === key}
        aria-label={name}
        onclick={() => studio.override('key', key)}
      >
        {name}
      </button>
    {/each}
  </div>
</Section>

<Section title="Scale">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.scale}
      onclick={() => studio.override('scale', undefined)}
    />
  {/snippet}
  {#if !overrides.scale}<p class="note">Follows Euphoria, from dark to bright.</p>{/if}
  <div class="scales">
    {#each SCALE_IDS as id (id)}
      <button class="key" aria-pressed={studio.scaleId === id} onclick={() => studio.override('scale', id)}>
        {SCALES[id].name}
      </button>
    {/each}
  </div>
</Section>

<Section title="Chords">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.progression}
      onclick={() => studio.override('progression', undefined)}
    />
    <SmallAction label="Re-roll" icon={Dices} onclick={() => studio.reroll('harmony')} />
  {/snippet}
  <div class="slots">
    {#each progression as degree, i (i)}
      {const chord = $derived(degrees[degree])}
      <button
        class={['slot', { sounding: studio.playing && studio.position.chord === i }]}
        aria-pressed={i === active}
        onclick={() => (slot = i)}
      >
        <strong>{chord?.name}</strong><small>{chord?.numeral}</small>
      </button>
    {/each}
    <div class="size">
      <button
        class="key icon"
        aria-label="Add a chord"
        disabled={progression.length >= 8}
        onclick={() => resize(1)}
      >
        <Plus size="1rem" />
      </button>
      <button
        class="key icon"
        aria-label="Remove the last chord"
        disabled={progression.length <= 1}
        onclick={() => resize(-1)}
      >
        <Minus size="1rem" />
      </button>
    </div>
  </div>
  <p class="note pick">Pick a slot above, then a chord:</p>
  <div class="degrees" role="group" aria-label="Chord for slot {active + 1}">
    {#each degrees as chord (chord.degree)}
      <button
        class="key"
        aria-pressed={progression[active] === chord.degree}
        onclick={() => setChord(chord.degree)}
      >
        {chord.name}
      </button>
    {/each}
  </div>
</Section>

<Section title="Chord colour">
  {#snippet actions()}
    <SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!overrides.color}
      onclick={() => studio.override('color', undefined)}
    />
  {/snippet}
  <div class="scales">
    {#each CHORD_COLOR_IDS as id (id)}
      <button
        class="key"
        aria-pressed={studio.song.color === id}
        onclick={() => studio.override('color', id)}
      >
        {CHORD_COLORS[id].name}
      </button>
    {/each}
  </div>
</Section>

<Section title="Bars per chord">
  <Segmented
    label="Bars per chord"
    value={studio.song.barsPerChord}
    options={[1, 2, 4].map((value) => ({ value, name: `${value}` }))}
    onchange={(value) => studio.override('barsPerChord', value)}
  />
</Section>

<Section title="Melody">
  <p class="note">The melody always fits the chords above, whatever you change.</p>
  <button class="key roll" onclick={() => studio.reroll('melody')}>
    <Dices size="1.1rem" />Write another melody
  </button>
</Section>

<style>
  .piano {
    position: relative;
    display: grid;
    grid-template-columns: repeat(14, 1fr);
    height: 6.2rem;
  }
  .piano button {
    grid-row: 1;
    grid-column: span 2;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 0 0 0.4rem;
    border: 0;
    border-radius: 0 0 0.35rem 0.35rem;
    margin-inline: 0.07rem;
    background: var(--cap);
    color: var(--cap-ink);
    font-size: 0.8125rem;
    font-weight: 700;
    box-shadow: var(--key);
  }
  .piano .black {
    z-index: 1;
    height: 3.7rem;
    margin-inline: 0.28rem;
    background: var(--well);
    color: var(--soft);
  }
  .piano button[aria-pressed='true'] {
    background: var(--lit);
    color: var(--on-lit);
  }
  .piano button:nth-child(1) {
    grid-column: 1 / 3;
  }
  .piano button:nth-child(2) {
    grid-column: 2 / 4;
  }
  .piano button:nth-child(3) {
    grid-column: 3 / 5;
  }
  .piano button:nth-child(4) {
    grid-column: 4 / 6;
  }
  .piano button:nth-child(5) {
    grid-column: 5 / 7;
  }
  .piano button:nth-child(6) {
    grid-column: 7 / 9;
  }
  .piano button:nth-child(7) {
    grid-column: 8 / 10;
  }
  .piano button:nth-child(8) {
    grid-column: 9 / 11;
  }
  .piano button:nth-child(9) {
    grid-column: 10 / 12;
  }
  .piano button:nth-child(10) {
    grid-column: 11 / 13;
  }
  .piano button:nth-child(11) {
    grid-column: 12 / 14;
  }
  .piano button:nth-child(12) {
    grid-column: 13 / 15;
  }

  .scales {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.2rem, 1fr));
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  .slots {
    display: flex;
    gap: 0.4rem;
  }
  .slot {
    flex: 1;
    display: grid;
    align-content: center;
    justify-items: center;
    min-height: 4.2rem;
    padding: 0.2rem;
    border: 0.14rem solid transparent;
    border-radius: var(--radius);
    background: var(--well);
  }
  .slot strong {
    font-size: 1.1rem;
  }
  .slot small {
    color: var(--soft);
  }
  .slot[aria-pressed='true'] {
    border-color: var(--lit);
  }
  .slot.sounding {
    background: color-mix(in oklab, var(--lit) 30%, var(--well));
  }
  .size {
    display: grid;
    gap: 0.35rem;
  }
  .size .key {
    width: 2rem;
    min-height: 1.9rem;
  }
  .pick {
    margin-block: 0.8rem 0.5rem;
  }
  .degrees {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 0.35rem;
  }
  .degrees .key {
    padding-inline: 0.1rem;
  }
  .roll {
    width: 100%;
    margin-top: 0.7rem;
  }
</style>
