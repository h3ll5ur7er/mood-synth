import { encodeSession } from '../core/share';
import { studio } from '../state/studio.svelte';
import { notify } from './toast.svelte';

/** A link that opens exactly this track. The music is in the link, no server is involved. */
export async function createLink(): Promise<string> {
  const url = new URL(location.href);
  url.search = '';
  url.hash = `t=${await encodeSession(studio.session)}`;
  return url.href;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function shareTrack(): Promise<void> {
  const url = await createLink();
  const { title } = studio.song;
  // Phones have a share sheet worth using. On desktops a copied link is quicker.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: `${title} · Mood Synth`, url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  notify((await copyText(url)) ? 'Link copied' : 'Could not copy. The link is in the Library panel.');
}

export function download(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
