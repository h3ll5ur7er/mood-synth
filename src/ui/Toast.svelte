<script lang="ts">
  import { toast } from './toast.svelte';
</script>

<div class="toast" role="status" aria-live="polite">
  {#if toast.message}
    <p>
      {toast.message}
      {#if toast.action}
        {const action = $derived(toast.action)}
        <button
          onclick={() => {
            action.run();
            toast.hide();
          }}
        >
          {action.label}
        </button>
      {/if}
    </p>
  {/if}
</div>

<style>
  .toast {
    position: fixed;
    inset: calc(1rem + var(--safe-top)) 1rem auto;
    z-index: 20;
    display: grid;
    justify-items: center;
    pointer-events: none;
  }
  p {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.7rem 1.1rem;
    border-radius: var(--radius);
    background: var(--cap);
    color: var(--cap-ink);
    font-weight: 650;
    box-shadow:
      var(--key),
      0 0.5rem 2rem color-mix(in srgb, var(--edge) 60%, transparent);
    animation: drop 0.25s var(--ease);
  }
  button {
    padding: 0.2rem 0.4rem;
    border: 0;
    background: none;
    font-weight: 750;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    pointer-events: auto;
  }
  @keyframes drop {
    from {
      transform: translateY(-1rem);
      opacity: 0;
    }
  }
</style>
