import type { ChannelId } from './channels';

export const SECTION_KINDS = ['intro', 'verse', 'build', 'drop', 'break', 'bridge', 'outro'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export interface SectionSpec {
  kind: SectionKind;
  bars: number;
  /** Channels that rest in this section, on top of the profile below. */
  rests?: ChannelId[];
}

export interface Section extends SectionSpec {
  /** First bar of the section within the song. */
  start: number;
}

interface SectionProfile {
  name: string;
  levels: Record<ChannelId, number>;
  /** How far the music filter is open at the start and the end of the section. */
  filter: readonly [number, number];
}

export const SECTION_PROFILES: Record<SectionKind, SectionProfile> = {
  intro: {
    name: 'Intro',
    levels: { drums: 0.8, perc: 0.8, bass: 0, chords: 0.55, pad: 0.8, arp: 1, lead: 0, atmos: 1 },
    filter: [0.4, 0.78],
  },
  verse: {
    name: 'Groove',
    levels: { drums: 1, perc: 0.85, bass: 1, chords: 0.75, pad: 0.6, arp: 0.9, lead: 0, atmos: 1 },
    filter: [0.74, 0.88],
  },
  build: {
    name: 'Build',
    levels: { drums: 1, perc: 0.7, bass: 0, chords: 0.9, pad: 0.9, arp: 1, lead: 0, atmos: 1 },
    filter: [0.4, 1],
  },
  drop: {
    name: 'Drop',
    levels: { drums: 1, perc: 1, bass: 1, chords: 1, pad: 0.75, arp: 0.8, lead: 1, atmos: 0.8 },
    filter: [1, 1],
  },
  break: {
    name: 'Break',
    levels: { drums: 0, perc: 0.45, bass: 0, chords: 0.5, pad: 1, arp: 0.6, lead: 0.7, atmos: 1 },
    filter: [0.6, 0.84],
  },
  bridge: {
    name: 'Bridge',
    levels: { drums: 0.75, perc: 0.9, bass: 0.9, chords: 0.6, pad: 0.9, arp: 0.8, lead: 0.55, atmos: 1 },
    filter: [0.8, 0.92],
  },
  outro: {
    name: 'Outro',
    levels: { drums: 0.9, perc: 0.8, bass: 0.9, chords: 0.4, pad: 0.7, arp: 0.9, lead: 0, atmos: 1 },
    filter: [0.9, 0.38],
  },
};

const s = (kind: SectionKind, bars: number): SectionSpec => ({ kind, bars });

/** Song shapes. Genres pick one, and the Arrange panel can rebuild it freely. */
export const FORMS = {
  club: {
    name: 'Club',
    sections: [
      s('intro', 4),
      s('verse', 8),
      s('build', 8),
      s('drop', 16),
      s('break', 8),
      s('build', 8),
      s('drop', 16),
      s('outro', 8),
    ],
  },
  hit: {
    name: 'Radio hit',
    sections: [
      s('intro', 4),
      s('verse', 8),
      s('build', 4),
      s('drop', 8),
      s('verse', 8),
      s('build', 4),
      s('drop', 8),
      s('bridge', 8),
      s('drop', 16),
      s('outro', 4),
    ],
  },
  hypnotic: {
    name: 'Hypnotic',
    sections: [
      s('intro', 8),
      s('verse', 16),
      s('build', 4),
      s('drop', 16),
      s('bridge', 8),
      s('break', 8),
      s('build', 4),
      s('drop', 24),
      s('outro', 8),
    ],
  },
  bass: {
    name: 'Double drop',
    sections: [
      s('intro', 4),
      s('verse', 4),
      s('build', 8),
      s('drop', 16),
      s('break', 8),
      s('build', 8),
      s('drop', 16),
      s('outro', 4),
    ],
  },
  loop: {
    name: 'Beat tape',
    sections: [
      s('intro', 2),
      s('verse', 8),
      s('drop', 8),
      s('bridge', 4),
      s('verse', 8),
      s('drop', 8),
      s('break', 4),
      s('drop', 8),
      s('outro', 4),
    ],
  },
  song: {
    name: 'Song',
    sections: [
      s('intro', 4),
      s('verse', 8),
      s('drop', 8),
      s('verse', 8),
      s('drop', 8),
      s('break', 8),
      s('drop', 8),
      s('outro', 4),
    ],
  },
  tide: {
    name: 'Tide',
    sections: [s('intro', 4), s('verse', 12), s('drop', 16), s('break', 8), s('drop', 16), s('outro', 8)],
  },
} as const satisfies Record<string, { name: string; sections: readonly SectionSpec[] }>;

export type FormId = keyof typeof FORMS;
export const FORM_IDS = Object.keys(FORMS) as FormId[];

export function layOut(specs: readonly SectionSpec[]): { sections: Section[]; bars: number } {
  let start = 0;
  const sections = specs.map((spec) => {
    const section = { ...spec, start };
    start += spec.bars;
    return section;
  });
  return { sections, bars: start };
}

export interface SongPosition {
  index: number;
  section: Section;
  /** Bar within the section, starting at 0. */
  bar: number;
}

export function locate(sections: readonly Section[], songBar: number): SongPosition {
  let index = sections.length - 1;
  while (index > 0 && (sections[index] as Section).start > songBar) index--;
  const section = sections[index];
  if (!section) throw new Error('A song needs at least one section');
  return { index, section, bar: songBar - section.start };
}

/**
 * Where to continue after swapping to a song with another shape: the same kind of section when
 * there is one, otherwise the first full groove.
 */
export function matchSection(sections: readonly Section[], kind: SectionKind): Section {
  const match = sections.find((x) => x.kind === kind) ?? sections.find((x) => x.kind === 'verse');
  return match ?? (sections[0] as Section);
}
