#version 300 es
precision highp float;

/* Shared by all scenes. Every scene implements `vec3 scene(vec2 p, vec2 uv)`:
   p is centred, y up, with the shorter side spanning -0.5..0.5. uv runs 0..1. */

uniform vec2 uResolution;
uniform float uTime;      // Seconds that flow faster with Energy
uniform float uBeat;      // Beats since the start, continuous
uniform float uKick;      // 1 on every kick, then falls
uniform float uSnare;
uniform float uLevel;     // Loudness, smoothed
uniform float uEnergy;
uniform float uBuild;     // Progress through a build, else 0
uniform vec3 uSky[3];
uniform vec3 uGlow[2];
uniform vec3 uGround;
uniform vec3 uAccent;
uniform vec3 uLit;
uniform sampler2D uSpectrum;
uniform float uFade;

out vec4 outColor;

const float PI = 3.14159265;
const float TAU = 6.28318531;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 41.7)); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, level = 0.5;
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { sum += level * noise(p); p = turn * p * 2.03 + 11.3; level *= 0.5; }
  return sum;
}
mat2 rotate(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

/* Loudness of a frequency band, x from 0 (bass) to 1 (air). */
float spectrum(float x) { return texture(uSpectrum, vec2(clamp(x, 0.01, 0.99), 0.5)).r; }

vec3 sky(float t) {
  t = clamp(t, 0.0, 1.0);
  return t < 0.5 ? mix(uSky[2], uSky[1], smoothstep(0.0, 0.5, t)) : mix(uSky[1], uSky[0], smoothstep(0.5, 1.0, t));
}

float stars(vec2 p, float density) {
  vec2 cell = floor(p), f = fract(p) - 0.5;
  float chance = hash(cell);
  if (chance > density) return 0.0;
  vec2 offset = (hash2(cell + 7.0) - 0.5) * 0.7;
  float size = 0.02 + 0.05 * hash(cell + 3.0);
  float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + 2.0 * chance) + chance * 90.0);
  return smoothstep(size, 0.0, length(f - offset)) * twinkle;
}
