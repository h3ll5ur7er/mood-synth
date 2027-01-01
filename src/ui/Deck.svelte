<script lang="ts">
  import Endless from '@lucide/svelte/icons/infinity';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Repeat from '@lucide/svelte/icons/repeat';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { layout } from '../state/layout.svelte';
  import { studio } from '../state/studio.svelte';
  import Knob from './controls/Knob.svelte';
  import MacroKnobs from './MacroKnobs.svelte';
  import Timeline from './Timeline.svelte';
  import Transport from './Transport.svelte';

  /** Makes room for an open sheet on small screens. */
  let { compact = false }: { compact?: boolean } = $props();
</script>

<footer class={['deck', layout.mode, { roomy: layout.roomy && !compact, compact }]}>
  {#if !compact}<div class="timeline"><Timeline /></div>{/if}
  <div class="controls">
    <div class="transport"><Transport /></div>
    {#if layout.mode === 'desk' || (layout.roomy && !compact)}
      <div class="macros"><MacroKnobs /></div>
    {/if}
    {#if layout.mode !== 'phone'}
      <div class="extras">
        <div class="keys">
          <button
            class="key icon"
            aria-pressed={studio.session.hold}
            aria-label="Repeat this section"
            title="Repeat this section (L)"
            onclick={() => studio.setHold(!studio.session.hold)}
          >
            <Repeat size="1.15rem" />
          </button>
          <button
            class="key icon"
            aria-pressed={studio.session.endless}
            aria-label="Endless: compose a new track when this one ends"
            title="Endless: a new track follows when this one ends"
            onclick={() => studio.setEndless(!studio.session.endless)}
          >
            <Endless size="1.15rem" />
          </button>
          <button
            class="key icon"
            aria-label="Undo"
            title="Undo (Ctrl Z)"
            disabled={!studio.canUndo}
            onclick={() => studio.undo()}
          >
            <Undo2 size="1.15rem" />
          </button>
          <button
            class="key icon"
            aria-label="Redo"
            title="Redo (Ctrl Shift Z)"
            disabled={!studio.canRedo}
            onclick={() => studio.redo()}
          >
            <Redo2 size="1.15rem" />
          </button>
        </div>
        {#if layout.mode === 'desk'}
          <Knob
            label="Volume"
            value={studio.session.master.volume}
            initial={0.85}
            onchange={(volume) => studio.setMaster({ volume })}
          />
        {/if}
      </div>
    {/if}
  </div>
</footer>

<style>
  .deck {
    display: grid;
    gap: 0.75rem;
    padding: 0.7rem calc(0.9rem + var(--safe-right)) 0.9rem calc(0.9rem + var(--safe-left));
    border-top: var(--hairline);
    background: var(--panel);
  }
  .controls {
    display: flex;
    align-items: center;
    gap: clamp(0.75rem, 2vw, 2.5rem);
  }
  .desk .transport {
    flex: 0 1 19rem;
    --transport-height: 4.5rem;
  }
  .macros {
    flex: 1;
    --knob-columns: 8;
    max-width: 62rem;
    margin-inline: auto;
  }
  .extras {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  .keys {
    display: grid;
    grid-template-columns: auto auto;
    gap: 0.45rem;
  }
  .roomy .controls {
    flex-direction: column-reverse;
    align-items: stretch;
  }
  .roomy .macros {
    width: 100%;
    max-width: none;
    padding-block: 0.3rem;
  }
  .phone,
  .short {
    gap: 0.6rem;
    padding-block: 0.6rem;
  }
  .phone .transport,
  .short .transport {
    flex: 1;
  }
  .phone .timeline :global(nav) {
    gap: 0.14rem;
    font-size: 0.75rem;
  }
  .compact {
    --transport-height: 2.9rem;
  }
  .short {
    grid-template-columns: 1.1fr 1fr;
    align-items: center;
    --transport-height: 2.75rem;
  }
  .short .keys {
    grid-template-columns: repeat(2, auto);
  }
  .short .keys .key:nth-child(n + 3) {
    display: none;
  }
</style>
