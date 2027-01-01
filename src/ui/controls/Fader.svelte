<script lang="ts">
  import { NEUTRAL_LEVEL } from '../../core/session';
  import { CHANNEL_NAMES, type ChannelId } from '../../core/channels';
  import { studio } from '../../state/studio.svelte';
  import Knob from './Knob.svelte';

  let { channel, level }: { channel: ChannelId; level: number } = $props();
  const mix = $derived(studio.session.mix[channel]);
  const name = $derived(CHANNEL_NAMES[channel]);
  const SHORT: Partial<Record<ChannelId, string>> = { perc: 'Perc', atmos: 'Atmos' };
</script>

<div class="strip" role="group" aria-label={name}>
  <div class="well">
    <div class="meter"><div style:transform="scaleY({level})"></div></div>
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      value={mix.level}
      aria-label="{name} level"
      aria-orientation="vertical"
      oninput={(event) => studio.setMix(channel, { level: event.currentTarget.valueAsNumber })}
      ondblclick={() => studio.setMix(channel, { level: NEUTRAL_LEVEL })}
    />
  </div>
  <Knob
    label="Pan"
    size="small"
    min={-1}
    value={mix.pan}
    initial={0}
    onchange={(pan) => studio.setMix(channel, { pan })}
  />
  <button
    class="key mute"
    aria-pressed={mix.mute}
    aria-label="Mute {name}"
    onclick={() => studio.setMix(channel, { mute: !mix.mute })}
  >
    M
  </button>
  <button
    class="key solo"
    aria-pressed={mix.solo}
    aria-label="Solo {name}"
    onclick={() => studio.setMix(channel, { solo: !mix.solo })}
  >
    S
  </button>
  <span class="name">{SHORT[channel] ?? name}</span>
</div>

<style>
  .strip {
    display: grid;
    justify-items: center;
    gap: 0.45rem;
  }
  .well {
    position: relative;
    display: grid;
    justify-items: center;
    width: 100%;
    height: 11rem;
  }
  .meter {
    position: absolute;
    inset: 0.3rem 0.1rem 0.3rem auto;
    width: 0.25rem;
    border-radius: 1rem;
    overflow: hidden;
    background: var(--well);
  }
  .meter div {
    height: 100%;
    background: linear-gradient(0deg, var(--lit) 72%, var(--accent) 90%);
    transform-origin: bottom;
  }
  input {
    appearance: none;
    width: 2rem;
    height: 100%;
    margin: 0;
    writing-mode: vertical-lr;
    direction: rtl;
    background: linear-gradient(var(--well), var(--well)) center / 0.4rem 100% no-repeat;
    cursor: pointer;
    touch-action: none;
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 2rem;
    height: 1.25rem;
    border-radius: 0.28rem;
    background: linear-gradient(var(--cap) 40%, var(--accent) 40% 60%, var(--cap) 60%);
    box-shadow: var(--key);
  }
  input::-moz-range-thumb {
    width: 2rem;
    height: 1.25rem;
    border: 0;
    border-radius: 0.28rem;
    background: linear-gradient(var(--cap) 40%, var(--accent) 40% 60%, var(--cap) 60%);
    box-shadow: var(--key);
  }
  .key {
    width: 100%;
    min-height: 1.9rem;
    padding: 0;
    font-size: 0.8125rem;
  }
  .mute[aria-pressed='true'] {
    background: var(--accent);
    color: var(--on-accent);
  }
  .name {
    font-size: 0.75rem;
    font-weight: 600;
  }
  @media (pointer: coarse) {
    .key {
      min-height: 2.4rem;
    }
  }
</style>
