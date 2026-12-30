/**
 * @module render/vesselWater
 * What is seen of the water in and between vessels (`physics/vessels.js`): in each, a surface that stays level however it leans, its
 * edge where it meets the wall; and the streams with their splash, the tap's too. No shadows, and nothing to tap on.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { TAP } from "../config/water.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { levelIn } from "../physics/vessels.js";
import { mergeGeos } from "../world/buildHelpers.js";
import { flatGeo, psxMaterial } from "./ps1Material.js";

var SPOKES = 14, drawn = new Map(), up = new THREE.Vector3();
export function unseen(m) { m.layers.set(LAYER_NO_SHADOW); m.raycast = function () {}; m.visible = false; return m; }

/** A stream one metre long hanging from its mouth, and the drops where it lands. */
export function buildStream(r) {
  var water = psxMaterial({ color: 0xb4d2d6, emissive: 0x2a4248 }), drops = [];
  for (var i = 0; i < 7; i++) {
    var a = i * 2.4, d = 0.012 + 0.026 * ((i * 0.37) % 1);
    drops.push([new THREE.TetrahedronGeometry(0.0045), new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 0.004 + 0.02 * ((i * 0.61) % 1), Math.sin(a) * d)]);
  }
  var stream = {
    thread: unseen(new THREE.Mesh(flatGeo(new THREE.CylinderGeometry(r, r * 0.75, 1, 6)).translate(0, -0.5, 0), water)),
    drops: unseen(new THREE.Mesh(mergeGeos(drops), water))
  };
  sceneState.scene.add(stream.thread, stream.drops);
  return stream;
}
export function showStream(stream, on, mouth, fall, runFor, splash) {
  stream.thread.visible = on;
  var t = runtimeState.reducedMotion ? 0 : runtimeState.elapsed, down = Math.max(0.004, Math.min(fall, runFor * TAP.fall));
  var d = stream.drops, tick = Math.floor(t * 14);   // hard steps, like the fire
  d.visible = on && splash && down >= fall;
  d.position.set(mouth.x, mouth.y - fall, mouth.z);
  d.rotation.y = tick * 1.9;
  d.scale.setScalar(0.7 + 0.7 * ((tick * 0.37) % 1));
  if (!on) return;
  stream.thread.position.copy(mouth);
  stream.thread.scale.set(1 + 0.12 * Math.sin(t * 23), down, 1 + 0.12 * Math.sin(t * 19 + 1));
}

function buildSurface(group) {
  var n = SPOKES, geo = new THREE.BufferGeometry(), index = [];
  for (var i = 0; i < n; i++) index.push(0, 1 + (i + 1) % n, 1 + i);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 3), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 3), 3));
  geo.setIndex(index);
  var mesh = unseen(new THREE.Mesh(geo, psxMaterial({ color: 0x54767c, emissive: 0x0c181a })));
  mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
}
function showSurface(v, mesh) {
  up.set(0, 1, 0).applyQuaternion(v.prop.group.quaternion.clone().invert());   // the world's up, as the vessel has it
  mesh.visible = v.litres > 0 && up.y > 0.35;
  if (!mesh.visible) return;
  var s = v.shape, level = levelIn(v), widens = (s.r1 - s.r0) / (s.rim - s.floor);
  var pos = mesh.geometry.attributes.position, normal = mesh.geometry.attributes.normal;
  pos.setXYZ(0, 0, level, 0);
  normal.setXYZ(0, up.x, up.y, up.z);
  for (var i = 0; i < SPOKES; i++) {
    var a = i / SPOKES * Math.PI * 2, slope = Math.cos(a) * up.x + Math.sin(a) * up.z;
    var y = (level * up.y - slope * (s.r0 - widens * s.floor)) / (up.y + widens * slope);
    y = Math.max(s.floor, Math.min(s.rim, y));
    var r = (s.r0 + widens * (y - s.floor)) * 0.985;
    pos.setXYZ(1 + i, Math.cos(a) * r, y, Math.sin(a) * r);
    normal.setXYZ(1 + i, up.x, up.y, up.z);
  }
  pos.needsUpdate = normal.needsUpdate = true;
}

/** After everything has been placed for this frame. */
export function updateVessels() {
  worldState.vessels.forEach(function (v) {
    var d = drawn.get(v);
    if (!d) drawn.set(v, d = { surface: buildSurface(v.prop.group), stream: buildStream(v.shape.stream) });
    showSurface(v, d.surface);
    showStream(d.stream, v.spilling && v.prop.group.visible, v.rim.clone().add(v.prop.group.position), v.spillFall, v.spillFor, !v.spillTo);
  });
}
