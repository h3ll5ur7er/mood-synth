
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / min(uResolution.x, uResolution.y);
  vec3 color = max(scene(p, uv), 0.0);
  vec2 edge = uv - 0.5;
  color *= 1.0 - 0.5 * dot(edge, edge);
  // A little grain hides the steps in wide gradients.
  color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022;
  outColor = vec4(color, uFade);
}
