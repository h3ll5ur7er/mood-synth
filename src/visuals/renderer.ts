import type { Palette } from '../catalog/palettes';
import type { SceneId } from '../catalog/scenes';
import { clamp } from '../core/math';
import { hexToRgb, mixRgb, type Rgb } from './color';
import { NoteRibbon } from './note-ribbon';
import { buildProgram, type Program } from './program';
import type { Signals } from './signals';
import common from './scenes/common.glsl?raw';
import finish from './scenes/finish.glsl?raw';

const SOURCES = import.meta.glob<string>(
  ['./scenes/*.glsl', '!./scenes/common.glsl', '!./scenes/finish.glsl'],
  { query: '?raw', import: 'default' },
);

const FULLSCREEN = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

/** Colours as numbers, in the order the shaders expect. */
type PaletteRgb = { sky: Rgb[]; glow: Rgb[]; ground: Rgb; accent: Rgb; lit: Rgb };

const toRgb = (palette: Palette): PaletteRgb => ({
  sky: palette.sky.map(hexToRgb),
  glow: palette.glow.map(hexToRgb),
  ground: hexToRgb(palette.ground),
  accent: hexToRgb(palette.accent),
  lit: hexToRgb(palette.lit),
});

const blend = (a: PaletteRgb, b: PaletteRgb, t: number): PaletteRgb => ({
  sky: a.sky.map((c, i) => mixRgb(c, b.sky[i] as Rgb, t)),
  glow: a.glow.map((c, i) => mixRgb(c, b.glow[i] as Rgb, t)),
  ground: mixRgb(a.ground, b.ground, t),
  accent: mixRgb(a.accent, b.accent, t),
  lit: mixRgb(a.lit, b.lit, t),
});

const SCENE_FADE_SECONDS = 1.4;
/** Pixels per frame that even modest GPUs can shade. A 4K wall gets upscaled, which these soft pictures hide. */
const PIXEL_BUDGET = { low: 350_000, auto: 1_500_000, high: 4_500_000 } as const;
export type Quality = keyof typeof PIXEL_BUDGET;

/**
 * Draws one shader scene over the whole canvas and crossfades when scene or palette change. The
 * internal resolution adapts to what the GPU can keep up with.
 */
export class Renderer {
  quality: Quality = 'auto';
  showNotes = true;

  #canvas: HTMLCanvasElement;
  #gl: WebGL2RenderingContext;
  #vertexArray: WebGLVertexArrayObject;
  #texture: WebGLTexture;
  #ribbon: NoteRibbon;
  #programs = new Map<SceneId, Program>();
  #loading = new Set<SceneId>();
  #scene: SceneId | null = null;
  #wanted: SceneId | null = null;
  #previous: SceneId | null = null;
  #fade = 1;
  #colors: PaletteRgb | null = null;
  #target: PaletteRgb | null = null;
  #width = 1;
  #height = 1;
  #scale = 1;
  #slowFrames = 0;
  #fastFrames = 0;

