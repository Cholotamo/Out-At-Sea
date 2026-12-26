/**
 * @module render/lampLight
 * The lantern's light: one lamp that every psxMaterial surface can receive, with
 * real shadows from a six-sided depth map drawn round the flame. The map and the
 * lamp live in the boat's own frame, so a side drawn some frames ago still fits
 * however the boat has moved since; that is what lets a slow phone redraw fewer
 * sides per frame. Also steps shadow quality down while the game runs slowly.
 */

import { THREE } from "../lib/three.js";
import { LAYER_SHADOW_ONLY } from "../config/boat.js";
import {
  LAMP_BAND_DITHER,
  LAMP_BASE_TAN,
  LAMP_COLOR,
  LAMP_FAR_AWAY,
  LAMP_FLICKER,
  LAMP_RANGE,
  LAMP_STEPS,
  SHADOW_EDGE,
  SHADOW_QUALITY,
  SLOW_CHECK_S,
  SLOW_FRAME_MS
} from "../config/lantern.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { PACK_DEPTH_GLSL } from "./glsl.js";
import { flameUniforms } from "./lighterFlame.js";

// Looking direction and up of each side, matching sideView() below.
var SIDES = [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]],
  [[0, -1, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]];

function glslFloat(v) { return v.toFixed(5); }

/** Needs unpackDepth(), shadowEdgePoint() and BAYER_GLSL before it. */
export var LAMP_GLSL = [
  "uniform sampler2D uLampMap;",
  "uniform mat4 uLampFrame;",          // world to boat
  "uniform vec3 uLampPos;",            // these three in the boat's frame
  "uniform vec3 uLampFrom[6];",        // where the flame was when each side was drawn
  "uniform vec3 uLampDown;",
  "uniform vec3 uLampColor;",
  // A point as seen by one side's camera: right, up, ahead.
  "vec3 sideView(int side, vec3 q) {",
  "  if (side == 0) return vec3(q.z, q.y, q.x);",
  "  if (side == 1) return vec3(-q.z, q.y, -q.x);",
  "  if (side == 2) return vec3(q.x, q.z, q.y);",
  "  if (side == 3) return vec3(-q.x, q.z, -q.y);",
  "  if (side == 4) return vec3(-q.x, q.y, q.z);",
  "  return vec3(q.x, q.y, -q.z);",
  "}",
  "float lampReaches(vec3 p) {",
  "  vec3 d = p - uLampPos, a = abs(d);",
  "  float below = dot(d, uLampDown);",
  "  if (below > 0.0 && length(d - uLampDown * below) < below * " + glslFloat(LAMP_BASE_TAN) + ") return 0.0;",
  "  int side = a.x > a.y && a.x > a.z ? (d.x > 0.0 ? 0 : 1) :",
  "    a.y > a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5);",
  "  vec3 q = p - uLampFrom[side], s = sideView(side, q);",
  "  vec2 uv = clamp(s.xy / max(s.z, 1e-4) * 0.5 + 0.5, 0.002, 0.998);",
  "  vec2 cell = vec2(mod(float(side), 3.0), floor(float(side) / 3.0));",
  "  float nearest = unpackDepth(texture2D(uLampMap, (cell + uv) / vec2(3.0, 2.0)));",
  "  return length(q) - 0.035 > nearest * " + glslFloat(LAMP_RANGE) + " ? 0.0 : 1.0;",
  "}",
  "vec3 lampLight(vec3 worldPos, vec3 normal) {",
  "  if (uLampColor.r <= 0.0) return vec3(0.0);",
  "  vec3 p = (uLampFrame * vec4(worldPos, 1.0)).xyz;",
  "  vec3 n = mat3(uLampFrame) * (gl_FrontFacing ? normal : -normal);",
  "  vec3 to = uLampPos - p;",
  "  float dist = length(to), facing = dot(n, to) / dist;",
  "  if (dist >= " + glslFloat(LAMP_RANGE) + " || facing <= 0.001) return vec3(0.0);",
  "  float fall = 1.0 - dist / " + glslFloat(LAMP_RANGE) + ";",
  "  float v = ditherSteps(1.6 * fall * fall * (0.35 + 0.65 * facing), " +
    glslFloat(LAMP_STEPS) + ", " + glslFloat(LAMP_BAND_DITHER) + ");",
  "  if (v <= 0.0) return vec3(0.0);",
  "  float lit = 0.0;",
  "  for (int i = 0; i < 8; i++) {",
  "    if (float(i) >= uShadowTaps) break;",
  "    lit += lampReaches(shadowEdgePoint(p + n * 0.03, n, float(i)));",
  "  }",
  "  return uLampColor * v * shadowDots(lit / uShadowTaps);",
  "}"
].join("\n");

