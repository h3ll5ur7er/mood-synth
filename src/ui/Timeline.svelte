<script lang="ts">
  import { studio } from '../state/studio.svelte';

  const sections = $derived(studio.song.sections);
  const here = $derived(studio.position);
</script>

<nav aria-label="Song sections">
  {#each sections as section, i (i)}
    {const name = $derived(studio.sectionName(section.kind))}
    {const done = $derived(
      i < here.section ? 1 : i > here.section ? 0 : (here.sectionBar + (here.step + 1) / 16) / section.bars,
    )}
    <button
      class={{ current: i === here.section, pending: studio.pendingSection === i }}
      style:flex-grow={section.bars}
      style:--done={done}
      aria-label="{name}, {section.bars} bars"
      aria-current={i === here.section ? 'true' : undefined}
      onclick={() => studio.jumpToSection(i)}
    >
      <span>{name}</span>
    </button>
  {/each}
</nav>

<style>
  nav {
    display: flex;
    gap: 0.2rem;
    font-size: 0.8125rem;
  }
  button {
    position: relative;
    flex-basis: 0;
    min-height: 2rem;
    padding: 0 0.35rem;
    border: 0;
    border-radius: calc(var(--radius) * 0.7);
    overflow: hidden;
    background: var(--well);
    color: var(--soft);
    font-size: inherit;
    font-weight: 600;
    text-align: left;
    container-type: inline-size;
  }
  button::before {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(in oklab, var(--lit) 26%, var(--well));
    transform: scaleX(var(--done));
    transform-origin: left;
  }
  .current {
    min-width: 4.6rem;
    color: var(--ink);
  }
  .current::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 0.2rem;
    background: var(--lit);
    transform: scaleX(var(--done));
    transform-origin: left;
  }
  .pending {
    color: var(--lit);
    animation: wait 0.5s steps(2) infinite;
  }
  @keyframes wait {
    50% {
      color: var(--ink);
    }
  }
  span {
    position: relative;
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: clip;
  }
  /* A clipped word is worse than none. The label stays available to screen readers. */
  @container (width < 2.9rem) {
    span {
      visibility: hidden;
    }
  }
  @media (hover: hover) {
    button:hover {
      color: var(--ink);
    }
  }
  @media (pointer: coarse) {
    button {
      min-height: 2.4rem;
    }
  }
</style>
