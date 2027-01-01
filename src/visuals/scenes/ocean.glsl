/* A low moon on open water. */
float swell(vec2 q) {
  float h = 0.0, level = 0.5;
  float t = uTime * 0.55;
  mat2 turn = mat2(0.82, 0.57, -0.57, 0.82);
  for (int i = 0; i < 5; i++) { h += level * sin(q.x + t) * cos(q.y * 0.7 - t * 0.8); q = turn * q * 1.73 + 1.7; t *= 1.18; level *= 0.55; }
  return h;
}

vec3 scene(vec2 p, vec2 uv) {
  float horizon = 0.015;
  float y = p.y - horizon;
  vec2 moon = vec2(0.0, 0.17 + 0.006 * uKick);
  vec3 color;
  if (y > 0.0) {
    color = sky(y * 1.55);
    color += uGlow[0] * stars(p * 24.0, 0.14) * smoothstep(0.2, 0.55, y) * 0.7;
    float d = length(p - vec2(0.0, horizon) - moon);
    float pixel = 1.5 / min(uResolution.x, uResolution.y);
    color += mix(uGlow[1], uGlow[0], 0.4) * exp(-d * 5.0) * (0.45 + 0.25 * uLevel);
    float disc = smoothstep(pixel, -pixel, d - 0.105);
    float craters = 0.94 + 0.1 * fbm(p * 13.0);
    color = mix(color, mix(uGlow[1], uGlow[0], smoothstep(0.05, 0.25, y)) * craters, disc);
    float haze = fbm(vec2(p.x * 1.5 - uTime * 0.01, y * 13.0));
    color = mix(color, mix(uSky[2], uSky[1], 0.35), smoothstep(0.46, 0.75, haze) * exp(-y * 7.0) * 0.75);
  } else {
    float depth = 0.12 / (-y + 0.006);
    vec2 sea = vec2(p.x * depth * 9.0, depth * 13.0 + uTime * 0.25);
    float e = 0.05;
    float lift = 0.6 + 1.1 * spectrum(0.08);
    float h = swell(sea);
    vec2 slope = vec2(swell(sea + vec2(e, 0.0)) - h, swell(sea + vec2(0.0, e)) - h) / e * lift;
    float far = exp(-depth * 0.16);
    float mirrored = clamp(-y * 1.2 + slope.y * 0.28 * far, 0.0, 1.0);
    color = mix(sky(mirrored * 1.5), uGround, 0.42 + 0.3 * far);
    color = mix(color, uGround * 0.6, smoothstep(0.1, 0.9, h * 0.5 + 0.5) * 0.35 * far);
    float path = p.x + slope.x * 0.16;
    float width = 0.05 + 0.24 * -y;
    float glint = smoothstep(0.35, 1.0, slope.y * 0.6 + 0.5 + 0.25 * noise(sea * 3.1 + uTime));
    float column = exp(-path * path / (width * width));
    color += mix(uGlow[1], uGlow[0], 0.5) * column * (0.22 + glint * mix(1.05, 0.3, smoothstep(0.08, 0.5, -y))) * (0.75 + 0.35 * uLevel + 0.15 * uKick);
    float sparkle = step(0.985, hash(floor(vec2(p.x * 220.0, depth * 34.0)) + floor(uTime * 6.0)));
    color += uLit * sparkle * spectrum(0.75) * exp(y * 16.0) * 0.9;
    color = mix(color, mix(uSky[2], uSky[1], 0.4), exp(y * 90.0) * 0.6);
  }
  return color;
}
