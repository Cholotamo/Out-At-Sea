/**
 * @module render/lighterFlame
 * The lighter's lid and flame: a few bright flat shapes, a dotted halo that
 * always faces you, and two dotted bands of warm tint on whatever is close
 * (`FLAME_GLSL`, part of every psxMaterial, with the stove's fire: render/stoveFire.js). It casts no shadows.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { FLAME, FLAME_TINT, FLAME_TINT_RANGE, LIGHTER, LIGHTER_LID_ANGLE } from "../config/lighter.js";
import { BURNER } from "../config/stove.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { BAYER_GLSL } from "./glsl.js";

/** Needs BAYER_GLSL before it. */
export var FLAME_GLSL = [
  "uniform vec3 uFlamePos;",
  "uniform vec3 uFlameTint;",
  "uniform vec3 uStovePos;",
  "uniform vec3 uStoveTint;",
  "vec3 tintFrom(vec3 to, vec3 tint, float range, float steps, vec3 normal) {",
  "  if (tint.r <= 0.0) return vec3(0.0);",
  "  float v = 1.0 - length(to) / range;",
  "  if (v <= 0.0 || dot(gl_FrontFacing ? normal : -normal, to) <= 0.0) return vec3(0.0);",
  "  return tint * ditherSteps(1.25 * v, steps, 1.0);",
  "}",
  "vec3 flameTint(vec3 worldPos, vec3 normal) {",
  "  return tintFrom(uFlamePos - worldPos, uFlameTint, " + FLAME_TINT_RANGE.toFixed(5) + ", 2.0, normal) +",
  "    tintFrom(uStovePos - worldPos, uStoveTint, " + BURNER.range.toFixed(5) + ", " + BURNER.steps.toFixed(1) + ", normal);",
  "}"
].join("\n");

/** Shared by all materials and changed in place, like the lantern's. */
export function flameUniforms() {
  return { uFlamePos: { value: new THREE.Vector3() }, uFlameTint: { value: new THREE.Vector3() },
    uStovePos: { value: new THREE.Vector3() }, uStoveTint: { value: new THREE.Vector3() } };
}

function neverPicked() {}
/** One flame, `h` tall at (x, z), as triangles: three leaves crossed on the wick. */
export function flameLeaves(r, h, x, z) {
  var pos = [];
  for (var i = 0; i < 3; i++) {
    var a = i * Math.PI / 3, dx = Math.cos(a) * r, dz = Math.sin(a) * r;
    pos.push(x, 0, z, x + dx, h * 0.32, z + dz, x, h, z, x, 0, z, x, h, z, x - dx, h * 0.32, z - dz);
  }
  return pos;
}
/** Dots round a flame that always face you: `size` across the half of it, `up` above its foot. */
export function buildHalo(size, up) {
  var halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthWrite: false,
    vertexShader: [
      "varying vec2 vAt;",
      "void main() {",
      "  vAt = position.xy;",
      "  vec4 mid = modelViewMatrix * vec4(0.0, " + up.toFixed(5) + ", 0.0, 1.0);",
      "  gl_Position = projectionMatrix * (mid + vec4(position.xy * " + size.toFixed(5) + ", 0.0, 0.0));",
      "}"
    ].join("\n"),
    fragmentShader: [
      "varying vec2 vAt;",
      BAYER_GLSL,
      "void main() {",
      "  float v = 1.0 - length(vAt);",
      "  if (v * 0.62 <= bayer4(gl_FragCoord.xy) + 0.03) discard;",
      "  gl_FragColor = vec4(1.0, 0.66, 0.26, 1.0);",
      "}"
    ].join("\n")
  }));
  halo.frustumCulled = false;
  return halo;
}
/** Hidden until it burns. `material(colour, emissive)` makes a two-sided flat one. */
export function buildFlame(material) {
  var g = new THREE.Group();
  function shape(width, h, color) {
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(flameLeaves(FLAME.r * width, h, 0, 0), 3));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, material(color)));
  }
  shape(1, FLAME.h, 0xff8a24);
  shape(1.05, FLAME.h * 0.6, 0xffe08a);
  g.add(buildHalo(FLAME.halo, FLAME.h * 0.45));
  g.children.forEach(function (m) { m.layers.set(LAYER_NO_SHADOW); m.raycast = neverPicked; });
  g.position.y = LIGHTER.wick;
  g.visible = false;
  return g;
}

/** After the lighter's own group has been placed for this frame. */
export function updateLighterFlame() {
  var lighter = worldState.lighter, u = sceneState.lampUniforms, flame = lighter.flame;
  lighter.lidPart.rotation.x = -LIGHTER_LID_ANGLE * lighter.lid;
  flame.visible = lighter.burning;
  if (!lighter.burning) { u.uFlameTint.value.set(0, 0, 0); return; }
  var t = runtimeState.elapsed, still = runtimeState.reducedMotion;
  // Struck, it jumps up and steadies.
  var k = 1 + 0.6 * Math.exp(-(lighter.openFor - 0.3) * 9);
  var flick = still ? 0 : 0.1 * Math.sin(t * 13) + 0.06 * Math.sin(t * 23 + 1);
  flame.scale.set(k, k * (1 + flick), k);
  // It stands up however the lighter leans.
  flame.quaternion.copy(lighter.prop.group.quaternion).invert();
  u.uFlamePos.value.set(0, LIGHTER.wick, 0).applyQuaternion(lighter.prop.group.quaternion)
    .add(lighter.prop.group.position);
  u.uFlamePos.value.y += FLAME.h * 0.5;
  u.uFlameTint.value.fromArray(FLAME_TINT).multiplyScalar(1 + flick * 0.5);
}
