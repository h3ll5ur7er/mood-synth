/** Names of the pictures. The shaders themselves live in `src/visuals/scenes`. */
export const SCENES = {
  horizon: { name: 'Horizon', hint: 'A road into the sun' },
  aurora: { name: 'Aurora', hint: 'Curtains of light over peaks' },
  nebula: { name: 'Nebula', hint: 'Slow clouds between stars' },
  tunnel: { name: 'Tunnel', hint: 'Full speed, no exit' },
  pixel: { name: 'Pixel world', hint: 'Sixteen colours are plenty' },
  rain: { name: 'Rainy window', hint: 'City lights through wet glass' },
  liquid: { name: 'Lava', hint: 'Warm blobs that breathe' },
  ocean: { name: 'Ocean', hint: 'A low moon on open water' },
  lasers: { name: 'Lasers', hint: 'Beams through the fog' },
  orbit: { name: 'Orbit', hint: 'Rings drawn by the spectrum' },
  kaleido: { name: 'Kaleidoscope', hint: 'Mirrors on the dance floor' },
  contour: { name: 'Contours', hint: 'A map that never settles' },
  bloom: { name: 'Bloom', hint: 'Petals opening in slow motion' },
} as const satisfies Record<string, { name: string; hint: string }>;

export type SceneId = keyof typeof SCENES;
export const SCENE_IDS = Object.keys(SCENES) as SceneId[];
