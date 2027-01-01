<script lang="ts">
  import { GENRES } from '../../catalog/genres';
  import { PALETTES } from '../../catalog/palettes';
  import { clamp01 } from '../../core/math';
  import { fieldPoint, nearestMood, type FieldPoint } from '../../core/mood-field';
  import { createRng } from '../../core/rng';
  import { layout } from '../../state/layout.svelte';
  import { preferences } from '../../state/preferences.svelte';
  import { studio } from '../../state/studio.svelte';
  import { timers } from '../../state/timers.svelte';
  import { drawing } from '../route-drawing.svelte';

  /*
   * The picture is the instrument: left to right is dark to happy, bottom to top is calm to wild.
   * Moods are marks on that map, and dragging anywhere morphs the music between them.
   */
  let map: HTMLElement;
  let width = $state(0);
  let height = $state(0);
  let dragging = $state(false);

  /** Pixels a finger may wobble before a tap becomes a drag. */
  const DRAG_DISTANCE = 7;
  let undecided: { x: number; y: number } | null = null;

  /** Next to an open sheet there is only room for the puck. */
  const small = $derived(height < layout.rem * 11);

  const puck = $derived(fieldPoint(studio.session.macros));
  const nearest = $derived(nearestMood(puck, studio.moods));
  const nearestName = $derived(
    nearest && nearest.distance < 0.16 ? studio.moods[nearest.id]?.name : undefined,
  );

  interface Mark extends FieldPoint {
    id: string;
    name: string;
    color: string;
    labelled: boolean;
  }

  /** A fixed order that mixes the groups, so that every region of the map gets names. */
  const shuffled = (ids: string[]): string[] => {
    const rng = createRng('labels');
    return ids
      .map((id) => [rng(), id] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, id]) => id);
  };

  /** Give as many moods a name as fit without touching each other. The others stay dots. */
  const marks = $derived.by<Mark[]>(() => {
    const { rem } = layout;
    const taken: { x: number; y: number; w: number }[] = [];
    const lineHeight = rem * 2.1;
    return shuffled(Object.keys(studio.moods)).map((id) => {
      const mood = studio.moods[id];
      if (!mood) throw new Error(`Unknown mood ${id}`);
      const { x, y } = fieldPoint(mood.macros);
      const box = { x: x * width, y: y * height, w: (mood.name.length * 0.52 + 2.2) * rem };
      const inside = box.x - box.w / 2 > -rem && box.x + box.w / 2 < width + rem;
      const free = taken.every(
        (t) => Math.abs(t.x - box.x) > (t.w + box.w) / 2 || Math.abs(t.y - box.y) > lineHeight,
      );
      const labelled = inside && free;
      if (labelled) taken.push(box);
      return { id, name: mood.name, x, y, color: PALETTES[GENRES[mood.genre].palette].lit, labelled };
    });
  });

  const route = $derived(timers.journey?.stops ?? null);
  const toPath = (points: readonly FieldPoint[]): string =>
    points
      .map((p, i) => `${i ? 'L' : 'M'}${(p.x * 100).toFixed(2)} ${((1 - p.y) * 100).toFixed(2)}`)
      .join('');

  function locate(event: PointerEvent): FieldPoint {
    const box = map.getBoundingClientRect();
    return {
      x: clamp01((event.clientX - box.left) / box.width),
      y: clamp01(1 - (event.clientY - box.top) / box.height),
    };
  }
  function down(event: PointerEvent): void {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('.mark')) {
      // Could become a tap on the mood or a drag across the map. The distance will tell.
      undecided = { x: event.clientX, y: event.clientY };
      return;
    }
    grab(event);
  }
  function grab(event: PointerEvent): void {
    map.setPointerCapture(event.pointerId);
    dragging = true;
    const point = locate(event);
    if (drawing.active) return drawing.begin(point);
    timers.stopJourney();
    preferences.welcomed = true;
    studio.beginDrag();
    studio.drag(point);
  }
  function move(event: PointerEvent): void {
    if (undecided && Math.hypot(event.clientX - undecided.x, event.clientY - undecided.y) > DRAG_DISTANCE) {
      undecided = null;
      grab(event);
    }
    if (!dragging) return;
    const point = locate(event);
    if (drawing.active) drawing.extend(point);
    else studio.drag(point);
  }
  function up(): void {
    undecided = null;
    if (!dragging) return;
    dragging = false;
    if (drawing.active) drawing.finish();
    else studio.endDrag();
  }
  function key(event: KeyboardEvent): void {
    const stride = event.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-stride, 0],
      ArrowRight: [stride, 0],
      ArrowUp: [0, stride],
      ArrowDown: [0, -stride],
    };
    const delta = moves[event.key];
    if (!delta) return;
    event.preventDefault();
    timers.stopJourney();
    studio.beginDrag();
    studio.drag({ x: clamp01(puck.x + delta[0]), y: clamp01(puck.y + delta[1]) });
    studio.endDrag();
  }
