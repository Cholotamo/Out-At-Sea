/**
 * @module render/glsl
 * Shader snippets used in more than one place.
 */

/** Depth 0..1 in the four bytes of a plain colour texture. */
export var PACK_DEPTH_GLSL = [
  "vec4 packDepth(float depth) {",
  "  vec4 r = vec4(1.0, 255.0, 65025.0, 16581375.0) * depth;",
  "  r = fract(r);",
  "  r -= r.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);",
  "  return r;",
  "}"
].join("\n");

/** The one dot pattern (4x4 Bayer) behind everything dithered: the final colour
    steps, the lantern's bands, the light shafts' bands and all shadow edges. */
export var BAYER_GLSL = [
  "float bayer2(vec2 a) {",
  "  a = floor(a);",
  "  return fract(a.x * 0.5 + a.y * a.y * 0.75);",
  "}",
  "float bayer4(vec2 a) {",      // 0 .. 15/16
  "  return bayer2(a * 0.5) * 0.25 + bayer2(a);",
  "}",
  // 0..1 cut into flat steps, dotted over `width` of a step where two meet.
  "float ditherSteps(float v, float steps, float width) {",
  "  float k = min(v, 1.0) * steps, e = floor(k);",
  "  return (e + (k - e > 0.5 + (bayer4(gl_FragCoord.xy) - 0.47) * width ? 1.0 : 0.0)) / steps;",
  "}"
].join("\n");
