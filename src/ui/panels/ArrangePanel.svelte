<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import {
    FORMS,
    FORM_IDS,
    SECTION_KINDS,
    SECTION_PROFILES,
    type FormId,
    type SectionKind,
    type SectionSpec,
  } from '../../core/arrangement';
  import { CHANNELS, CHANNEL_NAMES, type ChannelId } from '../../core/channels';
  import { studio } from '../../state/studio.svelte';
  import Section from '../controls/Section.svelte';
  import SmallAction from '../controls/SmallAction.svelte';

  const own = $derived(studio.session.overrides.form);
  const specs = $derived<SectionSpec[]>(studio.song.sections.map(({ start: _, ...spec }) => spec));
  const minutes = $derived((studio.song.bars * 240) / studio.tempo / 60);
  let open = $state<number | null>(null);

  const BAR_STEPS = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64];
  const VOICES = CHANNELS.filter((id) => id !== 'atmos');

  const write = (next: SectionSpec[]): void => studio.override('form', next);
  const change = (i: number, patch: Partial<SectionSpec>): void =>
    write(specs.map((s, j) => (i === j ? { ...s, ...patch } : s)));

  function stretch(i: number, direction: 1 | -1): void {
    const bars = specs[i]?.bars ?? 8;
    const next = direction > 0 ? BAR_STEPS.find((n) => n > bars) : BAR_STEPS.findLast((n) => n < bars);
    if (next) change(i, { bars: next });
  }
  function swap(i: number, j: number): void {
    const next = [...specs];
    const [a, b] = [next[i], next[j]];
    if (!a || !b) return;
    next[i] = b;
    next[j] = a;
    write(next);
    if (open === i) open = j;
  }
  function toggleRest(i: number, channel: ChannelId): void {
    const rests = specs[i]?.rests ?? [];
    change(i, {
      rests: rests.includes(channel) ? rests.filter((id) => id !== channel) : [...rests, channel],
    });
  }
  /** Does the channel play here at all, before the listener steps in? */
  const plays = (kind: SectionKind, channel: ChannelId): boolean =>
    SECTION_PROFILES[kind].levels[channel] > 0;
</script>

<Section title="Song shape" lock="arrangement">
  {#snippet actions()}<SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!own}
      onclick={() => studio.override('form', undefined)}
    />{/snippet}
  <select
    class="field"
    aria-label="Start from a shape"
    value=""
    onchange={(event) => {
      write([...FORMS[event.currentTarget.value as FormId].sections]);
      event.currentTarget.value = '';
    }}
  >
    <option value="" disabled>Start from a shape…</option>
    {#each FORM_IDS as id (id)}<option value={id}>{FORMS[id].name}</option>{/each}
  </select>
  <p class="note numbers total">
    {studio.song.bars} bars, {Math.floor(minutes)}:{String(Math.round((minutes % 1) * 60) % 60).padStart(
      2,
      '0',
    )} minutes
  </p>

  <ol>
    {#each specs as spec, i (i)}
      <li class={{ current: studio.position.section === i }}>
        <div class="head">
          <select
            class="field"
            aria-label="Kind of section {i + 1}"
            value={spec.kind}
            onchange={(event) => change(i, { kind: event.currentTarget.value as SectionKind })}
          >
            {#each SECTION_KINDS as kind (kind)}<option value={kind}>
                {studio.sectionName(kind)}
              </option>{/each}
          </select>
          <button
            class="key icon"
            aria-label="Shorter"
            disabled={spec.bars <= 1}
            onclick={() => stretch(i, -1)}
          >
            <Minus size="1rem" />
          </button>
          <span class="bars numbers">{spec.bars}</span>
          <button
            class="key icon"
            aria-label="Longer"
            disabled={spec.bars >= 64}
            onclick={() => stretch(i, 1)}
          >
            <Plus size="1rem" />
          </button>
          <button
            class="key quiet icon"
            aria-expanded={open === i}
            aria-label="Edit section {i + 1}"
            onclick={() => (open = open === i ? null : i)}
          >
            <span class={['chevron', { open: open === i }]}><ChevronDown size="1.1rem" /></span>
          </button>
        </div>
        {#if open === i}
          <div class="detail">
            <div class="channels" role="group" aria-label="Who plays in this section">
              {#each VOICES as channel (channel)}
                <button
                  class="key"
                  disabled={!plays(spec.kind, channel)}
                  aria-pressed={plays(spec.kind, channel) && !spec.rests?.includes(channel)}
                  onclick={() => toggleRest(i, channel)}
                >
                  {CHANNEL_NAMES[channel]}
                </button>
              {/each}
            </div>
            <div class="row">
              <button class="key icon" aria-label="Move up" disabled={i === 0} onclick={() => swap(i, i - 1)}>
                <ChevronUp size="1.1rem" />
              </button>
              <button
                class="key icon"
                aria-label="Move down"
                disabled={i === specs.length - 1}
                onclick={() => swap(i, i + 1)}
              >
                <ChevronDown size="1.1rem" />
              </button>
              <button
                class="key"
                onclick={() => write([...specs.slice(0, i + 1), { ...spec }, ...specs.slice(i + 1)])}
              >
                Duplicate
              </button>
              <button
                class="key icon"
                aria-label="Delete section"
                disabled={specs.length <= 1}
                onclick={() => {
                  open = null;
                  write(specs.filter((_, j) => j !== i));
                }}
              >
                <Trash2 size="1.1rem" />
              </button>
            </div>
          </div>
        {/if}
      </li>
    {/each}
  </ol>
  <button class="key add" onclick={() => write([...specs, { kind: 'drop', bars: 8 }])}>
    <Plus size="1.1rem" />Add a section
  </button>
</Section>

<style>
  .total {
    margin-block: 0.6rem 0.8rem;
  }
  ol {
    display: grid;
    gap: 0.5rem;
  }
  li {
    padding: 0.45rem;
    border-radius: calc(var(--radius) + 0.15rem);
    background: var(--well);
    border-left: 0.25rem solid transparent;
  }
  .current {
    border-color: var(--lit);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  .head .field {
    flex: 1;
    border: 0;
    background-color: transparent;
    box-shadow: none;
    font-weight: 700;
  }
  .bars {
    width: 2rem;
    font-weight: 700;
    text-align: center;
  }
  .chevron {
    transition: rotate 0.2s var(--ease);
  }
  .chevron.open {
    rotate: 180deg;
  }
  .detail {
    display: grid;
    gap: 0.6rem;
    padding: 0.6rem 0.25rem 0.35rem;
  }
  .channels {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.4rem;
  }
  .channels .key {
    min-height: 2.1rem;
    padding-inline: 0.2rem;
    font-size: 0.8125rem;
    overflow: hidden;
  }
  .add {
    width: 100%;
    margin-top: 0.75rem;
  }
</style>
