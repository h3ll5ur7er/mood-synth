/* Shows one scene with made-up signals. Used by tools/scenes.mjs for contact sheets. */
import { GENRES, GENRE_IDS } from '../../src/catalog/genres';
import { PALETTES, type PaletteId } from '../../src/catalog/palettes';
import type { SceneId } from '../../src/catalog/scenes';
import { Renderer } from '../../src/visuals/renderer';
import { Signals } from '../../src/visuals/signals';

const canvas = document.querySelector('canvas') as HTMLCanvasElement;
const renderer = new Renderer(canvas);

async function show(scene: SceneId, palette?: PaletteId): Promise<string> {
  const match = GENRE_IDS.find((id) => GENRES[id].scene === scene);
  renderer.setPalette(PALETTES[palette ?? GENRES[match ?? 'synthwave'].palette]);
  await renderer.setScene(scene);
  renderer.resize(innerWidth, innerHeight);
  const signals = new Signals();
  signals.time = 87.3;
  signals.beat = 21.3;
  signals.kick = 0.4;
  signals.level = 0.5;
  signals.energy = 0.7;
  for (let i = 0; i < signals.bands.length; i++) {
    signals.bands[i] =
      255 * Math.max(0.05, (0.85 - i / 90) * (0.55 + 0.45 * Math.sin(i * 1.7) * Math.cos(i * 0.6)));
  }
  for (let i = 0; i < 18; i++) {
    signals.notes.push({
      time: 100 - i * 0.33,
      duration: 0.3,
      midi: 62 + ((i * 5) % 17),
      velocity: 0.8,
      channel: i % 3 ? 'arp' : 'lead',
    });
  }
  for (let i = 0; i < 30; i++) renderer.draw(signals, 0.3, 100);
  return canvas.toDataURL('image/png');
}
Object.assign(window, { show });
