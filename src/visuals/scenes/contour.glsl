/* A map that never settles. Loud bands raise the land. */
float height(vec2 p) {
  float t = uTime * 0.022;
  vec2 warp = vec2(noise(p * 1.3 + t * 2.0), noise(p * 1.3 - t * 2.0 + 8.3));
  float h = noise(p * 1.55 + warp * 1.15 + vec2(t, 0.0)) * 0.62 + noise(p * 3.1 - warp * 0.8 - t) * 0.28 + noise(p * 6.3 + t * 2.0) * 0.1;
  return h;
}

vec3 scene(vec2 p, vec2 uv) {
  vec2 q = p * 1.5 + 4.0;
  float h = height(q);
  float lift = spectrum(clamp(h * 1.05 - 0.05, 0.0, 1.0));
  h += 0.045 * lift;

  vec3 color = mix(uGround, uSky[0], smoothstep(0.2, 0.52, h));
  color = mix(color, uSky[1], smoothstep(0.45, 0.72, h) * 0.85);
  color = mix(color, uSky[2], smoothstep(0.64, 0.86, h) * 0.9);

  float e = 0.012;
  vec2 slope = vec2(height(q + vec2(e, 0.0)) - height(q - vec2(e, 0.0)), height(q + vec2(0.0, e)) - height(q - vec2(0.0, e))) / (2.0 * e);
  color *= 0.9 + 0.32 * clamp(dot(normalize(vec3(-slope * 1.4, 1.0)), normalize(vec3(-0.6, 0.65, 0.5))) - 0.35, -0.5, 0.8);

  float levels = 19.0;
  float v = h * levels;
  float width = fwidth(v);
  float line = smoothstep(width * 1.5, width * 0.4, abs(fract(v - 0.5) - 0.5));
  float index = floor(v + 0.5);
  float major = step(mod(index, 5.0), 0.5);
  color = mix(color, mix(uSky[2], uLit, 0.5), line * (0.2 + 0.4 * major));

  // A pulse climbs from the valleys to the summits once per bar.
  float front = fract(uBeat * 0.25) * 1.25 - 0.1;
  float wave = smoothstep(0.09, 0.0, abs(h - front));
  color += mix(uAccent, uGlow[0], 0.35) * line * wave * (0.5 + 0.7 * uLevel + 0.4 * uKick);
  color += uAccent * wave * 0.05;
  color += uGlow[0] * line * lift * 0.35;
  return color;
}
