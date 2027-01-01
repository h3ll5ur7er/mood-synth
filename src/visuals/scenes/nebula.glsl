/* Slow clouds between stars, lit from inside. */
vec3 scene(vec2 p, vec2 uv) {
  float t = uTime * 0.03;
  vec2 q = rotate(t * 0.35) * p * 1.35;
  vec2 warp = vec2(fbm(q * 1.4 + t), fbm(q * 1.4 - t + 7.7));
  vec2 warp2 = vec2(fbm(q * 1.9 + warp * 1.7 + 3.1 + t * 0.7), fbm(q * 1.9 + warp * 1.7 + 9.2 - t * 0.5));
  float cloud = fbm(q * 1.7 + warp2 * 1.9);
  float bass = spectrum(0.06), mids = spectrum(0.35);

  vec3 color = uGround * 0.55;
  color = mix(color, uSky[0], smoothstep(0.22, 0.6, cloud));
  color = mix(color, uSky[1], smoothstep(0.42, 0.78, cloud + 0.12 * bass) * 0.9);
  color = mix(color, uSky[2], smoothstep(0.5, 0.86, warp2.x * cloud * 1.9) * (0.55 + 0.45 * mids));
  color += uAccent * pow(smoothstep(0.35, 0.85, warp2.y), 3.0) * (0.3 + 0.4 * bass);

  float core = length(p - 0.13 * vec2(sin(t * 2.1), cos(t * 1.7)));
  color += mix(uGlow[1], uGlow[0], exp(-core * 9.0)) * exp(-core * 5.2) * (0.42 + 0.3 * uKick + 0.3 * uLevel);

  float veil = 1.0 - 0.75 * smoothstep(0.35, 0.75, cloud);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float scale = 13.0 + 11.0 * k;
    vec2 s = rotate(t * (0.25 + 0.14 * k)) * p * scale + k * 17.0;
    color += mix(uGlow[0], uLit, hash(k + floor(s.x))) * stars(s, 0.15 + 0.07 * k) * veil * (1.15 - 0.25 * k);
  }
  return color;
}
