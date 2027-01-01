import type { Component } from 'svelte';
import AudioWaveform from '@lucide/svelte/icons/audio-waveform';
import CloudRain from '@lucide/svelte/icons/cloud-rain';
import Compass from '@lucide/svelte/icons/compass';
import Disc3 from '@lucide/svelte/icons/disc-3';
import Grid3x3 from '@lucide/svelte/icons/grid-3x3';
import LibraryBig from '@lucide/svelte/icons/library-big';
import ListMusic from '@lucide/svelte/icons/list-music';
import Music4 from '@lucide/svelte/icons/music-4';
import Settings2 from '@lucide/svelte/icons/settings-2';
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import SlidersVertical from '@lucide/svelte/icons/sliders-vertical';
import type { PanelId } from '../../state/layout.svelte';
import ArrangePanel from './ArrangePanel.svelte';
import BeatPanel from './BeatPanel.svelte';
import GenresPanel from './GenresPanel.svelte';
import HarmonyPanel from './HarmonyPanel.svelte';
import LibraryPanel from './LibraryPanel.svelte';
import MixPanel from './MixPanel.svelte';
import MoodsPanel from './MoodsPanel.svelte';
import ScenePanel from './ScenePanel.svelte';
import SettingsPanel from './SettingsPanel.svelte';
import ShapePanel from './ShapePanel.svelte';
import SoundPanel from './SoundPanel.svelte';

interface PanelInfo {
  name: string;
  icon: Component<{ size?: string | number }>;
  content: Component;
}

export const PANEL_INFO: Record<PanelId, PanelInfo> = {
  moods: { name: 'Moods', icon: Compass, content: MoodsPanel },
  genres: { name: 'Genres', icon: Disc3, content: GenresPanel },
  shape: { name: 'Shape', icon: SlidersHorizontal, content: ShapePanel },
  sound: { name: 'Sound', icon: AudioWaveform, content: SoundPanel },
  beat: { name: 'Beat', icon: Grid3x3, content: BeatPanel },
  harmony: { name: 'Harmony', icon: Music4, content: HarmonyPanel },
  arrange: { name: 'Arrange', icon: ListMusic, content: ArrangePanel },
  mix: { name: 'Mix', icon: SlidersVertical, content: MixPanel },
  scene: { name: 'Scene', icon: CloudRain, content: ScenePanel },
  library: { name: 'Library', icon: LibraryBig, content: LibraryPanel },
  settings: { name: 'Settings', icon: Settings2, content: SettingsPanel },
};
