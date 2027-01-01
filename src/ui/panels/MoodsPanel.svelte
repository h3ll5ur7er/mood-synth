<script lang="ts">
  import Bookmark from '@lucide/svelte/icons/bookmark-plus';
  import Moon from '@lucide/svelte/icons/moon';
  import PenLine from '@lucide/svelte/icons/pen-line';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { GENRES } from '../../catalog/genres';
  import { MOOD_GROUPS, MOOD_IDS, MOODS, type MoodGroup, type MoodId } from '../../catalog/moods';
  import { PALETTES } from '../../catalog/palettes';
  import { JOURNEYS, type Journey } from '../../core/journey';
  import { layout } from '../../state/layout.svelte';
  import { library } from '../../state/library.svelte';
  import { preferences } from '../../state/preferences.svelte';
  import { studio } from '../../state/studio.svelte';
  import { timers } from '../../state/timers.svelte';
  import Section from '../controls/Section.svelte';
  import Slider from '../controls/Slider.svelte';
  import SmallAction from '../controls/SmallAction.svelte';
  import Switch from '../controls/Switch.svelte';
  import { drawing } from '../route-drawing.svelte';
  import { notify } from '../toast.svelte';

  const groups = Object.entries(MOOD_GROUPS).map(([id, name]) => ({
    name,
    moods: MOOD_IDS.filter((mood) => MOODS[mood].group === (id as MoodGroup)),
  }));
  const swatch = (genre: keyof typeof GENRES): string => {
    const { sky, glow } = PALETTES[GENRES[genre].palette];
    return `linear-gradient(135deg, ${sky[0]}, ${sky[1]} 45%, ${glow[1]})`;
  };

  let minutes = $state(20);
  const SLEEP_CHOICES = [15, 30, 45, 60, 90];

  const clock = (seconds: number): string =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

  function saveMood(): void {
    const suggestion = studio.currentMood?.name
      ? `${studio.currentMood.name} 2`
      : `${studio.genre.name} mood`;
    const name = prompt('Name this mood', suggestion);
    if (!name) return;
    library.saveMood(studio.session, name);
    notify(`“${name}” is on your mood field`);
  }
  function startDrawing(): void {
    drawing.start(minutes);
    if (layout.mode === 'phone') layout.closeAll();
  }
  const isRunning = (journey: Journey): boolean => timers.journey?.name === journey.name;
</script>

