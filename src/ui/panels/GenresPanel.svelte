<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import { FAMILIES, GENRES, GENRE_IDS } from '../../catalog/genres';
  import { PALETTES } from '../../catalog/palettes';
  import { studio } from '../../state/studio.svelte';
  import Sleeve from '../controls/Sleeve.svelte';

  let query = $state('');
  const matches = $derived(
    GENRE_IDS.filter((id) =>
      `${GENRES[id].name} ${GENRES[id].blurb}`.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const shelves = $derived(
    Object.entries(FAMILIES)
      .map(([family, name]) => ({ name, genres: matches.filter((id) => GENRES[id].family === family) }))
      .filter((shelf) => shelf.genres.length),
  );
</script>

<div class="search">
  <Search size="1.1rem" />
  <input
    class="field"
    type="search"
    placeholder="Search {GENRE_IDS.length} genres"
    aria-label="Search genres"
    bind:value={query}
  />
</div>

{#each shelves as shelf (shelf.name)}
  <section>
    <h3>{shelf.name}</h3>
    <div class="shelf">
      {#each shelf.genres as id (id)}
        {const genre = $derived(GENRES[id])}
        {const palette = $derived(PALETTES[genre.palette])}
        <button
          aria-pressed={studio.session.genre === id}
          title={genre.blurb}
          style:--ground={palette.ground}
          onclick={() => studio.pickGenre(id)}
        >
          <Sleeve {palette} scene={genre.scene} />
          <span><strong>{genre.name}</strong><small class="numbers">{genre.bpm}</small></span>
        </button>
      {/each}
    </div>
  </section>
{:else}
  <p class="note empty">No genre matches “{query}”.</p>
{/each}

<style>
  .search {
    position: sticky;
    top: 0;
    z-index: 2;
    display: grid;
    align-items: center;
    padding-block: 0.9rem 0.6rem;
    background: var(--panel);
  }
  .search > :global(*) {
    grid-area: 1 / 1;
  }
  .search > :global(svg) {
    z-index: 1;
    margin-left: 0.75rem;
    color: var(--soft);
    pointer-events: none;
  }
  .search input {
    padding-left: 2.4rem;
  }
  h3 {
    margin: 0.75rem 0 0.6rem;
    font-size: 1rem;
  }
  .shelf {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.65rem;
  }
  button {
    display: grid;
    grid-template-rows: 5.4rem auto;
    padding: 0;
    border: 0;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--raised);
    text-align: left;
    box-shadow: var(--key);
    transition:
      transform 0.12s var(--ease),
      background-color 0.15s;
  }
  button span {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.4rem;
    padding: 0.4rem 0.6rem 0.5rem;
  }
  strong {
    overflow: hidden;
    font-size: 0.875rem;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--soft);
    font-size: 0.75rem;
    font-weight: 600;
  }
  button[aria-pressed='true'] {
    background: var(--lit);
    color: var(--on-lit);
  }
  button[aria-pressed='true'] small {
    color: inherit;
  }
  @media (hover: hover) {
    button:hover {
      transform: translateY(-0.15rem);
    }
  }
  button:active {
    transform: translateY(0.1rem);
  }
  .empty {
    padding-top: 1rem;
  }
</style>
