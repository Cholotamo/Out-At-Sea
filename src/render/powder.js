/**
 * @module render/powder
 * Coffee and tea before they are drinks: the grains of a scoop on their way down (`physics/scoop.js`), a heap on the bottom of a dry vessel, and what floats
 * until hot water has taken it (`physics/vessels.js`). Also the tins' lids. No shadows, and nothing to tap on. Settings: `POWDER` in `config/tins.js`.
 */

import { THREE } from "../lib/three.js";
import { POWDER, SCOOP, TINS } from "../config/tins.js";
import { STREAM } from "../config/vessels.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { levelIn } from "../physics/vessels.js";
import { flatGeo, psxMaterial } from "./ps1Material.js";
import { unseen } from "./vesselWater.js";

var parts = null, KINDS = TINS.map(function (T) { return { name: T.powder, color: new THREE.Color(T.shows) }; });

function buildGrains(tin) {
  var one = flatGeo(new THREE.TetrahedronGeometry(1)), shape = one.attributes.position.array, normal = one.attributes.normal.array, n = POWDER.grains;
  var geo = new THREE.BufferGeometry(), normals = [];
  for (var i = 0; i < n; i++) normals.push.apply(normals, normal);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * shape.length), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  var mesh = unseen(new THREE.Mesh(geo, psxMaterial({ color: tin.spec.shows })));
  mesh.frustumCulled = false;
  sceneState.scene.add(mesh);
  return { mesh: mesh, shape: shape, began: -9, from: new THREE.Vector3(), fall: 0, was: 0 };
}
function showGrains(tin, g) {
  var now = runtimeState.elapsed;
  if (tin.falling > g.was || now < g.began) g.began = now;
  g.was = tin.falling;
  if (tin.falling) { g.from.copy(tin.mouth); g.fall = tin.fall; }
  var since = now - g.began, pos = g.mesh.geometry.attributes.position, any = false;
  if (since > SCOOP.s + 1) { g.mesh.visible = false; return; }
  for (var i = 0; i < POWDER.grains; i++) {
    var age = since - SCOOP.s * i / POWDER.grains, down = STREAM.leaves * age + 4.905 * age * age, seen = age >= 0 && down < g.fall, a = i * 2.4;
    var out = POWDER.spread * Math.sqrt((i * 0.618) % 1), size = seen ? POWDER.size * (0.6 + 0.7 * ((i * 0.37) % 1)) : 0;
    any = any || seen;
    for (var k = 0; k < g.shape.length; k += 3) {
      pos.setXYZ((i * g.shape.length + k) / 3, g.from.x + Math.cos(a) * out + g.shape[k] * size, g.from.y - (seen ? down : 0) + g.shape[k + 1] * size,
        g.from.z + Math.sin(a) * out + g.shape[k + 2] * size);
    }
  }
  pos.needsUpdate = true;
  g.mesh.visible = any;
}

function buildHeap(v) {
  // A low cone with an uneven edge, 1 wide and 1 high.
  var geo = new THREE.ConeGeometry(1, 1, 9, 1, true).translate(0, 0.5, 0), pos = geo.attributes.position;
  for (var i = 0; i < pos.count; i++) if (pos.getY(i) < 0.5) {
    var a = Math.atan2(pos.getZ(i), pos.getX(i)), s = 1 + 0.12 * Math.sin(3 * a) - 0.08 * Math.sin(5 * a + 1);
    pos.setXYZ(i, pos.getX(i) * s, 0, pos.getZ(i) * s);
  }
  var mesh = unseen(new THREE.Mesh(flatGeo(geo), psxMaterial({ color: 0xffffff })));
  v.prop.group.add(mesh);
  return mesh;
}
function showHeap(v, heap) {
  var all = v.powder.coffee + v.powder.tea, s = v.shape, up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.prop.group.quaternion.clone().invert());
  heap.visible = all > 0.01 && up.y > 0.35;
  if (!heap.visible) return;
  var color = heap.material.uniforms.uColor.value.setRGB(0, 0, 0), wet = v.litres > 0, r = s.r0 * Math.min(0.95, POWDER.heap * Math.sqrt(all));
  KINDS.forEach(function (k) { var share = v.powder[k.name] / all; color.r += k.color.r * share; color.g += k.color.g * share; color.b += k.color.b * share; });
  // Dry it lies on the bottom, wet it floats, flat.
  heap.position.set(0, wet ? levelIn(v) + 0.0005 : s.floor + 0.001, 0);
  heap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wet ? up : new THREE.Vector3(0, 1, 0));
  heap.scale.set(r, POWDER.high * Math.min(2, all) * (wet ? 0.35 : 1), r);
}

/** After everything has been placed for this frame. */
export function updatePowder() {
  parts = parts || { grains: worldState.tins.map(buildGrains), heaps: worldState.vessels.map(buildHeap) };
  worldState.tins.forEach(function (tin, i) {
    var open = Math.min(1, tin.lean * 1.6);
    tin.lidPart.rotation.z = SCOOP.lid * open * open * (3 - 2 * open);
    showGrains(tin, parts.grains[i]);
  });
  worldState.vessels.forEach(function (v, i) { showHeap(v, parts.heaps[i]); });
}
