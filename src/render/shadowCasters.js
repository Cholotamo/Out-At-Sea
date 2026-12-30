/**
 * @module render/shadowCasters
 * Shadows need only shape, so parts that never move against each other share one
 * shadow: at boot the fixed boat is baked into a few blocks, and each door, hatch
 * and loose thing into one of its own that travels with it. Only the shadow
 * cameras draw these; the parts themselves are still what you see.
 *
 * A part that moves on its own must stay out, or its shadow stays behind: make it
 * an interactable or prop (each has its own group), or set `userData.moves = true`
 * on it (as the flag does). Things that bend (`tuning.floppy`) are left alone.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW, LAYER_SHADOW_ONLY } from "../config/boat.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { allInteractables } from "../world/interactables.js";

/** Block size (m): small enough that a lantern side can skip what it does not face. */
var BLOCK = 6;

function fixedCasters(root, out) {
  if (root.userData.moves || !root.visible) return out;
  if (root.isMesh && root.layers.mask !== 1 << LAYER_NO_SHADOW) out.push(root);
  root.children.forEach(function (child) { fixedCasters(child, out); });
  return out;
}

/** Run once, after everything is built and the grab occluders are listed. */
export function mergeShadowCasters() {
  merge(sceneState.boatRoot);
  merge(worldState.stove.group);
  allInteractables().forEach(function (item) { if (!(item.tuning && item.tuning.floppy)) merge(item.group); });
}

function merge(root) {
  var blocks = {};
  root.updateMatrixWorld(true);
  var toRoot = root.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  var tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  fixedCasters(root, []).forEach(function (mesh) {
    m.multiplyMatrices(toRoot, mesh.matrixWorld);
    var pos = mesh.geometry.attributes.position, index = mesh.geometry.index;
    var count = index ? index.count : pos.count;
    for (var i = 0; i < count; i += 3) {
      for (var k = 0; k < 3; k++) {
        tri[k].fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(m);
      }
      var key = root !== sceneState.boatRoot ? "all" : ["x", "y", "z"].map(function (a) {
        return Math.floor((tri[0][a] + tri[1][a] + tri[2][a]) / 3 / BLOCK);
      }).join();
      var block = blocks[key] || (blocks[key] = []);
      tri.forEach(function (v) { block.push(v.x, v.y, v.z); });
    }
    // Still seen, and still in the way of a reaching hand; a shadow-only twin is done.
    if (mesh.layers.mask === 1 << LAYER_SHADOW_ONLY) mesh.layers.disableAll();
    else mesh.layers.set(LAYER_NO_SHADOW);
  });
  Object.keys(blocks).forEach(function (key) {
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(blocks[key], 3));
    var block = new THREE.Mesh(geo, sceneState.shadowDepthMat);
    block.name = "shadow block";
    block.layers.set(LAYER_SHADOW_ONLY);
    root.add(block);
  });
}
