<script lang="ts" generics="T extends string | number">
  interface Props {
    label: string;
    options: readonly { value: T; name: string }[];
    value: T;
    onchange: (value: T) => void;
  }
  let { label, options, value, onchange }: Props = $props();
</script>

<div class="segmented" role="radiogroup" aria-label={label}>
  {#each options as option (option.value)}
    <button
      type="button"
      role="radio"
      aria-checked={option.value === value}
      onclick={() => onchange(option.value)}
    >
      {option.name}
    </button>
  {/each}
</div>

<style>
  .segmented {
    display: flex;
    gap: 0.2rem;
    padding: 0.2rem;
    border-radius: calc(var(--radius) + 0.15rem);
    background: var(--well);
    box-shadow: var(--inset);
  }
  button {
    flex: 1 1 auto;
    min-height: 2.15rem;
    padding: 0.2rem 0.5rem;
    border: 0;
    border-radius: calc(var(--radius) - 0.1rem);
    background: none;
    color: var(--soft);
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.1;
  }
  button[aria-checked='true'] {
    background: var(--raised);
    color: var(--ink);
    box-shadow: 0 0.12rem 0 var(--edge);
  }
  @media (hover: hover) {
    button:hover {
      color: var(--ink);
    }
  }
  @media (pointer: coarse) {
    button {
      min-height: 2.5rem;
    }
  }
</style>
