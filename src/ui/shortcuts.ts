import { CHANNELS } from '../core/channels';
import { layout } from '../state/layout.svelte';
import { library } from '../state/library.svelte';
import { studio } from '../state/studio.svelte';
import { notify } from './toast.svelte';

export const SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: 'Space', does: 'Play or pause' },
  { keys: 'N', does: 'New track, same settings' },
  { keys: 'P', does: 'Previous track' },
  { keys: 'R', does: 'Surprise me' },
  { keys: 'S', does: 'Save or unsave this track' },
  { keys: 'L', does: 'Repeat this section' },
  { keys: 'F', does: 'Picture only' },
  { keys: '1 … 9', does: 'Jump to a section' },
  { keys: '⇧ 1 … 8', does: 'Mute a channel' },
  { keys: 'Ctrl Z', does: 'Undo, with Shift redo' },
  { keys: '← ↑ ↓ →', does: 'Move the puck while it has focus' },
];

/** Space belongs to buttons and letters belong to text fields while those have focus. */
function isBusy(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.matches('input:not([type=range], [type=checkbox]), textarea, select')) return true;
  return (key === ' ' || key === 'Enter') && target.matches('button, input, a, label, [role=slider]');
}

export function handleShortcut(event: KeyboardEvent): void {
  if (isBusy(event.target, event.key)) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) studio.redo();
    else studio.undo();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  if (digit) {
    const index = Number(digit) - 1;
    const channel = CHANNELS[index];
    if (!event.shiftKey) studio.jumpToSection(index);
    else if (channel) studio.setMix(channel, { mute: !studio.session.mix[channel].mute });
    return;
  }

  const actions: Record<string, () => void> = {
    ' ': () => studio.toggle(),
    n: () => studio.newTrack(),
    p: () => studio.previousTrack(),
    r: () => studio.surprise(),
    s: () =>
      notify(library.toggleTrack(studio.session) ? 'Saved to your library' : 'Removed from your library'),
    l: () => studio.setHold(!studio.session.hold),
    f: () => (layout.immersive = !layout.immersive),
    Escape: () => (layout.immersive = false),
  };
  const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!action) return;
  event.preventDefault();
  action();
}
