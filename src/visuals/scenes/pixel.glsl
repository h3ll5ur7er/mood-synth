/* Sixteen colours are plenty. Everything snaps to a coarse grid. */
float dither(vec2 cell) {
  ivec2 i = ivec2(mod(cell, 4.0));
  int table[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(table[i.x + i.y * 4]) + 0.5) / 16.0;
}

vec3 scene(vec2 p, vec2 uv) {
  float rows = 128.0;
  vec2 cell = floor(p * rows);
  vec2 q = cell / rows;
  float wide = uResolution.x / min(uResolution.x, uResolution.y);
  float horizon = -0.2;

  float t = clamp((q.y - horizon) * 1.45, 0.0, 1.0);
  float bands = 7.0;
  float level = (floor(t * bands) + step(dither(cell), fract(t * bands))) / bands;
  vec3 color = sky(level);

  vec2 sun = q - vec2(0.2 * min(wide, 1.4), 0.2 + floor(uKick * 2.0) / rows);
  float d = length(sun);
  if (d < 0.1) color = mix(uGlow[1], uGlow[0], step(dither(cell), smoothstep(-0.09, 0.07, sun.y)));
  else if (d < 0.1 + 1.6 / rows) color = uGlow[0];

  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 c = vec2(q.x + floor(uTime * (1.3 + k)) / rows + k * 3.1, q.y - 0.2 - 0.12 * k);
    vec2 puff = vec2(floor(c.x / 0.42), 0.0);
    vec2 f = vec2(fract(c.x / 0.42) * 0.42 - 0.21, c.y - 0.06 * hash(puff.x + k * 9.0));
    float shape = min(length(f * vec2(0.55, 1.5)) - 0.036, length((f - vec2(0.03, 0.02)) * vec2(0.8, 1.2)) - 0.032);
    if (shape < 0.0) color = mix(vec3(1.0), uSky[1], step(f.y, -0.006) * 0.4);
  }

  // Far hills, then blocks of spectrum, then the ground that scrolls past.
  float far = horizon + 0.1 + floor((0.06 * sin(q.x * 5.0 + 1.0) + 0.04 * sin(q.x * 11.0 + uTime * 0.02)) * rows) / rows;
  if (q.y < far) color = mix(uGround, uSky[1], 0.45 + 0.12 * step(dither(cell), (far - q.y) * 8.0));
  float column = floor(cell.x / 5.0);
  float middle = abs(column * 5.0 / rows) / (wide * 0.5);
  float height = floor(spectrum(pow(middle, 1.2) * 0.8 + 0.03) * 15.0);
  float rise = (cell.y - floor(horizon * rows)) / 3.0;
  if (rise >= 0.0 && rise < height && mod(cell.x, 5.0) > 0.5 && mod(cell.y - floor(horizon * rows), 3.0) > 0.5)
    color = mix(uAccent, uLit, rise / 12.0);

  if (q.y < horizon) {
    float scroll = floor(uBeat * 8.0);
    vec2 tile = vec2(cell.x + scroll, floor(horizon * rows) - cell.y - 1.0);
    float deep = tile.y;
    color = deep < 3.0 ? mix(uSky[1], uLit, 0.35) : uGround;
    if (deep >= 3.0) {
      vec2 brick = vec2(mod(tile.x + 8.0 * mod(floor((deep - 3.0) / 8.0), 2.0), 16.0), mod(deep - 3.0, 8.0));
      color = mix(uGround, uSky[1], 0.2);
      if (brick.x < 1.0 || brick.y < 1.0) color = uGround * 0.72;
      else if (brick.y < 2.0) color = mix(uGround, uSky[1], 0.36);
    } else if (deep == 2.0 && hash(vec2(tile.x, 3.0)) > 0.5) color = uGround;
  }

  // Coins hop on the beat.
  float scroll = uBeat * 8.0;
  float lane = floor((cell.x + scroll) / 24.0);
  vec2 coin = vec2(mod(cell.x + floor(scroll), 24.0) - 12.0, cell.y - floor(horizon * rows) - 15.0 - floor(5.0 * abs(sin(PI * (uBeat + lane * 0.5)))));
  float spin = abs(cos(uBeat * PI * 0.5 + lane));
  if (hash(lane) > 0.35 && length(coin / vec2(max(spin, 0.25), 1.0)) < 3.6)
    color = length((coin - vec2(-0.8, 0.8)) / vec2(max(spin, 0.25), 1.0)) < 1.6 ? vec3(1.0, 0.98, 0.85) : uLit;
  return color;
}
