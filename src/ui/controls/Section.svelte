<script lang="ts">
  import type { Snippet } from 'svelte';
  import Lock from '@lucide/svelte/icons/lock';
  import LockOpen from '@lucide/svelte/icons/lock-open';
  import type { LockId } from '../../core/session';
  import { studio } from '../../state/studio.svelte';

  interface Props {
    title: string;
    /** Group that can be kept while changing genre or mood. */
    lock?: LockId;
    actions?: Snippet;
    children: Snippet;
  }
  let { title, lock, actions, children }: Props = $props();
  const locked = $derived(lock !== undefined && studio.session.locks.includes(lock));
</script>

<div class="section" role="group" aria-label={title}>
  <header>
    <h3>{title}</h3>
    {@render actions?.()}
    {#if lock}
      <button
        class={['lock', { locked }]}
        aria-pressed={locked}
        aria-label="Keep {title.toLowerCase()} when the genre or mood changes"
        title={locked ? 'Kept when you change genre or mood' : 'Keep this when you change genre or mood'}
        onclick={() => studio.toggleLock(lock)}
      >
        {#if locked}<Lock size="1rem" />{:else}<LockOpen size="1rem" />{/if}
      </button>
    {/if}
  </header>
  {@render children()}
</div>

<style>
  .section {
    padding-block: 1.1rem 1.25rem;
  }
  .section + :global(.section) {
    border-top: var(--hairline);
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 2rem;
    margin-bottom: 0.65rem;
  }
  h3 {
    flex: 1;
    font-size: 1rem;
    font-weight: 700;
  }
  .lock {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--soft);
  }
  .lock.locked {
    background: var(--lit);
    color: var(--on-lit);
  }
  @media (pointer: coarse) {
    .lock {
      width: 2.5rem;
      height: 2.5rem;
    }
  }
</style>
