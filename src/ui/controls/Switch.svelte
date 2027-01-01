<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    onchange: (checked: boolean) => void;
    hint?: string;
  }
  let { label, checked, onchange, hint }: Props = $props();
</script>

<label class="switch">
  <span>
    {label}
    {#if hint}<small>{hint}</small>{/if}
  </span>
  <input
    type="checkbox"
    role="switch"
    {checked}
    onchange={(event) => onchange(event.currentTarget.checked)}
  />
</label>

<style>
  .switch {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 2.5rem;
    font-weight: 600;
    cursor: pointer;
  }
  small {
    display: block;
    color: var(--soft);
    font-size: 0.8125rem;
    font-weight: 500;
  }
  input {
    appearance: none;
    flex: none;
    position: relative;
    width: 2.9rem;
    height: 1.65rem;
    margin: 0;
    border-radius: 0.5rem;
    background: var(--well);
    box-shadow: var(--inset);
    cursor: pointer;
    transition: background-color 0.15s;
  }
  input::after {
    content: '';
    position: absolute;
    inset: 0.2rem auto 0.2rem 0.2rem;
    width: 1.15rem;
    border-radius: 0.32rem;
    background: var(--cap);
    box-shadow: 0 0.1rem 0 var(--edge);
    transition: transform 0.16s var(--ease);
  }
  input:checked {
    background: var(--lit);
  }
  input:checked::after {
    transform: translateX(1.35rem);
  }
</style>