/** Shared by every shadow: where to look round a point, and how to dot the edge. */
export var SHADOW_EDGE_GLSL = [
  "uniform float uShadowTaps;",
  // Spread in the surface's own plane, so a surface never shades itself.
  "vec3 shadowEdgePoint(vec3 p, vec3 n, float i) {",
  "  vec3 a = normalize(abs(n.y) < 0.9 ? vec3(-n.z, 0.0, n.x) : vec3(0.0, n.z, -n.y));",
  "  float r = sqrt((i + 0.5) / uShadowTaps) * " + glslFloat(SHADOW_EDGE) + ", t = i * 2.4;",
  "  return p + (a * cos(t) + cross(n, a) * sin(t)) * r;",
  "}",
  "float shadowDots(float lit) {",
  "  return lit > 0.06 + 0.82 * bayer4(gl_FragCoord.xy) ? 1.0 : 0.0;",
  "}"
].join("\n");

export function initLampLight() {
  var q = SHADOW_QUALITY[0];
  sceneState.lampRT = new THREE.WebGLRenderTarget(q.size * 3, q.size * 2, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    generateMipmaps: false, stencilBuffer: false
  });
  // One set of uniforms, shared by all materials and changed in place.
  sceneState.lampUniforms = Object.assign(flameUniforms(), {
    uShadowTaps: { value: q.taps },
    uLampMap: { value: sceneState.lampRT.texture },
    uLampFrame: { value: new THREE.Matrix4() },
    uLampPos: { value: new THREE.Vector3() },
    uLampFrom: { value: SIDES.map(function () { return new THREE.Vector3(); }) },
    uLampDown: { value: new THREE.Vector3(0, -1, 0) },
    uLampColor: { value: new THREE.Vector3() }
  });
  sceneState.lampDepthMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFrom: { value: new THREE.Vector3() } },
    vertexShader: [
      "attribute float solidLimb;",   // 0 for everything but the player's figure
      "varying vec3 vPos;",
      "varying float vLimb;",
      "void main() {",
      "  vLimb = solidLimb;",
      "  vec4 world = modelMatrix * vec4(position, 1.0);",
      "  vPos = world.xyz;",
      "  gl_Position = projectionMatrix * viewMatrix * world;",
      "}"
    ].join("\n"),
    fragmentShader: [
      "varying vec3 vPos;",
      "varying float vLimb;",
      "uniform vec3 uFrom;",
      PACK_DEPTH_GLSL,
      "void main() {",
      // A limb of the holder with the flame inside it shows only its inner side: it alone lets the
      // light out, and the rest of the body still casts.
      "  if (vLimb > 0.5 && !gl_FrontFacing) discard;",
      "  gl_FragColor = packDepth(min(distance(vPos, uFrom) / " + glslFloat(LAMP_RANGE) + ", 0.9999));",
      "}"
    ].join("\n")
  });
  glassLit = new THREE.Color(0xffe2a0);
  viewFrustum = new THREE.Frustum();
  bodyFrustum = new THREE.Frustum();
  sideFrustum = new THREE.Frustum();
  viewMatrix = new THREE.Matrix4();
  corner = new THREE.Vector3();
  sceneState.lampCams = SIDES.map(function (side) {
    var cam = new THREE.PerspectiveCamera(90, 1, 0.05, LAMP_RANGE);
    cam.layers.enable(LAYER_SHADOW_ONLY);
    cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
    cam.up.fromArray(side[1]);
    cam.lookAt(new THREE.Vector3().fromArray(side[0]));
    return cam;
  });
}

var glassLit = null;
/** As bright as its flame (`lantern.glow`, see physics/fire.js), breathing very slightly; dark while the lantern is out. */
export function updateLampLight() {
  var u = sceneState.lampUniforms, lantern = worldState.lantern, group = lantern.prop.group;
  var t = runtimeState.elapsed;
  var glow = lantern.glow;
  var k = glow * (runtimeState.reducedMotion ? 1 :
    1 + LAMP_FLICKER * (0.6 * Math.sin(t * 1.7) + 0.4 * Math.sin(t * 2.9 + 1.3)));
  u.uLampColor.value.fromArray(LAMP_COLOR).multiplyScalar(k);
  lantern.glassMat.uniforms.uEmissive.value.setHex(0xffb84a).multiplyScalar(glow);
  lantern.glassMat.uniforms.uColor.value.setHex(0x5d6660).lerp(glassLit, glow);
  if (!glow) return;
  sceneState.boatRoot.updateMatrixWorld();
  u.uLampFrame.value.copy(sceneState.boatRoot.matrixWorld).invert();
  u.uLampPos.value.copy(group.position).applyMatrix4(u.uLampFrame.value);
  u.uLampDown.value.set(0, -1, 0).applyQuaternion(group.quaternion)
    .transformDirection(u.uLampFrame.value);
}

