/* Rings drawn by the spectrum around a quiet planet. */
vec3 scene(vec2 p, vec2 uv) {
  vec3 color = mix(uGround * 0.7, uSky[0], 0.35 + 0.35 * fbm(p * 1.7 + uTime * 0.01));
  color += uSky[1] * 0.2 * smoothstep(0.35, 0.8, fbm(p * 2.3 - uTime * 0.014 + 4.0));
  color += uGlow[0] * (stars(p * 22.0, 0.13) + 0.6 * stars(p * 37.0 + 9.0, 0.16));

  float d = length(p);
  float pixel = 1.5 / min(uResolution.x, uResolution.y);
  float angle = atan(p.x, p.y);

  // Spectrum halo, mirrored left and right.
  float count = 120.0;
  float sector = (floor(abs(angle) / PI * count * 0.5) + 0.5) / (count * 0.5);
  float band = spectrum(sector * 0.86 + 0.02);
  float inner = 0.262 + 0.01 * uKick;
  float outer = inner + 0.008 + band * band * 0.17;
  float ray = smoothstep(0.32, 0.22, abs(fract(abs(angle) / PI * count * 0.5) - 0.5));
  float bar = ray * smoothstep(pixel, -pixel, d - outer) * smoothstep(-pixel, pixel, d - inner);
  color = mix(color, mix(uAccent, uLit, smoothstep(inner, inner + 0.13, d)), bar * 0.95);

  // The planet.
  float radius = 0.2 + 0.005 * uKick;
  vec3 halo = mix(uGlow[1], uSky[2], 0.4);
  color += halo * exp(-max(d - radius, 0.0) * 17.0) * (0.3 + 0.35 * uLevel);
  if (d < radius + pixel) {
    vec3 n = vec3(p / radius, 0.0);
    n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    vec3 s = n;
    s.xz = rotate(uTime * 0.05) * s.xz;
    s.xy = rotate(0.35) * s.xy;
    float stripes = fbm(vec2(s.x * 1.1 + 3.0, s.y * 5.5 + 0.7 * fbm(s.xz * 3.0)));
    vec3 body = mix(uSky[1], uSky[2], smoothstep(0.25, 0.7, stripes));
    body = mix(body, uGlow[1], smoothstep(0.6, 0.78, stripes) * 0.7);
    float light = clamp(dot(n, normalize(vec3(-0.55, 0.5, 0.55))), 0.0, 1.0);
    body = body * (0.1 + 1.05 * light) + halo * pow(1.0 - n.z, 2.6) * 0.55;
    color = mix(color, body, smoothstep(pixel, -pixel, d - radius));
  }

  // Tilted orbits with a moon each.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 q = rotate(0.42 + 0.35 * k) * p;
    q.y *= 2.7 + 0.6 * k;
    float orbit = 0.43 + 0.13 * k;
    float ring = abs(length(q) - orbit);
    float behind = step(0.0, q.y) * step(d, radius);
    color = mix(color, uLit, smoothstep(0.006, 0.0, ring) * (0.3 - 0.06 * k) * (1.0 - behind));
    float a = uBeat * TAU / (8.0 * (k + 1.0)) + k * 2.1;
    vec2 m = orbit * vec2(cos(a), sin(a));
    vec2 offset = (q - m) / vec2(1.0, 2.7 + 0.6 * k);
    float moonSize = 0.014 + 0.005 * k;
    float hidden = step(0.0, m.y) * step(d, radius);
    color = mix(color, mix(uGlow[0], uAccent, 0.3 * k), smoothstep(moonSize, moonSize - 0.003, length(offset)) * (1.0 - hidden));
    color += uGlow[0] * exp(-length(offset) * 55.0) * 0.35 * (1.0 - hidden);
  }
  return color;
}
