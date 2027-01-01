/* City lights through wet glass. */
vec3 lights(vec2 p, float blur) {
  vec3 color = mix(uSky[0] * 0.7, mix(uSky[1], uSky[0], 0.3) * 0.95, smoothstep(0.5, -0.35, p.y));
  color = mix(color, uGround, smoothstep(-0.16, -0.5, p.y) * 0.75);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float scale = 3.2 + 2.1 * k;
    vec2 q = p * scale + vec2(k * 7.3 + uTime * 0.012 * (k + 1.0), k * 3.1);
    for (int n = 0; n < 4; n++) {
      vec2 cell = floor(q - 0.5) + vec2(n & 1, n >> 1);
      vec2 spot = cell + 0.5 + (hash2(cell + k * 19.0) - 0.5) * 0.9;
      float height = spot.y / scale;
      float chance = hash(cell * 1.7 + k);
      if (chance > 0.72 - 0.55 * abs(height + 0.06)) continue;
      float band = spectrum(hash(cell + 2.0) * 0.8);
      float size = (0.16 + 0.2 * hash(cell + 4.0)) * (1.0 + 0.2 * band);
      float d = length(q - spot);
      float disc = smoothstep(size, size - 0.03 - blur, d);
      float rim = smoothstep(0.06, 0.0, abs(d - size + 0.05)) * 0.35;
      vec3 tint = mix(uAccent, uLit, step(0.45, hash(cell + 8.0)));
      tint = mix(tint, uGlow[hash(cell + 6.0) > 0.5 ? 0 : 1], step(0.7, hash(cell + 11.0)));
      color += tint * (disc * 0.5 + rim * disc) * (0.5 + 1.3 * band + 0.12 * uKick) * (1.0 - 0.18 * k);
    }
  }
  float street = exp(-pow((p.y + 0.06) * 3.4, 2.0));
  return color + mix(uAccent, uSky[2], 0.55) * street * (0.1 + 0.12 * uLevel);
}

/* Offset of the view behind a layer of running drops, and how clear the glass is there. */
vec3 drops(vec2 p, float scale, float seed) {
  vec2 grid = vec2(scale * 1.9, scale);
  vec2 q = p * grid;
  float column = floor(q.x);
  q.y += uTime * (0.16 + 0.1 * hash(column + seed)) + hash(column * 3.1 + seed) * 9.0;
  vec2 cell = vec2(column, floor(q.y));
  vec2 f = fract(q) - 0.5;
  float chance = hash(cell + seed);
  if (chance < 0.35) return vec3(0.0);
  float t = fract(uTime * (0.1 + 0.1 * chance) + chance * 7.0);
  float slide = smoothstep(0.0, 0.82, t) * smoothstep(1.0, 0.82, t);
  float x = (hash(cell + seed + 3.0) - 0.5) * 0.62 + 0.07 * sin(q.y * 9.0 + chance * 20.0);
  float y = 0.4 - 0.84 * slide;
  vec2 d = (f - vec2(x, y)) * vec2(1.0, 1.9);
  float drop = smoothstep(0.13, 0.05, length(d));
  float trail = smoothstep(0.045, 0.01, abs(f.x - x)) * smoothstep(y - 0.02, y + 0.06, f.y) * smoothstep(0.5, y, f.y);
  return vec3(d * drop * 2.4, max(drop, trail * 0.7));
}

vec3 scene(vec2 p, vec2 uv) {
  vec3 a = drops(p, 5.0, 1.0);
  vec3 b = drops(p * 1.55 + 3.7, 5.0, 8.0);
  vec2 cell = floor(p * 46.0);
  vec2 bead = (fract(p * 46.0) - 0.5) - (hash2(cell) - 0.5) * 0.7;
  float small = smoothstep(0.26, 0.05, length(bead)) * step(0.72, hash(cell + 2.0));
  float clear = max(max(a.z, b.z), small);
  vec2 bend = -(a.xy + b.xy) * 0.85 - bead * small * 0.32;
  vec3 color = lights(p + bend, mix(0.16, 0.015, clear));
  color = mix(color * 0.9 + uSky[1] * 0.035, color * 1.18, clear);
  float shine = max(a.z * smoothstep(0.0, 0.1, a.y), b.z * smoothstep(0.0, 0.1, b.y));
  return color + uGlow[0] * shine * 0.25;
}
