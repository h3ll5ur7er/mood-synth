/* Warm blobs that breathe. */
float field(vec2 p) {
  float sum = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float speed = 0.06 + 0.055 * hash(k + 2.0);
    float y = sin(uTime * speed * 2.2 + hash(k) * TAU);
    float x = (hash(k + 5.0) - 0.5) * 1.25 + 0.13 * sin(uTime * 0.21 + k * 1.9);
    float band = spectrum(0.03 + 0.085 * k);
    float size = 0.075 + 0.07 * hash(k + 9.0) + 0.05 * band + 0.008 * uKick;
    vec2 d = p - vec2(x, y * 0.56);
    d.y *= 0.86 + 0.14 * cos(uTime * speed * 2.2 + hash(k) * TAU);
    sum += size * size / (dot(d, d) + 0.0016);
  }
  float pool = exp(-(p.y + 0.56) * 7.5) + exp((p.y - 0.62) * 8.0);
  return sum + pool * (0.7 + 0.12 * sin(p.x * 5.0 + uTime * 0.3));
}

vec3 scene(vec2 p, vec2 uv) {
  p.x += 0.012 * sin(p.y * 7.0 + uTime * 0.4);
  float f = field(p);
  float e = 0.006;
  vec2 slope = vec2(field(p + vec2(e, 0.0)) - f, field(p + vec2(0.0, e)) - f) / e;
  float edge = fwidth(f) * 1.2 + 0.01;
  float inside = smoothstep(1.0 - edge, 1.0 + edge, f);

  vec3 back = mix(uSky[0], uSky[1], smoothstep(-0.7, 0.75, -p.y + 0.18 * sin(p.x * 2.0 + uTime * 0.1)));
  back = mix(back * 0.72, uGround, 0.25);
  back += mix(uAccent, uGlow[1], 0.5) * smoothstep(0.2, 1.0, f) * 0.34;

  float body = smoothstep(1.0, 4.2, f);
  vec3 wax = mix(uAccent, uGlow[1], smoothstep(0.55, -0.55, p.y));
  wax = mix(wax, uSky[2], smoothstep(0.1, 0.9, body) * 0.36);
  // The gradient of 1/f is flat in the middle of a blob, where f itself has a spike.
  vec3 normal = normalize(vec3(-slope / (f * f) * 0.16, 1.0));
  float light = dot(normal, normalize(vec3(-0.4, 0.7, 0.75)));
  wax *= 0.66 + 0.42 * light;
  wax += uGlow[0] * pow(max(light, 0.0), 22.0) * 0.55;
  wax += uLit * smoothstep(1.3, 1.0, f) * 0.3;
  return mix(back, wax, inside) * (0.95 + 0.07 * uKick);
}
