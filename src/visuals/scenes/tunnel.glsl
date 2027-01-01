/* Full speed, no exit. Panels light up with the band at their angle. */
vec3 scene(vec2 p, vec2 uv) {
  float t = uBeat * 0.5;
  p += 0.07 * vec2(sin(uTime * 0.31), cos(uTime * 0.23));
  p = rotate(uTime * 0.05 + 0.14 * sin(uBeat * 0.196)) * p;
  // Between a circle and a square, so the walls read as a built thing.
  float round_ = length(p), square = max(abs(p.x), abs(p.y));
  float r = mix(round_, square, 0.55 + 0.25 * sin(uTime * 0.11));
  float depth = 0.34 / max(r, 0.004);
  float angle = atan(p.y, p.x) / TAU + 0.5;

  float sides = 24.0;
  vec2 cell = vec2(floor(angle * sides), floor(depth * 2.0 + t * 2.0));
  vec2 f = vec2(fract(angle * sides), fract(depth * 2.0 + t * 2.0));
  float mirrored = abs(angle * 2.0 - 1.0);
  float band = spectrum(mirrored * 0.75 + 0.03);
  float chance = hash(cell);
  float edge = min(min(f.x, 1.0 - f.x) * 1.0, min(f.y, 1.0 - f.y) * 0.7);
  float soft = 0.02 + 0.03 * depth * 0.2;
  float panel = smoothstep(0.05, 0.05 + soft + 0.05, edge);
  float lit = smoothstep(0.78 - 0.5 * band, 1.0, chance + 0.25 * uKick * step(0.7, chance));
  float fog = exp(-depth * 0.17);

  vec3 wall = mix(uGround, uSky[0], 0.45 + 0.3 * chance);
  vec3 lamp = mix(uSky[2], uAccent, hash(cell + 5.0));
  lamp = mix(lamp, uLit, step(0.82, hash(cell + 9.0)));
  vec3 color = mix(uGround * 0.3, wall * 0.75, panel);
  color += lamp * lit * panel * (0.5 + 0.8 * band);
  color *= fog;

  float ring = fract(depth * 0.25 + t * 0.5);
  color += uLit * smoothstep(0.045, 0.0, abs(ring - 0.5)) * fog * (0.16 + 0.5 * uKick) * smoothstep(0.02, 0.2, r);
  color = mix(color, mix(uSky[1], uGlow[1], 0.5), 1.0 - fog);
  color += uGlow[0] * exp(-r * (15.0 - 4.0 * uLevel)) * (0.75 + 0.35 * uKick);
  return color;
}
