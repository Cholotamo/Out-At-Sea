/**
 * @module world/sink
 * The galley's tap over the sink, and the lever beside it, a hinged fixture. Sizes and feel are in `config/water.js`; the
 * sink's own metal is part of the counter (`config/furniture.js`); running is `physics/water.js`, the stream `render/water.js`.
 */

import { THREE } from "../lib/three.js";
import { boatLocalToWorldPoint } from "../physics/boatPhysics.js";
import { addStream } from "../physics/streams.js";
import { COUNTER_TOP_Y, SINK } from "../config/furniture.js";
import { LEVER, TAP } from "../config/water.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { flatGeo, std } from "../render/ps1Material.js";
import { mergeGeos, part } from "./buildHelpers.js";
import { defineConstrained } from "./interactables.js";

function at(geo, x, y, z) { return [geo, new THREE.Matrix4().makeTranslation(x, y, z)]; }
function rod(r, h, x, y, z) { return at(new THREE.CylinderGeometry(r, r, h, 8), x, y, z); }

function buildTap() {
  var T = TAP, y = COUNTER_TOP_Y, b = T.bend, m = T.mouth, points = [];
  [[T.x, y], [T.x, T.top - b], [T.x + b * 0.3, T.top - b * 0.3], [T.x + b, T.top], [m.x - b, T.top], [m.x - b * 0.3, T.top - b * 0.3], [m.x, T.top - b], [m.x, m.y]]
    .forEach(function (p) { points.push(new THREE.Vector3(p[0], p[1], T.z)); });
  var path = new THREE.CurvePath();
  for (var i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
  part(sceneState.boatWorldParts, mergeGeos([
    [new THREE.TubeGeometry(path, 26, T.r, 7), new THREE.Matrix4()],
    rod(T.r + 0.004, 0.022, m.x, m.y + 0.008, T.z), rod(0.024, 0.014, T.x, y + 0.007, T.z),
    // What the lever stands on, and the pipe between the two.
    rod(0.022, 0.014, LEVER.x, y + 0.007, LEVER.z), rod(0.013, LEVER.y - y, LEVER.x, (y + LEVER.y) / 2, LEVER.z),
    at(new THREE.BoxGeometry(0.016, 0.016, LEVER.z - T.z), T.x, y + 0.02, (T.z + LEVER.z) / 2)
  ]), sceneState.materials.brassMat, 0, 0, 0);
  // A bright edge round the hole.
  var S = SINK, w = 0.016, h = 0.012, mx = (S.x0 + S.x1) / 2, long = S.z1 - S.z0 + w, wide = S.x1 - S.x0 + w;
  part(sceneState.boatWorldParts, mergeGeos([
    at(new THREE.BoxGeometry(w, h, long), S.x0, y, T.z), at(new THREE.BoxGeometry(w, h, long), S.x1, y, T.z),
    at(new THREE.BoxGeometry(wide, h, w), mx, y, S.z0), at(new THREE.BoxGeometry(wide, h, w), mx, y, S.z1)
  ]), std(0xc3cccb), 0, 0, 0);
  // The drain.
  var drain = part(sceneState.boatWorldParts, flatGeo(new THREE.CircleGeometry(0.026, 10)), sceneState.materials.blackMat,
    (SINK.x0 + SINK.x1) / 2, y - SINK.deep + 0.002, T.z);
  drain.rotation.x = -Math.PI / 2;
}

function buildLever() {
  var L = LEVER, g = new THREE.Group(), brass = std(0xb08a45);
  part(g, mergeGeos([[new THREE.CylinderGeometry(0.016, 0.016, 0.034, 8), new THREE.Matrix4().makeRotationX(Math.PI / 2)],
    at(new THREE.BoxGeometry(0.013, L.arm, 0.018), 0, L.arm / 2, 0)]), brass, 0, 0, 0);
  part(g, flatGeo(new THREE.SphereGeometry(0.019, 8, 6)), brass, 0, L.arm, 0);
  // Unseen, but a finger beside so thin a thing still means it.
  part(g, new THREE.BoxGeometry(0.05, L.arm + 0.05, 0.055), brass, 0, L.arm / 2 + 0.01, 0).visible = false;
  return defineConstrained("tap lever", "lever", g, {
    mass: L.mass,
    axis: new THREE.Vector3(0, 0, -1),        // over towards the cabin
    anchor: new THREE.Vector3(L.x, L.y, L.z),
    limits: [0, L.turn], snap: L.snap,
    jointFriction: L.friction, jointDamping: L.damping,
    hand: L.hand,
    colliderSpecs: [
      { half: { x: 0.008, y: L.arm / 2, z: 0.01 }, at: { x: 0, y: L.arm / 2, z: 0 }, massFrac: 0.6 },
      { half: { x: 0.016, y: 0.016, z: 0.016 }, at: { x: 0, y: L.arm, z: 0 }, massFrac: 0.4 }
    ],
    tuning: { handForceMul: 1, torqueMul: 0.2, gravityComp: 0, walkLoad: 0, takenInPlace: true,
      grabAt: new THREE.Vector3(0, L.arm, 0),
      releaseLinCap: 11.5, releaseAngCap: 12, throwForce: 20, throwEdge: L.arm },
    cueMats: [brass],
    restAngDamp: 0, heldAngDamp: 0
  });
}

export function buildSink() {
  buildTap();
  worldState.tap = Object.assign(addStream({ r: TAP.stream, at: function () { return boatLocalToWorldPoint({ x: TAP.mouth.x, y: TAP.mouth.y - 0.005, z: TAP.z }); } }),
    { lever: buildLever(), into: null });
}
