<script lang="ts">
  import { clamp } from '../../core/math';

  interface Props {
    label: string;
    value: number;
    onchange: (value: number) => void;
    min?: number;
    max?: number;
    /** Double click or Delete returns to this value, or calls `onreset`. */
    initial?: number;
    onreset?: () => void;
    hint?: string;
    size?: 'small' | 'medium' | 'large';
    /** Marks values that the genre or the seed chose. */
    auto?: boolean;
    format?: (value: number) => string;
    disabled?: boolean;
  }
  let {
    label,
    value,
    onchange,
    min = 0,
    max = 1,
    initial,
    onreset,
    hint,
    size = 'medium',
    auto = false,
    format,
    disabled = false,
  }: Props = $props();

  const SWEEP = 135;
  const PIXELS_FOR_FULL_RANGE = 190;

  const bipolar = $derived(min < 0);
  const share = $derived((value - min) / (max - min));
  const angle = $derived(-SWEEP + share * 2 * SWEEP);
  const text = $derived(
    format
      ? format(value)
      : bipolar
        ? `${value > 0 ? '+' : ''}${Math.round(value * 100)}`
        : `${Math.round(share * 100)}`,
  );

  let active = $state(false);
  let drag: { x: number; y: number; value: number } | null = null;

  const point = (degrees: number, radius: number): string => {
    const r = (degrees * Math.PI) / 180;
    return `${(50 + radius * Math.sin(r)).toFixed(2)} ${(50 - radius * Math.cos(r)).toFixed(2)}`;
  };
  const arc = (from: number, to: number, radius: number): string => {
    const [a, b] = from < to ? [from, to] : [to, from];
    return `M${point(a, radius)}A${radius} ${radius} 0 ${b - a > 180 ? 1 : 0} 1 ${point(b, radius)}`;
  };
  const TICKS = Array.from({ length: 11 }, (_, i) => -SWEEP + i * 27);

  function set(next: number): void {
    const clean = clamp(next, min, max);
    // The middle of a two-sided knob holds on a little.
    const snapped = bipolar && Math.abs(clean) < (max - min) * 0.018 ? 0 : clean;
    if (snapped !== value) onchange(snapped);
  }
  function reset(): void {
    if (onreset) onreset();
    else if (initial !== undefined) set(initial);
  }
  function down(event: PointerEvent): void {
    if (disabled || event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, value };
    active = true;
  }
  function move(event: PointerEvent): void {
    if (!drag) return;
    const distance = drag.y - event.clientY + (event.clientX - drag.x);
    const fine = event.shiftKey ? 0.2 : 1;
    set(drag.value + (distance / PIXELS_FOR_FULL_RANGE) * fine * (max - min));
  }
  function up(): void {
    drag = null;
    active = false;
  }
  function wheel(event: WheelEvent): void {
    if (disabled) return;
    event.preventDefault();
    set(value - Math.sign(event.deltaY) * (max - min) * 0.02);
  }
  function key(event: KeyboardEvent): void {
    const unit = (max - min) / 100;
    const steps: Record<string, number> = {
      ArrowUp: unit,
      ArrowRight: unit,
      ArrowDown: -unit,
      ArrowLeft: -unit,
      PageUp: unit * 10,
      PageDown: -unit * 10,
      Home: min - max,
      End: max - min,
    };
    if (event.key === 'Delete' || event.key === 'Backspace') reset();
    else if (steps[event.key] !== undefined) set(value + (steps[event.key] as number));
    else return;
    event.preventDefault();
  }
</script>

<div class={['knob', size, { active, auto, disabled }]}>
  <div
    class="dial"
    role="slider"
    tabindex={disabled ? -1 : 0}
    aria-label={label}
    aria-valuemin={Math.round(min * 100)}
    aria-valuemax={Math.round(max * 100)}
    aria-valuenow={Math.round(value * 100)}
    aria-valuetext={auto ? `${text}, automatic` : text}
    aria-disabled={disabled}
    title={hint}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    ondblclick={reset}
    onwheel={wheel}
    onkeydown={key}
  >
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {#each TICKS as tick (tick)}
        <path class="tick" d="M{point(tick, 49)}L{point(tick, 46.5)}" />
      {/each}
      <path class="track" d={arc(-SWEEP, SWEEP, 40)} />
      <path
        class="value"
        d={arc(
          bipolar ? 0 : -SWEEP,
          Math.abs(angle - (bipolar ? 0 : -SWEEP)) < 0.6 ? angle + 0.6 : angle,
          40,
        )}
      />
      <circle class="skirt" cx="50" cy="52.5" r="31" />
      <circle class="cap" cx="50" cy="50" r="31" />
      <circle class="face" cx="50" cy="50" r="24.5" />
      <path class="pointer" d="M50 21.5V36" transform="rotate({angle} 50 50)" />
    </svg>
  </div>
  <span class="label" aria-hidden="true">
    {#if active}<span class="numbers">{text}</span>{:else}{label}{/if}
  </span>
</div>

<style>
  .knob {
    --size: 4rem;
    display: grid;
    justify-items: center;
    gap: 0.15rem;
    user-select: none;
    -webkit-user-select: none;
  }
  .small {
    --size: 3.1rem;
  }
  .large {
    --size: 5rem;
  }
  .dial {
    width: var(--size);
    aspect-ratio: 1;
    border-radius: 50%;
    cursor: grab;
    touch-action: none;
  }
  .dial:focus-visible {
    border-radius: 50%;
    outline-offset: 0;
  }
  .active .dial {
    cursor: grabbing;
  }
  svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .tick {
    stroke: color-mix(in oklab, var(--soft) 55%, transparent);
    stroke-width: 1.4;
  }
  .track,
  .value {
    fill: none;
    stroke-width: 5.5;
    stroke-linecap: round;
  }
  .track {
    stroke: var(--well);
  }
  .value {
    stroke: var(--lit);
  }
  .auto .value {
    stroke: color-mix(in oklab, var(--lit) 48%, var(--soft));
    stroke-dasharray: 0.1 7.4;
  }
  .skirt {
    fill: var(--edge);
  }
  .cap {
    fill: color-mix(in oklab, var(--cap) 84%, var(--cap-ink));
  }
  .face {
    fill: var(--cap);
  }
  .pointer {
    stroke: var(--accent);
    stroke-width: 6;
    stroke-linecap: round;
  }
  .label {
    max-width: 100%;
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.2;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .active .label {
    color: var(--lit);
  }
  .disabled {
    opacity: 0.4;
  }
</style>
