<script lang="ts">
  interface Props {
    label: string;
    value: number;
    onchange: (value: number) => void;
    min?: number;
    max?: number;
    step?: number;
    /** Returns to this on double click. */
    initial?: number;
    onreset?: () => void;
    text?: string | number;
    hideLabel?: boolean;
  }
  let {
    label,
    value,
    onchange,
    min = 0,
    max = 1,
    step = 0.01,
    initial,
    onreset,
    text,
    hideLabel = false,
  }: Props = $props();

  const share = $derived((value - min) / (max - min));
  const zero = $derived(min < 0 ? -min / (max - min) : 0);

  function reset(): void {
    if (onreset) onreset();
    else if (initial !== undefined) onchange(initial);
  }
</script>

<label class="slider">
  <span class={{ 'visually-hidden': hideLabel }}>{label}</span>
  {#if text !== undefined}<output class="numbers">{text}</output>{/if}
  <input
    type="range"
    {min}
    {max}
    {step}
    {value}
    style:--from={Math.min(share, zero)}
    style:--to={Math.max(share, zero)}
    oninput={(event) => onchange(event.currentTarget.valueAsNumber)}
    ondblclick={reset}
  />
</label>

<style>
  .slider {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    gap: 0 0.5rem;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  output {
    color: var(--soft);
    font-size: 0.875rem;
  }
  input {
    --thumb: 1.3rem;
    grid-column: 1 / -1;
    appearance: none;
    width: 100%;
    height: 2rem;
    margin: 0;
    background: none;
    cursor: pointer;
    touch-action: pan-y;
  }
  input::-webkit-slider-runnable-track {
    height: 0.5rem;
    border-radius: 0.25rem;
    background: linear-gradient(
      90deg,
      var(--well) calc(var(--from) * 100%),
      var(--lit) calc(var(--from) * 100%) calc(var(--to) * 100%),
      var(--well) calc(var(--to) * 100%)
    );
    box-shadow: var(--inset);
  }
  input::-moz-range-track {
    height: 0.5rem;
    border-radius: 0.25rem;
    background: linear-gradient(
      90deg,
      var(--well) calc(var(--from) * 100%),
      var(--lit) calc(var(--from) * 100%) calc(var(--to) * 100%),
      var(--well) calc(var(--to) * 100%)
    );
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: var(--thumb);
    height: 1.75rem;
    margin-top: -0.625rem;
    border-radius: 0.3rem;
    background: linear-gradient(90deg, var(--cap) 42%, var(--accent) 42% 58%, var(--cap) 58%);
    box-shadow: var(--key);
  }
  input::-moz-range-thumb {
    width: var(--thumb);
    height: 1.75rem;
    border: 0;
    border-radius: 0.3rem;
    background: linear-gradient(90deg, var(--cap) 42%, var(--accent) 42% 58%, var(--cap) 58%);
    box-shadow: var(--key);
  }
</style>
