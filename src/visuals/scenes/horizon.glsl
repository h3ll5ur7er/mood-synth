/* A road into the sun. The skyline is the spectrum. */
float ridge(float x, float scale, float seed) {
  return fbm(vec2(x * scale + seed, seed)) ;
}

vec3 scene(vec2 p, vec2 uv) {
  float wide = uResolution.x / min(uResolution.x, uResolution.y);
  float horizon = -0.12;
  float y = p.y - horizon;
  vec3 color = sky(y * 1.35);

  if (y > 0.0) {
    color += uGlow[0] * stars(p * 26.0, 0.16) * smoothstep(0.25, 0.6, y) * 0.8;
    float cloud = fbm(vec2(p.x * 1.6 + uTime * 0.012, y * 9.0));
    color = mix(color, mix(uGlow[1], uSky[2], 0.5), smoothstep(0.5, 0.78, cloud) * smoothstep(0.55, 0.1, y) * 0.5);

    // The sun, cut into slices that sink with the beat.
    vec2 sun = p - vec2(0.1 * min(wide - 1.0, 1.0), horizon + 0.2);
    float radius = 0.235 * (1.0 + 0.035 * uKick);
    float d = length(sun);
    color += mix(uGlow[1], uGlow[0], 0.3) * exp(-max(d - radius, 0.0) * 7.0) * (0.36 + 0.14 * uLevel);
    float pixel = 1.5 / min(uResolution.x, uResolution.y);
    float disc = smoothstep(pixel, -pixel, d - radius);
    float below = max(0.075 - sun.y, 0.0) * 24.0;
    float cut = clamp(below * 0.1, 0.0, 0.62);
    disc *= 1.0 - step(0.001, below) * smoothstep(cut, cut - 0.07, fract(below - uBeat * 0.125));
    color = mix(color, mix(uGlow[1], uGlow[0], smoothstep(-radius, radius, sun.y)), disc);

    float far = 0.055 + 0.13 * ridge(p.x, 1.7, 3.1);
    color = mix(color, mix(uSky[1], uGround, 0.45), smoothstep(pixel, -pixel, y - far));

    // City blocks that jump with their band.
    float count = 46.0;
    float column = floor(p.x * count);
    float middle = abs((column + 0.5) / count) / (wide * 0.5);
    float band = spectrum(pow(middle, 1.25) * 0.8 + 0.02);
    float tower = 0.016 + 0.035 * hash(column * 3.7) + band * band * 0.24;
    float inside = step(y, tower) * step(0.1, fract(p.x * count)) ;
    vec3 wall = mix(uGround, uSky[0], 0.3);
    vec2 pane = vec2(fract(p.x * count) * 4.0, y * 120.0);
    float lamp = step(0.62, hash(floor(pane) + column * 7.0)) * step(0.25, fract(pane.x)) * step(0.35, fract(pane.y));
    color = mix(color, wall + uLit * lamp * (0.35 + 0.65 * band), inside);
    color = mix(color, uLit, inside * smoothstep(0.007, 0.0, abs(y - tower + 0.003)));

    float near = 0.012 + 0.055 * ridge(p.x, 3.3, 9.7) * smoothstep(0.12, 0.8, abs(p.x));
    color = mix(color, uGround, smoothstep(pixel, -pixel, y - near));
  } else {
    float depth = 0.11 / max(-y, 0.002);
    vec2 road = vec2(p.x * depth * 7.0, depth * 5.0 + uBeat * 1.0);
    vec2 width = vec2(0.03 + depth * 0.025, 0.035 + depth * 0.05);
    vec2 line = smoothstep(width, width * 0.25, abs(fract(road) - 0.5) * -1.0 + 0.5);
    float grid = max(line.x, line.y) * exp(-depth * 0.28);
    color = mix(uGround, uGround * 0.5, smoothstep(0.0, -0.4, y));
    color = mix(color, uAccent, grid * (0.62 + 0.38 * uKick));
    float shine = exp(-abs(p.x - 0.1 * min(wide - 1.0, 1.0)) * (3.0 + 7.0 * -y)) * exp(y * 5.0);
    color += mix(uGlow[1], uGlow[0], 0.35) * shine * (0.42 + 0.2 * uLevel);
  }
  return color;
}
