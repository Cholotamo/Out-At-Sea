/**
 * @module world/lightShafts
 * Light shafts from the sunny portholes, with dust in them. One merged mesh for
 * the shafts and one point cloud for the dust; everything live happens in the
 * shaders, which read the same sun direction and shadow map as the sun patches,
 * so a shaft always meets its patch and is cut off by whatever blocks the sun.
 *
 * Hands reach through them: `userData.intangible` keeps a mesh out of `grabOccluders`.
 */

import { THREE } from "../lib/three.js";
import { BOAT_SCALE, LAYER_NO_SHADOW } from "../config/boat.js";
import {
  CABIN_FLOOR_Y,
  PORTHOLE_R,
  PORTHOLE_TUBE,
  PORTHOLE_Y,
  PORTHOLES_AFT_X,
  PORTHOLES_SIDE_Z
} from "../config/cabin.js";
import {
  DUST_BRIGHTNESS,
  DUST_FALL_S,
  DUST_PER_SHAFT,
  SHAFT_FLOOR_FADE,
  SHAFT_NEAR_FADE,
  SHAFT_STEPS,
  SHAFT_STRENGTH
} from "../config/lightShafts.js";
import { LAMP_BAND_DITHER } from "../config/lantern.js";
import { BAYER_GLSL } from "../render/glsl.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";

var SEGS = 10;
var RADIUS = PORTHOLE_R - PORTHOLE_TUBE;   // the round hole in the sun mask

// Shared by both shaders. Points are boat-local metres; `sun` points at the sun.
var COMMON = [
  "uniform sampler2D uShadowMap;",
  "uniform mat4 uShadowMatrix;",
  "uniform float uFloorY;",
  "uniform float uRadius;",
  // Offset from the porthole's centre after following the sun back to its wall.
  "vec3 onWall(vec3 d, vec3 n, vec3 sun) { return d - sun * (dot(d, n) / dot(sun, n)); }",
  "float sunlit(vec3 world) {",
  "  vec3 p = (uShadowMatrix * vec4(world, 1.0)).xyz;",   // orthographic: w is 1
  "  float closest = dot(texture2D(uShadowMap, p.xy),",
  "    vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));",
  "  return p.z - 0.0005 > closest ? 0.0 : 1.0;",
  "}"
].join("\n");

var SHAFT_VERT = [
  "uniform vec3 uLightDir;",
  "uniform float uFloorY;",
  "attribute vec3 aCentre;",
  "attribute vec3 aWall;",
  "attribute float aEnd;",
  "varying vec3 vPos;",
  "varying vec3 vCentre;",
  "varying vec3 vWall;",
  "varying vec3 vSun;",
  "varying vec3 vEye;",
  "void main() {",
  "  mat3 toBoat = transpose(mat3(modelMatrix));",
  "  vSun = toBoat * uLightDir;",
  "  vEye = toBoat * (cameraPosition - modelMatrix[3].xyz);",
  "  vCentre = aCentre;",
  "  vWall = aWall;",
  "  vPos = position - vSun * aEnd * (position.y - uFloorY) / vSun.y;",
  "  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vPos, 1.0);",
  "}"
].join("\n");

