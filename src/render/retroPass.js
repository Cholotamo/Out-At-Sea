/**
 * @module render/retroPass
 * Fullscreen post-process pass that upscales the 240p render target with
 * nearest-neighbour sampling, 15-bit posterised colour, and ordered dithering.
 */

import { THREE } from "../lib/three.js";
import { RT_H } from "../config/boat.js";
import { sceneState } from "../state/scene.js";

export function initRetroPass() {
  sceneState.finalUniforms = {
    uTex: { value: sceneState.rt.texture },
    uRtSize: { value: new THREE.Vector2(320, RT_H) },
    uAspect: { value: 1 }
  };
  sceneState.finalScene = new THREE.Scene();
  sceneState.finalCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  sceneState.finalQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: sceneState.finalUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: [
        "varying vec2 vUv;",
        "void main() {",
        "  vUv = uv;",
        "  gl_Position = vec4(position.xy, 0.0, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uTex;",
        "uniform vec2 uRtSize;",
        "uniform float uAspect;",
        "varying vec2 vUv;",
        "float bayer2(vec2 a) {",
        "  a = floor(a);",
        "  return fract(a.x * 0.5 + a.y * a.y * 0.75);",
        "}",
        "float bayer4(vec2 a) {",
        "  return bayer2(a * 0.5) * 0.25 + bayer2(a);",
        "}",
        "void main() {",
        "  vec3 col = texture2D(uTex, vUv).rgb;",
        "  vec2 p = vUv - 0.5;",
        "  p.x *= uAspect;",
        "  col *= 1.0 - 0.32 * smoothstep(0.45, 0.95, length(p));",
        "  float luma = dot(col, vec3(0.299, 0.587, 0.114));",
        "  col = mix(vec3(luma), col, 1.07);",
        "  float d = bayer4(floor(vUv * uRtSize)) - 0.5;",
        "  col += d / 31.0;",
        "  col = floor(clamp(col, 0.0, 1.0) * 31.0 + 0.5) / 31.0;",
        "  gl_FragColor = vec4(col, 1.0);",
        "}"
      ].join("\n")
    })
  );
  sceneState.finalQuad.frustumCulled = false;
  sceneState.finalScene.add(sceneState.finalQuad);

}
