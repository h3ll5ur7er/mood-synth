import type { Rgb } from './color';
import { buildProgram, type Program } from './program';
import type { NoteMark } from './signals';

/* The notes you hear drift across the picture like a piano roll made of light. */

const VERTEX = `#version 300 es
layout(location = 0) in vec4 aRect;   // centre x, centre y, half width, half height in pixels
layout(location = 1) in vec4 aColor;
uniform vec2 uSize;
uniform float uGlow;
out vec2 vLocal;
out vec2 vHalf;
out vec4 vColor;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vHalf = aRect.zw;
  vLocal = corner * (aRect.zw + uGlow);
  vColor = aColor;
  vec2 position = (aRect.xy + vLocal) / uSize * 2.0 - 1.0;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform float uGlow;
in vec2 vLocal;
in vec2 vHalf;
in vec4 vColor;
out vec4 outColor;
void main() {
  float radius = min(vHalf.x, vHalf.y);
  vec2 q = abs(vLocal) - vHalf + radius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float body = smoothstep(0.75, -0.75, d);
  float halo = pow(max(1.0 - max(d, 0.0) / uGlow, 0.0), 2.6) * 0.42;
  float alpha = max(body, halo) * vColor.a;
  outColor = vec4(vColor.rgb * alpha, alpha * body);
}`;

const FLOATS = 8;
const MAX_NOTES = 400;
/** Share of the canvas a note travels per second. */
const SPEED = 0.13;
/** Where new notes appear. */
const PLAYHEAD = 0.84;

const LANES: Record<
  NoteMark['channel'],
  { weight: number; alpha: number; color: 'lit' | 'accent' | 'glow' | 'sky' }
> = {
  lead: { weight: 1, alpha: 0.95, color: 'lit' },
  arp: { weight: 0.5, alpha: 0.62, color: 'glow' },
  chords: { weight: 0.5, alpha: 0.4, color: 'sky' },
  bass: { weight: 0.9, alpha: 0.6, color: 'accent' },
};

interface RibbonColors {
  sky: Rgb[];
  glow: Rgb[];
  accent: Rgb;
  lit: Rgb;
}

export class NoteRibbon {
  #gl: WebGL2RenderingContext;
  #program: Program | null = null;
  #buffer: WebGLBuffer;
  #vertexArray: WebGLVertexArrayObject;
  #data = new Float32Array(MAX_NOTES * FLOATS);

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.#buffer = gl.createBuffer();
    this.#vertexArray = gl.createVertexArray();
    gl.bindVertexArray(this.#vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.#data.byteLength, gl.DYNAMIC_DRAW);
    for (const index of [0, 1]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, 4, gl.FLOAT, false, FLOATS * 4, index * 16);
      gl.vertexAttribDivisor(index, 1);
    }
    gl.bindVertexArray(null);
    void buildProgram(gl, VERTEX, FRAGMENT, 'note ribbon').then((program) => (this.#program = program));
  }

  draw(notes: readonly NoteMark[], now: number, colors: RibbonColors, width: number, height: number): void {
    const gl = this.#gl;
    if (!this.#program) return;
    const unit = Math.min(width, height);
    let count = 0;
    for (const note of notes) {
      const age = now - note.time;
      if (age < 0 || count >= MAX_NOTES) continue;
      const lane = LANES[note.channel];
      const length = Math.min(age, note.duration) * SPEED * width;
      const right = (PLAYHEAD - Math.max(age - note.duration, 0) * SPEED) * width;
      if (right < 0) continue;
      const sounding = age < note.duration;
      const thickness = unit * 0.0052 * lane.weight * (sounding ? 1.5 : 1);
      const halfWidth = Math.max(length / 2, thickness);
      const y = (0.2 + ((note.midi - 30) / 66) * 0.66) * height;
      const color =
        lane.color === 'glow' ? colors.glow[0] : lane.color === 'sky' ? colors.sky[2] : colors[lane.color];
      const fade = Math.max(0, 1 - Math.max(age - note.duration, 0) / 5.5);
      this.#data.set(
        [
          right - halfWidth,
          y,
          halfWidth,
          thickness,
          ...(color as Rgb),
          lane.alpha * fade * (sounding ? 1 : 0.72),
        ],
        count * FLOATS,
      );
      count++;
    }
    if (count === 0) return;
    gl.useProgram(this.#program.handle);
    gl.bindVertexArray(this.#vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.#data, 0, count * FLOATS);
    gl.uniform2f(this.#program.uniform('uSize'), width, height);
    gl.uniform1f(this.#program.uniform('uGlow'), unit * 0.022);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
  }
}