</script>

<div class={['frame', { hidden: height > 0 && height < layout.rem * 3 }]}>
  <span class="axis top" aria-hidden="true">wild</span>
  <span class="axis bottom" aria-hidden="true">calm</span>
  <span class="axis left" aria-hidden="true">dark</span>
  <span class="axis right" aria-hidden="true">happy</span>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class={['map', { dragging, small }]}
    bind:this={map}
    bind:clientWidth={width}
    bind:clientHeight={height}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
  >
    {#if route || drawing.points.length > 1}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {#if route}<path class="route" d={toPath(route)} />{/if}
        {#if drawing.points.length > 1}<path class="route fresh" d={toPath(drawing.points)} />{/if}
      </svg>
    {/if}

    {#if !drawing.active && !small}
      {#each marks as mark (mark.id)}
        <button
          class={[
            'mark',
            {
              labelled: mark.labelled,
              current: studio.session.mood === mark.id,
              under: Math.hypot((mark.x - puck.x) * width, (mark.y - puck.y) * height) < layout.rem * 2.3,
            },
          ]}
          style:left="{mark.x * 100}%"
          style:bottom="{mark.y * 100}%"
          style:--tint={mark.color}
          aria-label={mark.name}
          title={mark.labelled ? undefined : mark.name}
          onclick={() => studio.pickMood(mark.id)}
        >
          <i></i>{#if mark.labelled}{mark.name}{/if}
        </button>
      {/each}
    {/if}

    <div
      class="puck"
      role="slider"
      tabindex="0"
      aria-label="Mood"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={Math.round(puck.y * 100)}
      aria-valuetext="Energy {Math.round(puck.y * 100)}, Euphoria {Math.round(puck.x * 100)}{nearestName
        ? `, near ${nearestName}`
        : ''}"
      style:left="{puck.x * 100}%"
      style:bottom="{puck.y * 100}%"
      onkeydown={key}
    >
      <span class="ring"></span>
      {#if nearestName}<span
          class={['near', small ? (puck.x > 0.5 ? 'before' : 'after') : { below: puck.y > 0.5 }]}
        >
          {nearestName}
        </span>{/if}
    </div>
  </div>

  {#if drawing.active}
    <p class="hint">Draw a route on the picture</p>
  {:else if !preferences.welcomed && !small}
    <p class="hint">{studio.playing ? 'Now drag anywhere on the picture' : 'Press play to begin'}</p>
  {/if}
</div>

<style>
  .frame {
    position: relative;
    padding: 1.5rem 2.6rem 1.9rem;
  }
  /* A tall sheet on a tiny phone leaves no room at all. */
  .hidden {
    visibility: hidden;
  }
  .axis {
    position: absolute;
    color: var(--ink);
    font-size: 0.8125rem;
    font-weight: 600;
    opacity: 0.85;
    text-shadow:
      0 0 0.5rem var(--bg),
      0 0 0.2rem var(--bg);
    pointer-events: none;
  }
  .top,
  .bottom {
    left: 50%;
    translate: -50% 0;
  }
  .top {
    top: 0;
  }
  .bottom {
    bottom: 0.3rem;
  }
  .left,
  .right {
    top: 50%;
    writing-mode: vertical-rl;
    translate: 0 -50%;
  }
  .left {
    left: 0.7rem;
    rotate: 180deg;
  }
  .right {
    right: 0.7rem;
  }
  .map {
    position: relative;
    height: 100%;
    touch-action: none;
    cursor: crosshair;
  }
  .map svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .route {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2.5px;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1 9;
    vector-effect: non-scaling-stroke;
  }
  .fresh {
    stroke: var(--lit);
    stroke-width: 4px;
    stroke-dasharray: none;
  }

  .mark {
    position: absolute;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem;
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--ink);
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
    translate: -50% 50%;
    transition:
      opacity 0.25s,
      background-color 0.15s;
  }
  .mark.labelled {
    z-index: 1;
    padding: 0.16rem 0.55rem 0.16rem 0.45rem;
    background: color-mix(in srgb, var(--bg) 82%, transparent);
  }
  .mark i {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--tint);
    box-shadow: 0 0 0 0.12rem color-mix(in srgb, var(--bg) 70%, transparent);
  }
  .mark.current {
    background: var(--lit);
    color: var(--on-lit);
  }
  .mark.under {
    opacity: 0;
    pointer-events: none;
  }
  .dragging .mark {
    opacity: 0.55;
  }
  .dragging .mark.under {
    opacity: 0;
  }
  @media (hover: hover) {
    .mark:hover {
      z-index: 2;
      background: var(--raised);
    }
    .mark.current:hover {
      background: var(--lit);
    }
  }

  .puck {
    position: absolute;
    z-index: 3;
    width: 0;
    height: 0;
    transition:
      left 0.45s var(--ease),
      bottom 0.45s var(--ease);
  }
  .dragging .puck {
    transition: none;
  }
  .puck:focus-visible {
    outline: none;
  }
  .ring {
    position: absolute;
    width: 3.4rem;
    height: 3.4rem;
    translate: -50% -50%;
    scale: calc(1 + var(--kick, 0) * 0.13);
    border: 0.34rem solid var(--cap);
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--accent) 0 28%,
      color-mix(in srgb, var(--bg) 40%, transparent) 31%
    );
    box-shadow:
      0 0.22rem 0 var(--edge),
      0 0.3rem 1.4rem color-mix(in srgb, var(--edge) 70%, transparent),
      0 0 calc(1rem + var(--kick, 0) * 2rem) color-mix(in srgb, var(--lit) 60%, transparent);
    cursor: grab;
  }
  .dragging .ring {
    cursor: grabbing;
  }
  .puck:focus-visible .ring {
    outline: 0.16rem solid var(--lit);
    outline-offset: 0.2rem;
  }
  .near {
    position: absolute;
    bottom: 2.3rem;
    translate: -50% 0;
    padding: 0.2rem 0.65rem;
    border-radius: var(--radius);
    background: var(--cap);
    color: var(--cap-ink);
    font-size: 0.9375rem;
    font-weight: 700;
    white-space: nowrap;
    pointer-events: none;
  }
  .near.below {
    bottom: auto;
    top: 2.5rem;
  }
  .near.before,
  .near.after {
    bottom: auto;
    translate: 0 -50%;
  }
  .near.before {
    right: 2.3rem;
  }
  .near.after {
    left: 2.3rem;
  }
  .hint {
    position: absolute;
    bottom: 2.4rem;
    left: 50%;
    width: max-content;
    max-width: calc(100% - 2rem);
    padding: 0.5rem 1rem;
    border-radius: var(--radius);
    background: var(--cap);
    color: var(--cap-ink);
    font-weight: 700;
    text-align: center;
    translate: -50% 0;
    box-shadow: var(--key);
    pointer-events: none;
  }
  @container stage (height < 21rem) {
    .frame {
      padding-block: 1.2rem 1.5rem;
    }
    .ring {
      width: 2.6rem;
      height: 2.6rem;
    }
  }
</style>
