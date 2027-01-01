/* Beams through the fog, above a crowd that bobs in time. */
float beam(vec2 p, vec2 origin, float angle, float width) {
  vec2 direction = vec2(sin(angle), -cos(angle));
  vec2 d = p - origin;
  float along = dot(d, direction);
  float across = abs(d.x * direction.y - d.y * direction.x);
  if (along < 0.0) return 0.0;
  return exp(-across * across / (width * width * (0.35 + along * 1.5)) - along * 0.55);
}

vec3 scene(vec2 p, vec2 uv) {
  float wide = uResolution.x / min(uResolution.x, uResolution.y);
  float fog = fbm(p * 2.3 + vec2(uTime * 0.07, -uTime * 0.03)) * 0.7 + fbm(p * 5.1 - uTime * 0.05) * 0.3;
  vec3 color = mix(uGround * 0.5, uSky[0], 0.25 + 0.5 * fog);
  color += uSky[1] * smoothstep(0.35, 0.8, fog) * (0.16 + 0.16 * uLevel) * smoothstep(0.55, -0.4, p.y);

  float phrase = floor(uBeat / 8.0);
  float sway = uBeat * PI / 8.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    float side = mod(k, 2.0) * 2.0 - 1.0;
    float rank = floor(k * 0.5);
    vec2 origin = vec2(side * (0.1 + 0.15 * rank) * wide, 0.56);
    float pattern = mod(phrase, 3.0);
    float swing = pattern < 1.0 ? sin(sway + rank * 0.55) : pattern < 2.0 ? sin(sway * 2.0) * 0.6 : cos(sway + rank * 1.2);
    float angle = -side * (0.18 + 0.2 * rank) + swing * 0.55 * (pattern < 1.0 ? side : 1.0);
    float band = spectrum(0.05 + 0.1 * k);
    float strength = (0.12 + 1.15 * band * band + 0.14 * uKick) * (0.45 + 0.75 * fog);
    vec3 tint = mix(uAccent, uLit, step(0.5, hash(k + phrase)));
    tint = mix(tint, uSky[2], step(0.75, hash(k * 3.0 + phrase)));
    color += tint * beam(p, origin, angle, 0.011 + 0.012 * band) * strength * 1.5;
    color += tint * exp(-length(p - origin) * 26.0) * strength;
  }
  color += mix(uGlow[1], uGlow[0], 0.25) * exp(-length((p - vec2(0.0, -0.28)) * vec2(0.55 / wide * 1.4, 1.6)) * 5.0) * (0.3 + 0.45 * uLevel + 0.12 * uKick);

  for (int row = 0; row < 2; row++) {
    float r = float(row);
    float size = 0.062 + 0.028 * r;
    float x = p.x + r * 0.031;
    float person = floor(x / size);
    float pick = hash(person + r * 57.0);
    vec2 f = vec2((fract(x / size) - 0.5) * size, p.y);
    float hop = 0.013 * abs(sin(PI * (uBeat + 0.08 * pick))) * smoothstep(0.15, 0.6, uEnergy);
    float top = -0.35 - 0.065 * r + 0.035 * pick + hop;
    float head = length(f - vec2(0.006 * (pick - 0.5), top)) - size * 0.24;
    vec2 torso = abs(f - vec2(0.0, top - 0.5)) - vec2(size * 0.26, 0.5 - size * 0.42);
    float body = length(max(torso, 0.0)) - size * 0.16;
    float arm = pick > 0.62 ? max(abs(f.x - size * 0.3 + (f.y - top) * 0.1) - size * 0.075, abs(f.y - top - 0.018) - 0.045 * (0.6 + uEnergy * 0.7)) : 1.0;
    float shape = min(min(head, body - 0.006), arm);
    float pixel = 1.5 / min(uResolution.x, uResolution.y);
    color = mix(color, uGround * (0.42 - 0.3 * r), smoothstep(pixel, -pixel, shape));
  }
  return color;
}
