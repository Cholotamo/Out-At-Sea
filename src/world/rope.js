/**
 * @module world/rope
 * Builds the rope (docs/rope-design.md): `worldState.rope`. Each segment is an ordinary free prop, so that either hand can take any of them;
 * `prop.whole` lists them all and `prop.beside` those next to it. `physics/rope.js` joints them together. What is seen is one flat-sided
 * skin over all of them, bent where they meet; the segments themselves only have an unseen shape for a tap to find.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y, LAYER_NO_SHADOW } from "../config/boat.js";
import { ROPE, ROPE_SPAWN } from "../config/rope.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { psxMaterial } from "../render/ps1Material.js";
import { SKIN_ROWS } from "../render/ropeSkin.js";
import { flingRope } from "../physics/rope.js";
import { registerProp } from "./props.js";

var UP = new THREE.Vector3(0, 1, 0);

/** Where the ends of the segments lie at first, one more than there are segments. */
function laidOut(step) {
  var S = ROPE_SPAWN, points = [], angle = 0;
  for (var i = 0; i <= ROPE.segments; i++) {
    var r = S.r0 + (S.r1 - S.r0) * i / ROPE.segments;
    points.push(new THREE.Vector3(S.x + r * Math.cos(angle), DECK_WORLD_Y + ROPE.r, S.z + r * Math.sin(angle)));
    angle += 2 * Math.asin(Math.min(1, step / 2 / r));
  }
  return points;
}

export function buildRope() {
  var R = ROPE, n = R.segments, step = R.length / n, half = step / 2;
  var mat = psxMaterial({ map: sceneState.textures.ropeTex }), unseen = new THREE.MeshBasicMaterial({ visible: false });
  var points = laidOut(step), segments = [], tap = new THREE.CylinderGeometry(R.tapR, R.tapR, step, 6);
  for (var i = 0; i < n; i++) {
    var g = new THREE.Group(), mesh = new THREE.Mesh(tap, unseen);
    mesh.layers.set(LAYER_NO_SHADOW);
    g.add(mesh);
    // Its own +y points back to the segment before it.
    var along = points[i].clone().sub(points[i + 1]), middle = points[i].clone().add(points[i + 1]).multiplyScalar(0.5);
    var prop = registerProp("rope " + (i + 1), g, middle, 0, R.mass / n, [mat], {
      material: "hemp", sound: "rope", sharedThump: true, noDragSound: true,
      group: "rope", staysInHand: true, handsApart: R.apart, oneSkin: true, passesPlayer: true, pushTier: "tiny",
      grabAt: new THREE.Vector3(),
      heldAngDamp: R.spin, restAngDamp: R.spin, pullLoad: R.hand.load, thrown: flingRope,
      boundRadius: half + 0.02, pushHalf: { x: R.r, y: half, z: R.r },
      colliders: [{ capsule: { r: R.r, hy: half - R.r }, at: { x: 0, y: 0, z: 0 }, massFrac: 1 }],
      colliderFriction: R.friction, colliderRestitution: 0,
      startsClose: true, lostAfter: Infinity     // lost only once all of it has sunk
    });
    prop.restLinDamp = R.damp;
    [prop.spawnQuat, prop.prevQuat, prop.currQuat, g.quaternion].forEach(function (q) { q.setFromUnitVectors(UP, along.normalize()); });
    prop.whole = segments;
    segments.push(prop);
  }
  segments.forEach(function (prop, i) { prop.beside = [segments[i - 1], segments[i + 1]].filter(Boolean); });
  worldState.rope = { segments: segments, half: half, hinges: [], hands: [], skin: buildSkin(mat, step) };
}

/** Six flat sides, a ring either side of where two segments meet and a lid at either end. Every facet has corners of its own, so that it stays flat. */
function buildSkin(mat, step) {
  var n = SKIN_ROWS, k = ROPE.sides, uv = [], v0 = 0;
  for (var i = 0; i < n; i++) {
    var long = i % 2 ? 2 * ROPE.round : step - (i && i < n - 1 ? 2 : 1) * ROPE.round, v1 = v0 + long / (2 * Math.PI * ROPE.seenR);
    for (var s = 0; s < k; s++) {
      var u0 = s / k, u1 = (s + 1) / k;
      uv.push(u0, v0, u0, v1, u1, v1, u0, v0, u1, v1, u1, v0);
    }
    v0 = v1;
  }
  for (i = 0; i < 2 * k; i++) uv.push(0, 0, 0.5, 0.5, 1, 0);
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(uv.length / 2 * 3), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(uv.length / 2 * 3), 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.boundingSphere = new THREE.Sphere();
  var mesh = new THREE.Mesh(geo, mat);
  mesh.name = "rope";
  sceneState.scene.add(mesh);
  return mesh;
}
