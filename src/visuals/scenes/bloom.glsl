/* Petals opening in slow motion. */
vec3 scene(vec2 p, vec2 uv) {
  vec3 color = mix(sky(0.15 + 0.9 * uv.y), uGround, 0.38);
  color = mix(color, uSky[1], 0.25 * fbm(p * 2.0 + uTime * 0.02));

  // Pollen in the light.
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 s = p * (9.0 + 7.0 * k) + vec2(uTime * 0.05 * (k + 1.0), -uTime * 0.11 * (k + 1.0));
    vec2 cell = floor(s), f = fract(s) - 0.5;
    float chance = hash(cell + k * 9.0);
    vec2 o = (hash2(cell) - 0.5) * 0.6;
    color += uGlow[0] * smoothstep(0.13, 0.0, length(f - o)) * step(0.66, chance) * (0.2 + 0.5 * spectrum(chance));
  }

  float d = length(p);
  float angle = atan(p.y, p.x);
  float breath = 0.5 + 0.5 * sin(uTime * 0.16);
  color += mix(uGlow[1], uSky[2], 0.5) * exp(-d * 4.0) * (0.3 + 0.25 * uLevel);

  for (int i = 0; i < 7; i++) {
    float k = float(i);
    float open = 1.0 - k / 7.0;
    float band = spectrum(0.04 + 0.11 * k);
    float petals = 7.0 + mod(k, 2.0) * 2.0;
    float turn = k * 0.42 + uTime * (0.02 + 0.006 * k) * (mod(k, 2.0) * 2.0 - 1.0);
    float wedge = TAU / petals;
    float a = mod(angle + turn, wedge) - wedge * 0.5;
    float id = floor((angle + turn) / wedge);
    float size = (0.1 + 0.42 * pow(open, 0.85)) * (0.86 + 0.12 * breath + 0.16 * band + 0.015 * uKick);
    float profile = pow(max(cos(a * petals * 0.5), 0.0), 0.55);
    float edge = size * (0.45 + 0.55 * profile);
    float inside = smoothstep(0.004, -0.004, d - edge);
    float along = d / max(edge, 0.001);
    vec3 petal = mix(uSky[1], uSky[2], along);
    petal = mix(petal, mix(uAccent, uGlow[1], along), 0.3 + 0.5 * (k / 7.0));
    petal *= 0.72 + 0.38 * along;
    petal *= 1.0 - 0.3 * smoothstep(0.55, 1.0, abs(a) / (wedge * 0.5));
    petal += uGlow[0] * pow(along, 9.0) * 0.28;
    petal += uGlow[0] * smoothstep(0.03, 0.0, abs(a)) * 0.07;
    petal *= 0.95 + 0.1 * hash(id + k * 13.0);
    // Soft shadow onto the layer below.
    color *= 1.0 - 0.32 * smoothstep(0.06, 0.0, d - edge) * (1.0 - inside);
    color = mix(color, petal, inside);
  }
  float core = smoothstep(0.06, 0.045, d * (1.0 - 0.08 * uKick));
  vec3 heart = mix(uGlow[1], uLit, 0.5 + 0.5 * sin(angle * 21.0 + d * 260.0));
  return mix(color, heart * (0.85 + 0.25 * uLevel), core);
}
