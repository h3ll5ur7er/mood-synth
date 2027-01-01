<script lang="ts">
  import { layout } from '../../state/layout.svelte';
  import Segmented from './Segmented.svelte';

  /** Tabs for patterns that are longer than what fits next to each other. */
  interface Props {
    steps: number;
    page: number;
    onchange: (page: number) => void;
  }
  let { steps, page, onchange }: Props = $props();
  const perPage = $derived(layout.stepsPerPage);
  const pages = $derived(
    Array.from({ length: steps / perPage }, (_, i) => ({
      value: i,
      name: perPage === 16 ? `Bar ${i + 1}` : `${i * perPage + 1}–${(i + 1) * perPage}`,
    })),
  );
</script>

{#if pages.length > 1}
  <div>
    <Segmented label="Steps" value={page % pages.length} options={pages} {onchange} />
  </div>
{/if}

<style>
  div {
    margin-block: 0.7rem;
  }
</style>
