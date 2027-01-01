<script lang="ts">
  import { layout, PANELS } from '../state/layout.svelte';
  import { PANEL_INFO } from './panels/registry';

  /** The deck already shows the big knobs on large screens. */
  const panels = $derived(PANELS.filter((id) => id !== 'shape' || (layout.mode !== 'desk' && !layout.roomy)));
</script>

<nav class={layout.mode} aria-label="Panels">
  {#each panels as id (id)}
    {const { name, icon: Icon } = $derived(PANEL_INFO[id])}
    <button aria-pressed={layout.isOpen(id)} onclick={() => layout.toggle(id)}>
      <Icon size="1.35rem" />
      <span>{name}</span>
    </button>
  {/each}
</nav>

<style>
  nav {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.6rem 0.4rem 0.6rem calc(0.4rem + var(--safe-left));
    background: var(--panel);
    border-right: var(--hairline);
    overflow-y: auto;
    scrollbar-width: none;
  }
  button {
    display: grid;
    flex: none;
    justify-items: center;
    gap: 0.2rem;
    padding: 0.5rem 0.2rem 0.4rem;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--soft);
    font-size: 0.75rem;
    font-weight: 600;
  }
  button[aria-pressed='true'] {
    background: var(--well);
    color: var(--lit);
    box-shadow: var(--inset);
  }
  @media (hover: hover) {
    button:hover {
      color: var(--ink);
    }
    button[aria-pressed='true']:hover {
      color: var(--lit);
    }
  }
  @media (max-height: 52em) {
    .desk,
    .short {
      gap: 0.1rem;
      padding-block: 0.3rem;
    }
    .desk button,
    .short button {
      gap: 0.1rem;
      padding-block: 0.3rem 0.25rem;
    }
  }
  .desk button:last-child {
    margin-top: auto;
  }
  .phone {
    flex-direction: row;
    gap: 0;
    padding: 0.2rem calc(0.4rem + var(--safe-right)) calc(0.2rem + var(--safe-bottom))
      calc(0.4rem + var(--safe-left));
    border: 0;
    border-top: var(--hairline);
    overflow: auto hidden;
    /* The last visible tab fades out, which tells that there are more. */
    mask-image: linear-gradient(90deg, #000 calc(100% - 2.5rem), rgb(0 0 0 / 0.25));
  }
  .phone button {
    flex: 1 0 4.1rem;
    min-height: 3.2rem;
  }
</style>
