<script lang="ts">
  import type { ChordTone, NotePattern } from '../../core/notation';
  import { layout } from '../../state/layout.svelte';
  import { studio } from '../../state/studio.svelte';
  import StepPages from './StepPages.svelte';

  type Row = 'O' | 'S' | 'F' | 'T' | 'R' | 'L' | 'X';
  interface Props {
    label: string;
    pattern: NotePattern;
    rows: readonly Row[];
    onchange: (notation: string) => void;
  }
  let { label, pattern, rows, onchange }: Props = $props();

  /* A small piano roll in chord tones. Tap an empty cell for a note and drag right to hold it.
     Tap a note to remove it. */
  const ROWS: Record<Row, { name: string; tones: readonly ChordTone[] }> = {
    O: { name: 'Octave', tones: ['octave'] },
    S: { name: 'Seventh', tones: ['seventh'] },
    F: { name: 'Fifth', tones: ['fifth'] },
    T: { name: 'Third', tones: ['third'] },
    R: { name: 'Root', tones: ['root', 'approach'] },
    L: { name: 'Low fifth', tones: ['lowFifth'] },
    X: { name: 'Chord', tones: ['root', 'third', 'fifth', 'seventh', 'octave', 'lowFifth', 'approach'] },
  };

  interface Cell {
    row: Row;
    step: number;
    length: number;
  }
  const rowOf = (tone: ChordTone): Row =>
    rows.find((row) => ROWS[row].tones.includes(tone)) ?? (rows[0] as Row);
  const cells = $derived<Cell[]>(
    pattern.cells.map((cell) => ({ row: rowOf(cell.tone), step: cell.step, length: cell.length })),
  );

  let page = $state(0);
  const long = $derived(pattern.steps === 32);
  const perPage = $derived(layout.stepsPerPage);
  const offset = $derived((page * perPage) % pattern.steps);
  const playing = $derived(
    studio.playing ? studio.position.step + (long ? (studio.position.sectionBar % 2) * 16 : 0) : -1,
  );

  let draft = $state<Cell | null>(null);

  function notation(list: readonly Cell[]): string {
    const symbols = Array<string>(pattern.steps).fill('.');
    for (const { row, step, length } of [...list].sort((a, b) => a.step - b.step)) {
      for (let i = 0; i < length && step + i < symbols.length; i++) symbols[step + i] = i ? '-' : row;
    }
    return symbols.join('');
  }
  /** One note at a time: whatever a new note covers gives way. */
  const without = (from: number, to: number): Cell[] =>
    cells.flatMap((cell) => {
      if (cell.step >= from && cell.step < to) return [];
      if (cell.step < from && cell.step + cell.length > from) return [{ ...cell, length: from - cell.step }];
      return [cell];
    });

  function down(event: PointerEvent, row: Row, step: number): void {
    if (event.button !== 0) return;
    (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    const hit = cells.find((cell) => cell.row === row && step >= cell.step && step < cell.step + cell.length);
    if (hit) onchange(notation(cells.filter((cell) => cell !== hit)));
    else draft = { row, step, length: 1 };
  }
  function enter(step: number): void {
    if (draft && step >= draft.step) draft = { ...draft, length: step - draft.step + 1 };
  }
  function up(): void {
    if (!draft) return;
    onchange(notation([...without(draft.step, draft.step + draft.length), draft]));
    draft = null;
  }
  function key(event: KeyboardEvent, row: Row, step: number): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    const hit = cells.find((cell) => cell.row === row && cell.step === step);
    onchange(
      notation(
        hit ? cells.filter((cell) => cell !== hit) : [...without(step, step + 1), { row, step, length: 1 }],
      ),
    );
  }
  function stateOf(row: Row, step: number): 'start' | 'hold' | 'off' {
    const list = draft ? [...without(draft.step, draft.step + draft.length), draft] : cells;
    const cell = list.find((c) => c.row === row && step >= c.step && step < c.step + c.length);
    return cell ? (cell.step === step ? 'start' : 'hold') : 'off';
  }
</script>

<svelte:window onpointerup={up} onpointercancel={() => (draft = null)} />

<StepPages steps={pattern.steps} {page} onchange={(value) => (page = value)} />
<div class={['lane', { single: rows.length === 1 }]}>
  {#each rows as row (row)}
    {#if rows.length > 1}<span class="name">{ROWS[row].name}</span>{/if}
    <div class="steps" style:--count={perPage} role="group" aria-label="{label}: {ROWS[row].name}">
      {#each { length: perPage }, i}
        {const step = $derived(offset + i)}
        {const state = $derived(stateOf(row, step))}
        <button
          class={['step', state, { beat: i % 8 < 4, now: playing === step }]}
          aria-label="{ROWS[row].name}, step {step + 1}: {state === 'start'
            ? 'note'
            : state === 'hold'
              ? 'held'
              : 'empty'}"
          onpointerdown={(event) => down(event, row, step)}
          onpointerenter={() => enter(step)}
          onkeydown={(event) => key(event, row, step)}
        ></button>
      {/each}
    </div>
  {/each}
</div>

<style>
  .lane {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 0.14rem 0.6rem;
  }
  .single {
    grid-template-columns: 1fr;
  }
  .name {
    color: var(--soft);
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(var(--count), 1fr);
  }
  button {
    height: 1.35rem;
    padding: 0;
    border: 0;
    border-right: 0.14rem solid var(--panel);
    border-radius: 0.3rem;
    background: color-mix(in oklab, var(--well) 70%, var(--panel));
    touch-action: none;
  }
  .single button {
    height: 2rem;
  }
  button.beat {
    background: var(--well);
  }
  button.start {
    background: var(--accent);
  }
  button.hold {
    margin-left: -0.3rem;
    border-radius: 0 0.3rem 0.3rem 0;
    background: color-mix(in oklab, var(--accent) 68%, var(--well));
  }
  button.now {
    box-shadow: inset 0 0 0 0.09rem color-mix(in oklab, var(--ink) 75%, transparent);
  }
  button:focus-visible {
    z-index: 1;
    outline-offset: -0.1rem;
  }
  @media (pointer: coarse) {
    button {
      height: 1.75rem;
    }
    .single button {
      height: 2.5rem;
    }
  }
</style>
