<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { COLUMN, layout, type PanelId } from '../state/layout.svelte';
  import { PANEL_INFO } from './panels/registry';

  let { id, onresize }: { id: PanelId; onresize?: (height: number) => void } = $props();
  const info = $derived(PANEL_INFO[id]);
  const Content = $derived(info.content);

  /* On phones the header is a handle: drag it to resize the sheet, or down to close it. */
  let grab: { y: number; height: number } | null = null;
  function down(event: PointerEvent): void {
    if (!onresize || (event.target as HTMLElement).closest('button')) return;
    const header = event.currentTarget as HTMLElement;
    header.setPointerCapture(event.pointerId);
    grab = { y: event.clientY, height: header.parentElement?.clientHeight ?? 0 };
  }
  function move(event: PointerEvent): void {
    if (!grab) return;
    const height = grab.height + grab.y - event.clientY;
    if (height < 7 * layout.rem) {
      grab = null;
      layout.close(id);
    } else {
      onresize?.(height);
    }
  }
</script>

<section class="panel {layout.mode}" aria-label={info.name} style:--column="{COLUMN}rem">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <header
    onpointerdown={down}
    onpointermove={move}
    onpointerup={() => (grab = null)}
    onpointercancel={() => (grab = null)}
  >
    <h2>{info.name}</h2>
    <button class="key quiet icon" aria-label="Close {info.name}" onclick={() => layout.close(id)}>
      <X size="1.25rem" />
    </button>
  </header>
  <div class="content"><Content /></div>
</section>

<style>
  .panel {
    display: grid;
    grid-template-rows: auto 1fr;
    width: var(--column);
    min-height: 0;
    border-left: var(--hairline);
    background: var(--panel);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.55rem 0.5rem 0.55rem 1.1rem;
    border-bottom: var(--hairline);
  }
  h2 {
    font-family: var(--display);
    font-size: 1.3rem;
    font-weight: 720;
    font-stretch: 112%;
    line-height: 1;
  }
  .content {
    overflow: hidden auto;
    padding: 0 1.1rem 2rem;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
    container: panel / inline-size;
  }
  .phone {
    width: 100%;
    border: 0;
    border-top: var(--hairline);
    border-radius: 1rem 1rem 0 0;
    box-shadow: 0 -0.6rem 2rem color-mix(in srgb, var(--edge) 45%, transparent);
    animation: rise 0.28s var(--ease);
  }
  .phone header {
    position: relative;
    touch-action: none;
    cursor: ns-resize;
  }
  .phone header::before {
    content: '';
    position: absolute;
    top: 0.4rem;
    left: 50%;
    width: 2.6rem;
    height: 0.25rem;
    border-radius: 1rem;
    background: var(--line);
    translate: -50% 0;
  }
  .short {
    width: min(50vw, 24rem);
  }
  .desk {
    animation: appear 0.22s var(--ease);
  }
  @keyframes rise {
    from {
      transform: translateY(3rem);
      opacity: 0;
    }
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