// Adds up the lit haze along the view ray, between where it enters and leaves
// the shaft. The thin sides of the round give a soft edge, cut into flat bands
// that meet in dots, like the lantern's.
var SHAFT_FRAG = [
  COMMON,
  "uniform vec3 uColor;",
  "uniform float uStrength;",
  "uniform float uSteps;",
  "uniform float uBandDither;",
  BAYER_GLSL,
  "uniform float uFloorFade;",
  "uniform vec2 uNearFade;",
  "uniform mat4 uBoatMatrix;",
  "varying vec3 vPos;",
  "varying vec3 vCentre;",
  "varying vec3 vWall;",
  "varying vec3 vSun;",
  "varying vec3 vEye;",
  "const int TAPS = 8;",
  "void main() {",
  "  vec3 ray = normalize(vPos - vEye);",
  "  vec3 o = onWall(vEye - vCentre, vWall, vSun);",
  "  vec3 d = onWall(ray, vWall, vSun);",
  "  float a = max(dot(d, d), 1e-6), b = dot(o, d), c = dot(o, o) - uRadius * uRadius;",
  "  float disc = b * b - a * c;",
  "  if (disc <= 0.0) discard;",
  "  float root = sqrt(disc);",
  "  float from = max((-b - root) / a, 0.0), to = (-b + root) / a;",
  "  to = min(to, from + 3.0);",
  "  if (to <= from) discard;",
  "  float stepLen = (to - from) / float(TAPS);",
  "  float haze = 0.0;",
  "  for (int i = 0; i < TAPS; i++) {",
  "    vec3 p = vEye + ray * (from + (float(i) + 0.5) * stepLen);",
  "    float up = (p.y - uFloorY) / (vCentre.y - uFloorY);",
  "    if (up < 0.0 || dot(p - vCentre, vWall) > 0.0) continue;",
  "    vec3 q = onWall(p - vCentre, vWall, vSun);",
  "    float core = 1.0 - dot(q, q) / (uRadius * uRadius);",
  "    haze += max(core, 0.0) * sunlit((uBoatMatrix * vec4(p, 1.0)).xyz);",
  "  }",
  // 2/3 of a diameter is the most a ray square across the middle can add up.
  "  haze *= stepLen / (uRadius * 4.0 / 3.0);",
  "  haze = ditherSteps(haze, uSteps, uBandDither);",
  // The fades stay outside the bands, so these run straight down the shaft.
  "  float high = (vEye.y + ray.y * (from + to) * 0.5 - uFloorY) / (vCentre.y - uFloorY);",
  "  haze *= mix(uFloorFade, 1.0, clamp(high, 0.0, 1.0)) * smoothstep(uNearFade.x, uNearFade.y, from);",
  "  gl_FragColor = vec4(uColor * uStrength * haze, 1.0);",
  "}"
].join("\n");

// Specks belong to the air in the cabin: they drift along the shaft's resting
// line and show only while the live shaft, and the sun, are on them.
var DUST_VERT = [
  COMMON,
  "uniform vec3 uLightDir;",
  "uniform float uTime;",
  "uniform float uFallS;",
  "attribute vec3 aCentre;",
  "attribute vec3 aWall;",
  "attribute vec2 aSeed;",       // start along the shaft, wobble phase
  "varying float vGlow;",
  "void main() {",
  "  float t = fract(aSeed.x + uTime / uFallS);",
  "  vec3 p = position - uLightDir * t * (position.y - uFloorY) / uLightDir.y;",
  "  float w = uTime * 0.35 + aSeed.y;",
  "  p += 0.03 * vec3(sin(w), 0.6 * sin(w * 0.7 + 2.0), cos(w * 0.8));",
  "  vec3 sun = transpose(mat3(modelMatrix)) * uLightDir;",
  "  vec3 q = onWall(p - aCentre, aWall, sun);",
  "  vec4 world = modelMatrix * vec4(p, 1.0);",
  "  vGlow = (1.0 - smoothstep(0.7, 1.0, length(q) / uRadius)) * sunlit(world.xyz) *",
  "    step(dot(p - aCentre, aWall), 0.0) * (0.65 + 0.35 * sin(w * 1.9));",
  "  gl_Position = projectionMatrix * viewMatrix * world;",
  "  gl_PointSize = 1.0;",
  "}"
].join("\n");
var DUST_FRAG = [
  "uniform vec3 uColor;",
  "uniform float uStrength;",
  "varying float vGlow;",
  "void main() { gl_FragColor = vec4(uColor * uStrength * vGlow, 1.0); }"
].join("\n");

function sunnyPortholes() {
  var s = BOAT_SCALE;   // centres on the walls' shadow planes, as in world/cabin.js
  return PORTHOLES_SIDE_Z.map(function (z) {
    return { centre: new THREE.Vector3(1.43 * s, PORTHOLE_Y, z), wall: new THREE.Vector3(1, 0, 0) };
  }).concat(PORTHOLES_AFT_X.map(function (x) {
    return { centre: new THREE.Vector3(x, PORTHOLE_Y, 2.555 * s), wall: new THREE.Vector3(0, 0, 1) };
  }));
}
function geometry(attributes) {
  var geo = new THREE.BufferGeometry();
  Object.keys(attributes).forEach(function (name) {
    var size = attributes[name][0];
    geo.setAttribute(name, new THREE.Float32BufferAttribute(attributes[name][1], size));
  });
  return geo;
}
function rimPoint(p, r, angle) {   // counter-clockwise seen from outside
  var up = new THREE.Vector3(0, 1, 0);
  return p.centre.clone()
    .addScaledVector(new THREE.Vector3().crossVectors(up, p.wall), Math.cos(angle) * r)
    .addScaledVector(up, Math.sin(angle) * r);
}