  /** Throws when WebGL2 is missing. Callers then keep their CSS background. */
  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available');
    this.#canvas = canvas;
    this.#gl = gl;
    this.#vertexArray = gl.createVertexArray();
    this.#texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.#texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.#ribbon = new NoteRibbon(gl);
  }

  async setScene(id: SceneId): Promise<void> {
    this.#wanted = id;
    if (this.#loading.has(id)) return;
    if (!this.#programs.has(id)) {
      this.#loading.add(id);
      const source = await SOURCES[`./scenes/${id}.glsl`]?.();
      if (!source) throw new Error(`There is no scene called ${id}`);
      this.#programs.set(id, await buildProgram(this.#gl, FULLSCREEN, `${common}\n${source}\n${finish}`, id));
      this.#loading.delete(id);
    }
    // Scenes compile at different speeds. Only the latest wish counts, not the slowest one.
    if (this.#wanted !== id || this.#scene === id) return;
    this.#previous = this.#scene;
    this.#scene = id;
    this.#canvas.dataset.scene = id;
    this.#fade = this.#previous ? 0 : 1;
  }

  setPalette(palette: Palette): void {
    this.#target = toRgb(palette);
    this.#colors ??= this.#target;
  }

  /** CSS size of the canvas. */
  resize(width: number, height: number): void {
    this.#width = width;
    this.#height = height;
    this.#applySize();
  }

  #applySize(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const wanted = this.#width * this.#height * ratio * ratio;
    const scale =
      ratio * Math.min(1, Math.sqrt(PIXEL_BUDGET[this.quality] / Math.max(wanted, 1))) * this.#scale;
    const width = Math.max(2, Math.round(this.#width * scale));
    const height = Math.max(2, Math.round(this.#height * scale));
    if (this.#canvas.width === width && this.#canvas.height === height) return;
    this.#canvas.width = width;
    this.#canvas.height = height;
  }

  /** Lower the resolution after a run of slow frames, and raise it again when there is room. */
  #adapt(delta: number): void {
    if (this.quality !== 'auto' || delta > 0.25) return;
    if (delta > 1 / 42) {
      this.#slowFrames++;
      this.#fastFrames = 0;
    } else if (delta < 1 / 55) {
      this.#fastFrames++;
      this.#slowFrames = Math.max(0, this.#slowFrames - 1);
    }
    if (this.#slowFrames > 24 && this.#scale > 0.4) this.#rescale(0.82);
    else if (this.#fastFrames > 900 && this.#scale < 1) this.#rescale(1.12);
  }

  #rescale(factor: number): void {
    this.#scale = clamp(this.#scale * factor, 0.35, 1);
    this.#slowFrames = 0;
    this.#fastFrames = 0;
    this.#applySize();
  }

  draw(signals: Signals, delta: number, now: number): void {
    const gl = this.#gl;
    if (!this.#scene || !this.#colors || !this.#target || gl.isContextLost()) return;
    this.#adapt(delta);
    this.#applySize();
    this.#colors = blend(this.#colors, this.#target, 1 - Math.exp(-delta * 3.2));
    this.#fade = Math.min(1, this.#fade + delta / SCENE_FADE_SECONDS);

    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
    gl.bindVertexArray(this.#vertexArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8,
      signals.bands.length,
      1,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      signals.bands,
    );

    gl.disable(gl.BLEND);
    if (this.#previous && this.#fade < 1) {
      this.#drawScene(this.#previous, signals, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    this.#drawScene(this.#scene, signals, this.#fade * this.#fade * (3 - 2 * this.#fade));
    if (this.showNotes && signals.notes.length) {
      this.#ribbon.draw(signals.notes, now, this.#colors, this.#canvas.width, this.#canvas.height);
    }
  }

  #drawScene(id: SceneId, signals: Signals, fade: number): void {
    const gl = this.#gl;
    const program = this.#programs.get(id);
    const colors = this.#colors;
    if (!program || !colors) return;
    gl.useProgram(program.handle);
    const at = program.uniform;
    gl.uniform2f(at('uResolution'), this.#canvas.width, this.#canvas.height);
    gl.uniform1f(at('uTime'), signals.time);
    gl.uniform1f(at('uBeat'), signals.beat);
    gl.uniform1f(at('uKick'), signals.kick);
    gl.uniform1f(at('uSnare'), signals.snare);
    gl.uniform1f(at('uLevel'), signals.level);
    gl.uniform1f(at('uEnergy'), signals.energy);
    gl.uniform1f(at('uBuild'), signals.build);
    gl.uniform3fv(at('uSky'), colors.sky.flat());
    gl.uniform3fv(at('uGlow'), colors.glow.flat());
    gl.uniform3fv(at('uGround'), colors.ground);
    gl.uniform3fv(at('uAccent'), colors.accent);
    gl.uniform3fv(at('uLit'), colors.lit);
    gl.uniform1i(at('uSpectrum'), 0);
    gl.uniform1f(at('uFade'), fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
