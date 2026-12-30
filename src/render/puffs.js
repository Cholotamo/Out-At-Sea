/**
 * @module render/puffs
 * Smoke and steam: dotted round puffs that rise, grow and fade, one after the other, all of them one mesh moved by its
 * shader. The funnel's smoke (`render/stoveFire.js`) and the kettle's steam (`render/water.js`). Never in a shadow, never tapped.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { BAYER_GLSL } from "./glsl.js";

/**
 * `K`: { puffs (how many), life (s), rise and drift (m, in that time), from and to (m, their size), sway (m), jet (m they are
 * first blown along `uOut`), color ([young, old]), strength }. Move it by its uniforms: `uTime`, `uAmount` 0..1, `uOut`.
 */
export function buildPuffs(K) {
  var corner = [], puff = [];
  function n(v) { return v.toFixed(3); }
  function rgb(c) { return "vec3(" + c.map(n).join(", ") + ")"; }
  for (var i = 0; i < K.puffs; i++) {
    [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (c) { corner.push(c[0], c[1], 0); puff.push(i / K.puffs); });
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  geo.setAttribute("puff", new THREE.Float32BufferAttribute(puff, 1));
  var m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uOut: { value: new THREE.Vector3() } },
    vertexShader: [
      "attribute float puff;",
      "uniform float uTime;",
      "uniform vec3 uOut;",
      "varying vec2 vAt;",
      "varying float vAge;",
      "void main() {",
      "  vAge = fract(uTime / " + n(K.life) + " + puff);",
      "  vAt = position.xy;",
      "  float side = sin(puff * 40.0 + vAge * 3.0) * " + n(K.sway) + " * vAge;",
      "  vec3 at = vec3(side, vAge * " + n(K.rise) + ", vAge * vAge * " + n(K.drift) + ")",
      "    + uOut * (1.0 - (1.0 - vAge) * (1.0 - vAge)) * " + n(K.jet) + ";",
      "  float size = mix(" + n(K.from) + ", " + n(K.to) + ", vAge);",
      "  gl_Position = projectionMatrix * (modelViewMatrix * vec4(at, 1.0) + vec4(position.xy * size, 0.0, 0.0));",
      "}"
    ].join("\n"),
    fragmentShader: [
      "uniform float uAmount;",
      "varying vec2 vAt;",
      "varying float vAge;",
      BAYER_GLSL,
      "void main() {",
      "  float v = " + n(K.strength) + " * (1.0 - length(vAt)) * (1.0 - vAge) * min(1.0, vAge * 8.0) * uAmount;",
      "  if (v * 0.9 <= bayer4(gl_FragCoord.xy) + 0.03) discard;",
      "  gl_FragColor = vec4(mix(" + rgb(K.color[0]) + ", " + rgb(K.color[1]) + ", vAge), 1.0);",
      "}"
    ].join("\n")
  }));
  m.layers.set(LAYER_NO_SHADOW);
  m.raycast = function () {};
  m.userData.intangible = true;
  m.frustumCulled = false;
  m.visible = false;
  return m;
}