function shaftGeometry(portholes) {
  var pos = [], centre = [], wall = [], end = [];
  // Just big enough for its flat sides to clear the round shaft inside.
  var r = RADIUS / Math.cos(Math.PI / SEGS) * 1.01;
  portholes.forEach(function (p) {
    function vertex(v, e) {
      pos.push(v.x, v.y, v.z); end.push(e);
      centre.push(p.centre.x, p.centre.y, p.centre.z);
      wall.push(p.wall.x, p.wall.y, p.wall.z);
    }
    for (var i = 0; i < SEGS; i++) {
      var a = rimPoint(p, r, i * 2 * Math.PI / SEGS), b = rimPoint(p, r, (i + 1) * 2 * Math.PI / SEGS);
      vertex(p.centre, 0); vertex(a, 0); vertex(b, 0);   // cap, seen from the deck
      vertex(a, 0); vertex(a, 1); vertex(b, 1);
      vertex(a, 0); vertex(b, 1); vertex(b, 0);
    }
  });
  return geometry({ position: [3, pos], aCentre: [3, centre], aWall: [3, wall], aEnd: [1, end] });
}
function dustGeometry(portholes) {
  var pos = [], centre = [], wall = [], seed = [];
  portholes.forEach(function (p, k) {
    for (var i = 0; i < DUST_PER_SHAFT; i++) {
      // Golden-angle scatter: even, and the same every time.
      var v = rimPoint(p, RADIUS * 0.9 * Math.sqrt((i + 0.5) / DUST_PER_SHAFT), i * 2.4 + k);
      pos.push(v.x, v.y, v.z);
      centre.push(p.centre.x, p.centre.y, p.centre.z);
      wall.push(p.wall.x, p.wall.y, p.wall.z);
      seed.push((i * 0.618 + k * 0.37) % 1, i * 1.7 + k * 2.3);
    }
  });
  return geometry({ position: [3, pos], aCentre: [3, centre], aWall: [3, wall], aSeed: [2, seed] });
}

function addGlow(object) {
  object.layers.set(LAYER_NO_SHADOW);
  object.frustumCulled = false;            // the shader moves the vertices
  object.userData.intangible = true;       // hands reach through light
  sceneState.boatWorldParts.add(object);
  return object;
}
function glowMaterial(vert, frag, uniforms) {
  uniforms.uShadowMap = { value: sceneState.shadowRT.texture };
  uniforms.uShadowMatrix = { value: sceneState.shadowMatrix };
  uniforms.uLightDir = { value: sceneState.LIGHT_DIR };
  uniforms.uColor = { value: new THREE.Color(1.0, 0.82, 0.55) };
  uniforms.uFloorY = { value: CABIN_FLOOR_Y };
  uniforms.uRadius = { value: RADIUS };
  return new THREE.ShaderMaterial({
    uniforms: uniforms, vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}

export function buildLightShafts() {
  var portholes = sunnyPortholes();
  sceneState.lightShafts = addGlow(new THREE.Mesh(shaftGeometry(portholes),
    glowMaterial(SHAFT_VERT, SHAFT_FRAG, {
      uStrength: { value: SHAFT_STRENGTH },
      uSteps: { value: SHAFT_STEPS },
      uBandDither: { value: LAMP_BAND_DITHER },
      uFloorFade: { value: SHAFT_FLOOR_FADE },
      uNearFade: { value: new THREE.Vector2(SHAFT_NEAR_FADE[0], SHAFT_NEAR_FADE[1]) },
      uBoatMatrix: { value: sceneState.boatWorldParts.matrixWorld }
    })));
  sceneState.shaftDust = addGlow(new THREE.Points(dustGeometry(portholes),
    glowMaterial(DUST_VERT, DUST_FRAG, {
      uStrength: { value: DUST_BRIGHTNESS },
      uTime: { value: 0 },
      uFallS: { value: DUST_FALL_S }
    })));
}

/** Drift the dust; it hangs still under reduced motion. */
export function updateLightShafts() {
  if (!runtimeState.reducedMotion) {
    sceneState.shaftDust.material.uniforms.uTime.value = runtimeState.elapsed;
  }
}
