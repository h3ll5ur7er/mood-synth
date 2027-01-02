<script lang="ts">
  import { onMount } from 'svelte';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import type { Mixer } from '../../audio/mixer';
  import { CHANNELS, type ChannelId } from '../../core/channels';
  import { DELAY_TIMES, DELAY_TIME_IDS, FX_KNOBS, type FxKnob } from '../../core/fx';
  import { clamp01 } from '../../core/math';
  import { studio } from '../../state/studio.svelte';
  import Fader from '../controls/Fader.svelte';
  import Knob from '../controls/Knob.svelte';
  import Section from '../controls/Section.svelte';
  import Segmented from '../controls/Segmented.svelte';
  import SmallAction from '../controls/SmallAction.svelte';

  const own = $derived(studio.session.overrides.fx);
  const { mix } = $derived(studio.session);
  const changed = $derived(
    CHANNELS.some((id) => mix[id].mute || mix[id].solo || mix[id].pan !== 0 || mix[id].level !== 0.7),
  );
  let levels = $state.raw(Object.fromEntries(CHANNELS.map((id) => [id, 0])) as Record<ChannelId, number>);

  /* Meters only run while this panel is open. */
  onMount(() => {
    const samples = new Float32Array(512);
    let strips: Mixer['strips'] | undefined;
    let request = requestAnimationFrame(read);
    function read(): void {
      request = requestAnimationFrame(read);
      strips = studio.player.engine?.mixer.strips;
      if (!strips || !studio.playing) {
        if (Object.values(levels).some((v) => v > 0))
          levels = { ...levels, ...Object.fromEntries(CHANNELS.map((id) => [id, 0])) };
        return;
      }
      levels = Object.fromEntries(
        CHANNELS.map((id) => {
          strips?.[id].openMeter().getFloatTimeDomainData(samples);
          const peak = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
          const decibels = 20 * Math.log10(peak + 1e-5);
          return [id, Math.max(clamp01((decibels + 48) / 48), levels[id] * 0.9)];
        }),
      ) as Record<ChannelId, number>;
    }
    return () => {
      cancelAnimationFrame(request);
      for (const id of CHANNELS) strips?.[id].closeMeter();
    };
  });
</script>

<Section title="Channels">
  {#snippet actions()}<SmallAction
      label="Reset"
      icon={RotateCcw}
      disabled={!changed}
      onclick={() => studio.resetMix()}
    />{/snippet}
  <div class="strips">
    {#each CHANNELS as channel (channel)}<Fader {channel} level={levels[channel]} />{/each}
  </div>
</Section>

<Section title="Effects" lock="fx">
  {#snippet actions()}<SmallAction
      label="Auto"
      icon={RotateCcw}
      disabled={!own}
      onclick={() => studio.override('fx', undefined)}
    />{/snippet}
  <div class="knobs">
    {#each Object.entries(FX_KNOBS) as [id, info] (id)}
      {const knob = $derived(id as FxKnob)}
      <Knob
        label={info.name}
        hint={info.hint}
        value={studio.fx[knob]}
        auto={own?.[knob] === undefined}
        onchange={(value) => studio.setFx(knob, value)}
        onreset={() => studio.setFx(knob, undefined)}
      />
    {/each}
  </div>
  <p class="note">Dotted rings follow the genre. Double click a knob to give it back.</p>
</Section>

<Section title="Echo time">
  <Segmented
    label="Echo time"
    value={studio.fx.delayTime}
    options={DELAY_TIME_IDS.map((id) => ({ value: id, name: DELAY_TIMES[id].name.replace(' dotted', '.') }))}
    onchange={(value) => studio.setFx('delayTime', value)}
  />
</Section>

<Section title="Master">
  <div class="knobs">
    <Knob
      label="Low"
      min={-1}
      value={studio.session.master.low}
      initial={0}
      onchange={(low) => studio.setMaster({ low })}
    />
    <Knob
      label="Mid"
      min={-1}
      value={studio.session.master.mid}
      initial={0}
      onchange={(mid) => studio.setMaster({ mid })}
    />
    <Knob
      label="High"
      min={-1}
      value={studio.session.master.high}
      initial={0}
      onchange={(high) => studio.setMaster({ high })}
    />
    <Knob
      label="Volume"
      value={studio.session.master.volume}
      initial={0.85}
      onchange={(volume) => studio.setMaster({ volume })}
    />
  </div>
</Section>

<style>
  .strips {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 0.3rem;
  }
  .strips :global(.knob) {
    --size: 2.3rem;
  }
  .knobs {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.9rem 0.2rem;
  }
  .note {
    margin-top: 0.9rem;
  }
</style>
