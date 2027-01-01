<script lang="ts">
  import type { Component } from 'svelte';

  interface Props {
    label: string;
    icon: Component<{ size?: string | number }>;
    onclick: () => void;
    disabled?: boolean;
  }
  let { label, icon: Icon, onclick, disabled = false }: Props = $props();
</script>

<button {disabled} {onclick}><Icon size="0.95rem" />{label}</button>

<style>
  button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 2rem;
    padding: 0 0.5rem;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--soft);
    font-size: 0.875rem;
    font-weight: 600;
  }
  button:disabled {
    opacity: 0;
    pointer-events: none;
  }
  @media (hover: hover) {
    button:hover {
      background: var(--raised);
      color: var(--ink);
    }
  }
  @media (pointer: coarse) {
    button {
      min-height: 2.5rem;
    }
  }
</style>