/* A side may be skipped only while nothing it lights can be on screen, and is
   redrawn the very frame it comes back, so no shadow is ever seen to pop in. */
var fresh = [false, false, false, false, false, false];   // was kept up to date last frame
var viewFrustum, bodyFrustum = null, sideFrustum = null, viewMatrix = null, corner = null;
var SEEN_MARGIN = 0.3;   // m: dotted edges reach into the next side, vertices snap a pixel

/** True if some plane of `frustum` has every corner of `cam`'s own volume beyond it. */
function whollyOutside(frustum, cam) {
  return frustum.planes.some(function (plane) {
    for (var i = 0; i < 8; i++) {
      corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1)
        .applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld);
      if (plane.distanceToPoint(corner) > -SEEN_MARGIN) return false;
    }
    return true;
  });
}
function sideInView(cam) {
  sideFrustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return seenBy(sceneState.camera, viewFrustum) || !!sceneState.bodyCamera && seenBy(sceneState.bodyCamera, bodyFrustum);
  function seenBy(view, frustum) { return !whollyOutside(frustum, cam) && !whollyOutside(sideFrustum, view); }
}

/** Draw the sides due this frame. The caller has set up what casts. */
export function renderLampShadows() {
  var lantern = worldState.lantern;
  if (!lantern.glow) { fresh.fill(false); return; }
  var u = sceneState.lampUniforms, group = lantern.prop.group, renderer = sceneState.renderer;
  var rt = sceneState.lampRT, q = SHADOW_QUALITY[sceneState.shadowQuality];
  if (rt.width !== q.size * 3) { rt.setSize(q.size * 3, q.size * 2); fresh.fill(false); }
  var sides = sceneState.camera.position.distanceTo(group.position) > LAMP_FAR_AWAY ? 1 : q.sides;
  // Its own frame would black out the light: the dark spot under the base is
  // drawn by the shader instead.
  group.visible = false;
  var auto = sceneState.scene.matrixWorldAutoUpdate;
  sceneState.scene.matrixWorldAutoUpdate = false;   // the sun's pass has just done it
  sceneState.scene.overrideMaterial = sceneState.lampDepthMat;
  sceneState.lampDepthMat.uniforms.uFrom.value.copy(group.position);
  rt.scissorTest = true;
  var view = sceneState.camera;
  view.updateMatrixWorld();
  viewFrustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
  var body = sceneState.bodyCamera;   // the body view, if there is one
  if (body) bodyFrustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(body.projectionMatrix, body.matrixWorldInverse));
  var due = [], waiting = [];
  for (var i = 1; i <= 6; i++) {
    var next = (sceneState.lampSide + i) % 6, c = sceneState.lampCams[next];
    c.position.copy(u.uLampPos.value);
    c.updateMatrix();
    c.matrixWorld.multiplyMatrices(sceneState.boatRoot.matrixWorld, c.matrix);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    var seen = sideInView(c);
    if (seen) (fresh[next] ? waiting : due).push(next);
    fresh[next] = seen;
  }
  // Sides just come into view cannot wait; the others take turns.
  while (due.length < sides && waiting.length) due.push(sceneState.lampSide = waiting.shift());
  for (var n = 0; n < due.length; n++) {
    var side = due[n], cam = sceneState.lampCams[side];
    u.uLampFrom.value[side].copy(u.uLampPos.value);
    var x = (side % 3) * q.size, y = Math.floor(side / 3) * q.size;
    rt.viewport.set(x, y, q.size, q.size);
    rt.scissor.set(x, y, q.size, q.size);
    renderer.setRenderTarget(rt);
    renderer.render(sceneState.scene, cam);
  }
  sceneState.scene.matrixWorldAutoUpdate = auto;
  group.visible = true;
}

var slow = { time: 0, frames: 0, first: 0, done: false };
/**
 * Give up shadow quality, never smoothness: one level at a time while frames stay
 * slow. If even the cheapest level gains nothing, shadows are not what is slow
 * (a screen held at 30 a second, say), so they get their full quality back.
 */
export function watchFrameTime(ms) {
  if (slow.done || !runtimeState.started || ms > 250) return;   // 250: back from another app
  slow.time += ms;
  slow.frames++;
  if (slow.time < SLOW_CHECK_S * 1000) return;
  var average = slow.time / slow.frames;
  slow.time = slow.frames = 0;
  if (average < SLOW_FRAME_MS) return;
  if (!slow.first) slow.first = average;
  if (sceneState.shadowQuality < SHADOW_QUALITY.length - 1) {
    sceneState.shadowQuality++;
  } else {
    slow.done = true;
    if (average > slow.first * 0.9) sceneState.shadowQuality = 0;
  }
  sceneState.lampUniforms.uShadowTaps.value = SHADOW_QUALITY[sceneState.shadowQuality].taps;
}
