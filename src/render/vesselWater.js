/**
 * @module render/vesselWater
 * What is seen of the water in vessels (`physics/vessels.js`): in each, a surface that stays level however it leans, its edge where it
 * meets the wall; and what runs down its outside to where it falls (`render/streams.js`). No shadows, and nothing to tap on.
 */

import { THREE } from "../lib/three.js";
import { STREAM } from "../config/vessels.js";
import { worldState } from "../state/world.js";
import { levelIn } from "../physics/liquids.js";
import { unseen } from "../world/buildHelpers.js";
import { psxMaterial } from "./ps1Material.js";
import { SIDES, buildThread, dye, dyeRunning, rgb } from "./streams.js";

var SURFACE_LOOK = [rgb(0x54767c), rgb(0x0c181a)];
/** Of the mug in the bucket in the sea, from the inside out; the sea itself: `world/hull.js`. */
var ORDER = { mouth: 1, water: 2, wideMouth: 3 };
var SPOKES = 14, drawn = new Map();

function buildSurface(group) {
  var n = SPOKES, geo = new THREE.BufferGeometry(), index = [];
  for (var i = 0; i < n; i++) index.push(0, 1 + (i + 1) % n, 1 + i);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 3), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 3), 3));
  geo.setIndex(index);
  var mesh = unseen(new THREE.Mesh(geo, psxMaterial({ color: 0x54767c, emissive: 0x0c181a })));
  mesh.frustumCulled = false;
  mesh.renderOrder = ORDER.water;
  group.add(mesh);
  return mesh;
}
/** Afloat, its inside lies lower than the water round it, which would be seen in there. This disc across its mouth is drawn after what is in
    it and before that water, and leaves no colour, only that nothing behind it is drawn any more. */
function buildMouth(group, s, wide) {
  var material = psxMaterial({ color: 0 });
  material.colorWrite = false;
  var mesh = unseen(new THREE.Mesh(new THREE.CircleGeometry(s.r1, SPOKES).rotateX(-Math.PI / 2).translate(0, s.rim - 0.002, 0), material));
  mesh.renderOrder = wide ? ORDER.wideMouth : ORDER.mouth;
  group.add(mesh);
  return mesh;
}
/** The world's up, as the vessel has it. */
export function worldUpIn(v) { return new THREE.Vector3(0, 1, 0).applyQuaternion(v.prop.group.quaternion.clone().invert()); }
function showSurface(v, mesh) {
  var up = worldUpIn(v);
  mesh.visible = v.litres > 0 && up.y > 0.35;
  if (!mesh.visible) return;
  dye(mesh.material, SURFACE_LOOK, v);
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

/** The water on its way from the hole down the outside, to where it falls: a thread half sunk in the wall. */
function buildRun(group) {
  var mesh = buildThread();
  group.add(mesh);
  return mesh;
}
function showRun(v, mesh) {
  mesh.visible = v.spilling && v.runs.length > 0;
  if (!mesh.visible) return;
  dyeRunning(mesh.material, v);
  // In the vessel's own space, y is its up.
  var out = v.rim.clone().applyQuaternion(v.prop.group.quaternion.clone().invert()).setY(0).normalize(), pos = mesh.geometry.attributes.position;
  var line = [[v.shape.r1 - 0.012, v.shape.rim - 0.004]].concat(v.runs), last = line.length - 1, r = v.shape.stream;
  for (var k = 0; k <= STREAM.rings; k++) {
    var p = line[Math.min(k, last)], a = line[Math.max(0, Math.min(k, last) - 1)], b = line[Math.min(last, k + 1)];
    var along = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = -(b[1] - a[1]) / along, ny = (b[0] - a[0]) / along;   // out of the wall
    for (var i = 0; i < SIDES; i++) {
      var c = Math.cos(i / SIDES * Math.PI * 2) * r * 0.7, s = Math.sin(i / SIDES * Math.PI * 2) * r * 1.2;
      var d = p[0] + nr * c;
      pos.setXYZ(k * SIDES + i, out.x * d - out.z * s, p[1] + ny * c, out.z * d + out.x * s);
    }
  }
  pos.needsUpdate = true;
}

/** After everything has been placed for this frame. */
export function updateVessels() {
  worldState.vessels.forEach(function (v) {
    var d = drawn.get(v);
    if (!d) drawn.set(v, d = { surface: buildSurface(v.prop.group), mouth: buildMouth(v.prop.group, v.shape, v.shape.r0 > 0.1), run: v.shape.outline && buildRun(v.prop.group) });
    showSurface(v, d.surface);
    d.mouth.visible = !!(v.prop.inWater || v.prop.afloatIn) && !v.shut;
    if (d.run) showRun(v, d.run);
  });
}
