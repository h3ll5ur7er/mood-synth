/* Curtains of light over snowy peaks, mirrored in a lake. */
float peaks(float x, float seed, float scale) {
  float h = 0.0, level = 0.5;
  for (int i = 0; i < 5; i++) { h += level * (1.0 - abs(noise(vec2(x * scale + seed, seed)) * 2.0 - 1.0)); scale *= 2.1; level *= 0.48; }
  return h;
}

vec3 heaven(vec2 p) {
  vec3 color = mix(uSky[0], uSky[1], exp(-p.y * 3.6)) * 0.62;
  color += uGlow[0] * stars(p * 30.0, 0.22) * smoothstep(0.02, 0.3, p.y);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float drift = uTime * (0.03 + 0.012 * k);
    float bend = (fbm(vec2(p.x * 0.9 + k * 5.2, drift)) - 0.5) * 0.5 + 0.035 * sin(p.x * 9.0 + k * 2.0 + uTime * 0.12);
    float base = 0.14 + 0.1 * k + bend;
    float above = p.y - base;
    float fold = noise(vec2(p.x * 7.0 + bend * 9.0 + k * 13.0, drift * 3.0));
    float band = spectrum(0.06 + 0.17 * k + 0.1 * fold);
    float curtain = smoothstep(-0.07 - 0.05 * fold, 0.07, above) * exp(-max(above, 0.0) * (5.6 - 2.6 * fold - 1.4 * band));
    float ray = 0.5 + 0.5 * noise(vec2(p.x * 42.0 + bend * 30.0 + k * 31.0, drift * 5.0));
    vec3 tint = mix(uSky[2], uAccent, smoothstep(0.0, 0.4, above) * 0.8);
    tint = mix(tint, uLit, 0.3 + 0.2 * sin(k * 2.0 + uTime * 0.1));
    color += tint * curtain * ray * (0.34 + 0.6 * band + 0.1 * uKick) * (0.25 + 0.75 * fold);
  }
  return color;
}

vec3 land(vec2 p, out float covered) {
  float pixel = 1.5 / min(uResolution.x, uResolution.y);
  float far = 0.02 + 0.2 * peaks(p.x, 4.3, 1.1);
  float near = -0.01 + 0.12 * peaks(p.x, 17.9, 1.9);
  float a = smoothstep(pixel, -pixel, p.y - far), b = smoothstep(pixel, -pixel, p.y - near);
  float snow = smoothstep(0.1, 0.19, p.y + 0.03 * noise(p * 40.0)) * 0.5;
  vec3 color = mix(mix(uSky[0], uGround, 0.4), uGlow[1], snow * 0.55);
  color = mix(color, uGround * 0.9, b);
  covered = max(a, b);
  return color;
}

vec3 scene(vec2 p, vec2 uv) {
  p.y += 0.2;
  float mirror = step(p.y, 0.0);
  vec2 q = p;
  if (mirror > 0.5) {
    float depth = -p.y;
    q.y = depth * 1.15;
    q.x += (noise(vec2(p.x * 9.0, depth * 90.0 - uTime * 0.7)) - 0.5) * (0.014 + 0.1 * depth);
    q.y += (noise(vec2(p.x * 5.0, depth * 60.0 + uTime * 0.5)) - 0.5) * 0.06 * depth;
  }
  float covered;
  vec3 ground = land(q, covered);
  vec3 color = mix(heaven(q), ground, covered);
  if (mirror > 0.5) color = mix(color * 0.58, uGround, smoothstep(0.0, 0.5, -p.y) * 0.5);
  color += uSky[2] * 0.1 * exp(-abs(p.y) * 60.0);
  return color;
}
