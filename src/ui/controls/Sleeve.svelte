<script lang="ts">
  import type { Palette } from '../../catalog/palettes';
  import type { SceneId } from '../../catalog/scenes';

  /* A tiny record sleeve: the scene as a flat print in the colours of the palette. */
  interface Props {
    palette: Palette;
    scene: SceneId;
  }
  let { palette, scene }: Props = $props();
  const id = $props.id();
  const [top, middle, low] = $derived(palette.sky);
  const [glow, warm] = $derived(palette.glow);
  const petals = Array.from({ length: 10 }, (_, i) => i * 36);
</script>

<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="{id}s" x2="0" y2="1">
      <stop stop-color={top} /><stop offset=".55" stop-color={middle} /><stop offset="1" stop-color={low} />
    </linearGradient>
    <linearGradient id="{id}g" x2="0" y2="1">
      <stop stop-color={glow} /><stop offset="1" stop-color={warm} />
    </linearGradient>
  </defs>
  <rect width="120" height="80" fill="url(#{id}s)" />
  {#if scene === 'horizon'}
    <circle cx="74" cy="44" r="21" fill="url(#{id}g)" />
    <path d="M50 47h48M50 52.5h48" stroke={low} stroke-width="1.6" />
    <path d="M0 57h120v23H0z" fill={palette.ground} />
    <path
      d="M0 62h120M0 70h120M60 57 20 80M60 57v23M60 57l40 23M60 57-20 76M60 57l80 19"
      stroke={palette.accent}
      stroke-width=".9"
    />
  {:else if scene === 'aurora'}
    {#each [12, 24, 33, 47, 58, 66, 81, 93, 104] as x, i (x)}
      <path
        d="M{x} {8 + ((i * 7) % 13)}v{34 + ((i * 11) % 15)}"
        stroke={i % 3 ? palette.lit : low}
        stroke-width={5 + (i % 3) * 2.5}
        stroke-linecap="round"
        opacity=".55"
      />
    {/each}
    <path d="m0 60 18-14 15 11 22-19 24 21 17-12 24 16v17H0z" fill={palette.ground} />
  {:else if scene === 'nebula'}
    <circle cx="44" cy="46" r="30" fill={middle} opacity=".75" />
    <circle cx="80" cy="30" r="25" fill={palette.accent} opacity=".42" />
    <circle cx="62" cy="40" r="15" fill={low} opacity=".6" />
    <circle cx="60" cy="40" r="5" fill={glow} />
    <path
      d="M18 16h.1M98 58h.1M30 66h.1M104 14h.1M72 68h.1M12 42h.1M88 8h.1"
      stroke={glow}
      stroke-width="2"
      stroke-linecap="round"
    />
  {:else if scene === 'tunnel'}
    <rect width="120" height="80" fill={palette.ground} />
    {#each [52, 38, 26, 16, 8] as size, i (size)}
      <rect
        x={60 - size}
        y={40 - size}
        width={size * 2}
        height={size * 2}
        rx={size * 0.28}
        transform="rotate({i * 11} 60 40)"
        fill={[middle, palette.ground, palette.accent, palette.ground, glow][i]}
      />
    {/each}
  {:else if scene === 'pixel'}
    <path d="M76 14h16v4h4v16h-4v4H76v-4h-4V18h4z" fill="url(#{id}g)" />
    <path d="M14 20h16v-4h12v4h8v6H14z" fill="#fff" />
    <path
      d="M8 62v-8h8v8zM20 62V46h8v16zM32 62V38h8v24zM44 62V50h8v12zM56 62V42h8v20zM68 62v-8h8v8zM80 62V48h8v14zM92 62V40h8v22zM104 62V52h8v10z"
      fill={palette.accent}
    />
    <path d="M0 62h120v18H0z" fill={palette.ground} />
    <path d="M0 62h120v4H0z" fill={palette.lit} />
  {:else if scene === 'rain'}
    <rect width="120" height="80" fill={palette.ground} opacity=".55" />
    {#each [[22, 50, 13], [46, 30, 9], [66, 56, 16], [92, 34, 12], [104, 62, 9], [36, 68, 8], [78, 18, 6]] as [x, y, r], i (x)}
      <circle cx={x} cy={y} {r} fill={[palette.lit, palette.accent, low, glow][i % 4]} opacity=".62" />
    {/each}
    <path
      d="M30 10v16M58 6v12M84 44v18M14 22v10M110 12v20M52 50v14"
      stroke={glow}
      stroke-width="1"
      opacity=".7"
    />
  {:else if scene === 'liquid'}
    <path
      d="M18 80c-4-22 14-26 12-44S46 8 58 20s-4 26 10 30 12-28 30-26 14 30 2 36 6 12 8 20z"
      fill="url(#{id}g)"
    />
    <circle cx="86" cy="62" r="8" fill={palette.accent} /><circle
      cx="28"
      cy="18"
      r="6"
      fill={palette.accent}
    />
  {:else if scene === 'ocean'}
    <circle cx="60" cy="28" r="15" fill="url(#{id}g)" />
    <path d="M0 46h120v34H0z" fill={palette.ground} />
    <path
      d="M52 50h16M46 55h28M54 60h14M42 66h32M50 73h24"
      stroke={glow}
      stroke-width="2.2"
      stroke-linecap="round"
    />
  {:else if scene === 'lasers'}
    <rect width="120" height="80" fill={palette.ground} opacity=".5" />
    <path
      d="M20 0 58 80M40 0 24 80M62 0l34 80M84 0 50 80M104 0 76 80"
      stroke={palette.accent}
      stroke-width="2.2"
    />
    <path d="M30 0l70 80M96 0 10 80" stroke={palette.lit} stroke-width="1.6" />
    <path
      d="M0 80V68q5-8 10 0 5-9 10 0 5-7 10 0 5-9 10 0 5-8 10 0 5-9 10 0 5-7 10 0 5-9 10 0 5-8 10 0 5-9 10 0 5-7 10 0 5-9 10 0v12z"
      fill={palette.ground}
    />
  {:else if scene === 'orbit'}
    <rect width="120" height="80" fill={palette.ground} opacity=".62" />
    <circle
      cx="60"
      cy="40"
      r="26"
      fill="none"
      stroke={palette.accent}
      stroke-width="5"
      stroke-dasharray="1.6 2.4"
    />
    <circle cx="60" cy="40" r="17" fill="url(#{id}g)" />
    <ellipse
      cx="60"
      cy="40"
      rx="48"
      ry="13"
      fill="none"
      stroke={palette.lit}
      stroke-width="1"
      transform="rotate(-20 60 40)"
    />
    <circle cx="103" cy="24" r="3" fill={glow} />
  {:else if scene === 'kaleido'}
    <rect width="120" height="80" fill={palette.ground} opacity=".4" />
    {#each [0, 30, 60] as turn (turn)}
      <path
        d="M60-8 74 40 60 88 46 40zM12 40l48-14 48 14-48 14z"
        fill={turn === 30 ? palette.lit : palette.accent}
        opacity=".6"
        transform="rotate({turn} 60 40)"
      />
    {/each}
    <circle cx="60" cy="40" r="8" fill={glow} />
  {:else if scene === 'contour'}
    <rect width="120" height="80" fill={palette.ground} opacity=".35" />
    <g fill="none" stroke={palette.lit} stroke-width="1.3">
      <path d="M44 40c0-10 12-15 22-11s16 9 11 17-33 6-33-6z" />
      <path d="M34 41C32 24 52 15 70 20s26 15 18 28-52 12-54-7z" opacity=".85" />
      <path d="M23 42C19 16 50 4 74 11s38 21 26 41-73 18-77-10z" opacity=".68" />
      <path d="M11 44C5 6 48-7 79 2s50 27 35 54S17 86 11 44z" opacity=".5" />
    </g>
    <circle cx="62" cy="39" r="4" fill={palette.accent} />
  {:else}
    {#each petals as turn (turn)}
      <ellipse
        cx="60"
        cy="18"
        rx="8.5"
        ry="20"
        fill={turn % 72 ? palette.accent : low}
        opacity=".82"
        transform="rotate({turn} 60 40)"
      />
    {/each}
    <circle cx="60" cy="40" r="9" fill="url(#{id}g)" />
  {/if}
</svg>

<style>
  svg {
    width: 100%;
    height: 100%;
  }
</style>
