/* Mirrors on the dance floor. */
vec3 scene(vec2 p, vec2 uv) {
  float d = length(p);
  float angle = atan(p.y, p.x) + uTime * 0.045;
  float segments = 8.0;
  float slice = TAU / segments;
  angle = abs(mod(angle, slice) - slice * 0.5);
  vec2 q = d * vec2(cos(angle), sin(angle));
  q = q * (1.55 - 0.1 * uKick) + vec2(uTime * 0.035, -uTime * 0.022);

  float glow = 0.0;
  vec3 color = mix(uGround, uSky[0], 0.6);
  float scale = 2.6;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 g = rotate(0.6 * k + uTime * 0.02) * q * scale + k * 3.7;
    // Triangular tiles.
    vec2 s = vec2(g.x + g.y * 0.57735, g.y * 1.1547);
    vec2 cell = floor(s), f = fract(s);
    float upper = step(1.0, f.x + f.y);
    vec3 bary = upper > 0.5 ? vec3(1.0 - f.x, 1.0 - f.y, f.x + f.y - 1.0) : vec3(f.x, f.y, 1.0 - f.x - f.y);
    float edge = min(bary.x, min(bary.y, bary.z));
    float id = hash(cell + upper * 17.3 + k * 5.0);
    float band = spectrum(id * 0.8);
    vec3 tint = id < 0.33 ? uAccent : id < 0.66 ? uSky[1] : uSky[2];
    tint = mix(tint, uLit, step(0.86, id));
    float shade = smoothstep(0.0, 0.34, edge);
    float on = smoothstep(0.35, 0.95, fract(id * 7.0 + uTime * 0.05) * 0.55 + band * 0.85);
    color = mix(color, tint * (0.55 + 0.6 * shade), on * 0.62);
    glow += smoothstep(0.035, 0.0, edge) * (0.1 + 0.55 * band);
    scale *= 1.75;
  }
  color += mix(uLit, uGlow[0], 0.5) * glow * 0.34;
  color += mix(uGlow[1], uGlow[0], exp(-d * 9.0)) * exp(-d * 5.5) * (0.4 + 0.35 * uKick + 0.3 * uLevel);
  color *= 1.08 - 0.5 * d;
  return color;
}
