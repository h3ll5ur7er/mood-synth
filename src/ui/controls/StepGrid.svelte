<script lang="ts">
  import { DRUM_VOICES, DRUM_VOICE_NAMES, type DrumVoice } from '../../core/channels';
  import { layout } from '../../state/layout.svelte';
  import { studio } from '../../state/studio.svelte';
  import StepPages from './StepPages.svelte';

  /* Tap to walk a step through off, normal, accent and ghost. Drag to paint. */
  const LEVELS = [0, 0.78, 1, 0.34] as const;

  let page = $state(0);
  let showAll = $state(false);

  /** The pattern as velocities, whoever wrote it. */
  const rows = $derived(
    Object.fromEntries(
      DRUM_VOICES.map((voice) => [
        voice,
        studio.song.drums[voice]?.map((hit) => hit?.velocity ?? 0) ?? Array<number>(16).fill(0),
      ]),
    ) as Record<DrumVoice, number[]>,
  );
  const long = $derived(DRUM_VOICES.some((voice) => rows[voice].length === 32));
  const inUse = $derived(
    DRUM_VOICES.filter((voice) => rows[voice].some((v) => v > 0) || studio.session.overrides.drums?.[voice]),
  );
  const shown = $derived(showAll ? DRUM_VOICES : inUse);
  const perPage = $derived(layout.stepsPerPage);
  const offset = $derived((page * perPage) % (long ? 32 : 16));
  const playing = $derived(
    studio.playing ? studio.position.step + (long ? (studio.position.sectionBar % 2) * 16 : 0) : -1,
  );

  let paint: number | null = null;

  function write(voice: DrumVoice, step: number, level: number): void {
    const row = [...rows[voice]];
    // Editing the second bar of a one-bar pattern makes it a two-bar pattern.
    if (long && row.length === 16) row.push(...row);
    row[step] = level;
    studio.override('drums', { ...studio.session.overrides.drums, [voice]: row });
  }
  const levelOf = (voice: DrumVoice, step: number): number => rows[voice][step % rows[voice].length] ?? 0;

  function next(level: number): number {
    const index = LEVELS.findIndex((x) => Math.abs(x - level) < 0.14);
    return LEVELS[(index + 1) % LEVELS.length] ?? 0;
  }
  function down(event: PointerEvent, voice: DrumVoice, step: number): void {
    if (event.button !== 0) return;
    (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    paint = next(levelOf(voice, step));
    write(voice, step, paint);
  }
  function enter(event: PointerEvent, voice: DrumVoice, step: number): void {
    if (paint === null || !(event.buttons & 1)) return;
    if (levelOf(voice, step) !== paint) write(voice, step, paint);
  }
  function key(event: KeyboardEvent, voice: DrumVoice, step: number): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    write(voice, step, next(levelOf(voice, step)));
  }
  const describe = (level: number): string =>
    level === 0 ? 'off' : level > 0.9 ? 'accent' : level < 0.45 ? 'ghost' : 'on';
</script>

<svelte:window onpointerup={() => (paint = null)} onpointercancel={() => (paint = null)} />

<StepPages steps={long ? 32 : 16} {page} onchange={(value) => (page = value)} />
<div class="grid">
  {#each shown as voice (voice)}
    <span class={['name', { own: studio.session.overrides.drums?.[voice] }]}>{DRUM_VOICE_NAMES[voice]}</span>
    <div class="steps" style:--count={perPage} role="group" aria-label={DRUM_VOICE_NAMES[voice]}>
      {#each { length: perPage }, i}
        {const step = $derived(offset + i)}
        {const level = $derived(levelOf(voice, step))}
        <button
          class={['step', { beat: i % 8 < 4, now: playing === step }]}
          style:--level={level}
          aria-label="{DRUM_VOICE_NAMES[voice]} step {step + 1}: {describe(level)}"
          onpointerdown={(event) => down(event, voice, step)}
          onpointerenter={(event) => enter(event, voice, step)}
          onkeydown={(event) => key(event, voice, step)}
        ></button>
      {/each}
    </div>
  {/each}
</div>
<button class="key quiet more" onclick={() => (showAll = !showAll)}>
  {showAll ? 'Show only what plays' : 'Show all drums'}
</button>

<style>
  .grid {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 0.3rem 0.6rem;
    margin-top: 0.8rem;
  }
  .name {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--soft);
  }
  .name.own {
    color: var(--lit);
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(var(--count), 1fr);
    gap: 0.14rem;
    touch-action: pan-y;
  }
  .steps button {
    position: relative;
    height: 1.9rem;
    padding: 0;
    border: 0;
    border-radius: 0.22rem;
    background: color-mix(in oklab, var(--well) 70%, var(--panel));
    touch-action: none;
  }
  .steps button.beat {
    background: var(--well);
  }
  .steps button::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: calc(var(--level) * 100%);
    border-radius: inherit;
    background: color-mix(in oklab, var(--lit) calc(45% + var(--level) * 55%), var(--well));
  }
  .steps button.now {
    box-shadow: inset 0 0 0 0.09rem color-mix(in oklab, var(--ink) 75%, transparent);
  }
  .steps button:focus-visible {
    z-index: 1;
    border-radius: 0.22rem;
    outline-offset: 0.05rem;
  }
  .more {
    margin-top: 0.4rem;
    padding-left: 0;
  }
  @media (pointer: coarse) {
    .steps button {
      height: 2.3rem;
    }
  }
</style>