{#snippet moodKey(id: string, name: string, genre: keyof typeof GENRES)}
  <button class="key mood" aria-pressed={studio.session.mood === id} onclick={() => studio.pickMood(id)}>
    <i style:background={swatch(genre)}></i>{name}
  </button>
{/snippet}

<Section title="My moods">
  {#snippet actions()}<SmallAction label="Save current" icon={Bookmark} onclick={saveMood} />{/snippet}
  {#if library.moods.length}
    <div class="moods">
      {#each library.moods as mood (mood.id)}
        <span class="own">
          {@render moodKey(mood.id, mood.name, mood.genre)}
          <button
            class="key quiet icon"
            aria-label="Delete {mood.name}"
            onclick={() => library.removeMood(mood.id)}
          >
            <Trash2 size="1rem" />
          </button>
        </span>
      {/each}
    </div>
  {:else}
    <p class="note">Shape a sound you like, then save it here. It gets its own place on the picture.</p>
  {/if}
</Section>

{#each groups as group (group.name)}
  <Section title={group.name}>
    <div class="moods">
      {#each group.moods as id (id)}
        {@render moodKey(id, MOODS[id as MoodId].name, MOODS[id as MoodId].genre)}
      {/each}
    </div>
  </Section>
{/each}

<Section title="Journeys">
  <p class="note">The mood travels on its own while you do something else.</p>
  {#if timers.journey}
    {const journey = $derived(timers.journey)}
    <div class="running">
      <strong>{journey.name}</strong>
      <span class="numbers">{clock(timers.progress * journey.minutes * 60)} of {journey.minutes} min</span>
      <div class="bar"><div style:transform="scaleX({timers.progress})"></div></div>
      <button class="key" onclick={() => timers.stopJourney()}>Stop here</button>
    </div>
  {/if}
  <ul class="journeys">
    {#each Object.values(JOURNEYS) as journey (journey.name)}
      <li>
        <button class="key" aria-pressed={isRunning(journey)} onclick={() => timers.startJourney(journey)}>
          <span>{journey.name}<small>{journey.hint}</small></span>
          <span class="numbers">{journey.minutes} min</span>
        </button>
      </li>
    {/each}
    {#each library.journeys as journey (journey.id)}
      <li>
        <button class="key" aria-pressed={isRunning(journey)} onclick={() => timers.startJourney(journey)}>
          <span>{journey.name}<small>Drawn by you</small></span>
          <span class="numbers">{journey.minutes} min</span>
        </button>
        <button
          class="key quiet icon"
          aria-label="Delete {journey.name}"
          onclick={() => library.removeJourney(journey.id)}
        >
          <Trash2 size="1rem" />
        </button>
      </li>
    {/each}
  </ul>
  <div class="draw">
    <Slider
      label="Length of your route"
      value={minutes}
      min={2}
      max={120}
      step={1}
      text="{minutes} min"
      onchange={(value) => (minutes = value)}
    />
    {#if drawing.active}
      <button class="key" onclick={() => drawing.cancel()}>Cancel drawing</button>
    {:else}
      <button class="key" onclick={startDrawing}><PenLine size="1.1rem" />Draw your own route</button>
    {/if}
  </div>
</Section>

<Section title="Sleep timer">
  {#if timers.sleep !== null}
    <div class="running">
      <strong class="numbers">{clock(timers.sleep)}</strong>
      <span>until the music fades out</span>
      <button class="key" onclick={() => timers.cancelSleep()}>Cancel</button>
    </div>
  {:else}
    <div class="row">
      {#each SLEEP_CHOICES as choice (choice)}
        <button class="key numbers" onclick={() => timers.startSleep(choice)}>
          <Moon size="0.95rem" />{choice}
        </button>
      {/each}
    </div>
    <p class="note after">Minutes of playing time. The last 40 seconds fade.</p>
  {/if}
</Section>

<Section title="The mood field">
  <Switch
    label="Let the field pick the genre"
    hint="Dragging close to a mood also switches to its genre"
    checked={preferences.fieldPicksGenre}
    onchange={(value) => (preferences.fieldPicksGenre = value)}
  />
</Section>

<style>
  .moods {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.55rem;
  }
  .mood {
    justify-content: flex-start;
    width: 100%;
    padding-left: 0.5rem;
    text-align: left;
  }
  .mood i {
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 0.35rem;
  }
  .own {
    display: flex;
  }
  .journeys {
    display: grid;
    gap: 0.55rem;
    margin-top: 0.75rem;
  }
  .journeys li {
    display: flex;
  }
  .journeys .key:first-child {
    flex: 1;
    justify-content: space-between;
    padding-block: 0.5rem;
    text-align: left;
  }
  small {
    display: block;
    margin-top: 0.15rem;
    font-size: 0.8125rem;
    font-weight: 500;
    opacity: 0.82;
  }
  .draw {
    display: grid;
    gap: 0.5rem;
    margin-top: 1.1rem;
  }
  .running {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.5rem 0.75rem;
    margin-top: 0.75rem;
    padding: 0.75rem;
    border-radius: var(--radius);
    background: var(--well);
    box-shadow: var(--inset);
  }
  .bar {
    grid-column: 1 / -1;
    grid-row: 2;
    height: 0.35rem;
    border-radius: 1rem;
    overflow: hidden;
    background: var(--panel);
  }
  .bar div {
    height: 100%;
    background: var(--lit);
    transform-origin: left;
  }
  .after {
    margin-top: 0.6rem;
  }
</style>
