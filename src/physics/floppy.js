/**
 * @module physics/floppy
 * Floppy objects: a row of rigid pieces on springy hinges under one smooth
 * skin. Code that moves bodies goes over `partsOf(prop)`: the pieces of a floppy
 * object, or the prop itself, which has the same fields. `prop.body` is the
 * piece in the hand, and the middle one the rest of the time.
 *
 * Weight, limpness and colour can change while running: the colliders' mass (with `prop.mass`), each hinge's
 * `configureMotorPosition` and `cueMats[0]`.
 */

import { THREE } from "../lib/three.js";
import { physicsState } from "../state/physics.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";

export function partsOf(prop) {
  return prop.pieces || [prop];
}

/** One piece per entry of `tuning.floppy.at` (x along the row), `create(x)` making its body. */
export function createPieces(prop, create) {
  var floppy = prop.tuning.floppy;
  prop.pieces = floppy.at.map(function (x) {
    return { body: create(x), x: x, ccdEnabled: false,
      prevPos: new THREE.Vector3(), currPos: new THREE.Vector3(),
      prevQuat: new THREE.Quaternion(), currQuat: new THREE.Quaternion() };
  });
  leadWith(prop, middlePiece(prop));
}
/** Hinge neighbours together, once their colliders have given them mass. */
export function hingePieces(prop) {
  var RAPIER = globalThis.RAPIER, floppy = prop.tuning.floppy;
  prop.hinges = prop.pieces.slice(1).map(function (b, i) {
    var a = prop.pieces[i], half = (b.x - a.x) / 2;
    var hinge = physicsState.world.createImpulseJoint(RAPIER.JointData.revolute(
      { x: half, y: 0, z: 0 }, { x: -half, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), a.body, b.body, true);
    hinge.setContactsEnabled(false);
    hinge.setLimits(-floppy.maxBend, floppy.maxBend);
    hinge.configureMotorPosition(0, floppy.stiffness, floppy.damping);
    return hinge;
  });
}

function middlePiece(prop) {
  return prop.pieces[(prop.pieces.length - 1) / 2];
}
// The prop's own body and pose are those of its leading piece.
function leadWith(prop, piece) {
  prop.body = piece.body;
  prop.prevPos = piece.prevPos; prop.currPos = piece.currPos;
  prop.prevQuat = piece.prevQuat; prop.currQuat = piece.currQuat;
}
/** The hand takes the piece nearest the tapped point. */
export function leadWithNearest(prop, point) {
  if (!prop.pieces) return;
  var best = null, bestD = Infinity;
  prop.pieces.forEach(function (piece) {
    var t = piece.body.translation();
    var d = Math.hypot(t.x - point.x, t.y - point.y, t.z - point.z);
    if (d < bestD) { bestD = d; best = piece; }
  });
  leadWith(prop, best);
}
/** Or the one at whichever end is nearer. */
export function leadWithEnd(prop, point) {
  var ends = [prop.pieces[0], prop.pieces[prop.pieces.length - 1]];
  function far(piece) { return new THREE.Vector3().copy(piece.body.translation()).distanceTo(point); }
  leadWith(prop, far(ends[0]) <= far(ends[1]) ? ends[0] : ends[1]);
}
/** Which of its pieces that is, of those its body belongs to now. */
export function leadingPiece(prop) { return prop.pieces.find(function (piece) { return piece.body === prop.body; }); }
export function leadWithMiddle(prop) {
  if (prop.pieces) leadWith(prop, middlePiece(prop));
}

/** Move all parts as one: velocity `v` at the leading body, spinning at `w`. */
export function setMotion(prop, v, w) {
  var c = prop.body.translation();
  partsOf(prop).forEach(function (part) {
    var t = part.body.translation(), x = t.x - c.x, y = t.y - c.y, z = t.z - c.z;
    part.body.setLinvel({ x: v.x + w.y * z - w.z * y, y: v.y + w.z * x - w.x * z,
      z: v.z + w.x * y - w.y * x }, true);
    part.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
  });
}
/**
 * The boat may stop a floppy object but never throw it back: take out whatever
 * speed a hit along `dir` added away from the surface. Its pieces keep their
 * motion against each other, so it still flops and tumbles.
 */
export function absorbRebound(prop, dir) {
  var pieces = prop.pieces, before = 0, after = 0;
  pieces.forEach(function (piece) {
    var v = piece.body.linvel(), b = boatPointVelocityWorld(piece.body.translation());
    before += (piece.preRelVx * dir.x + piece.preRelVy * dir.y + piece.preRelVz * dir.z) / pieces.length;
    after += ((v.x - b.x) * dir.x + (v.y - b.y) * dir.y + (v.z - b.z) * dir.z) / pieces.length;
  });
  var away = after > before ? 1 : -1;   // `dir` may point either way through the surface
  var excess = after * away - Math.max(0, before * away);
  if (excess <= 0) return;
  pieces.forEach(function (piece) {
    var v = piece.body.linvel(), k = excess * away;
    piece.body.setLinvel({ x: v.x - dir.x * k, y: v.y - dir.y * k, z: v.z - dir.z * k }, true);
  });
}
/** Lay the pieces out flat with the middle one at a pose. */
export function setPose(prop, pos, quat) {
  partsOf(prop).forEach(function (part) {
    var p = new THREE.Vector3(part.x || 0, 0, 0).applyQuaternion(quat).add(pos);
    part.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    part.body.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
  });
}

/* ================= Skin ================= */

/** Bend `mesh`, modelled flat along x, with the pieces from now on. */
export function attachSkin(prop, mesh) {
  var rest = mesh.geometry.attributes.position.array.slice();
  mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), prop.boundRadius * 2);
  prop.skin = { mesh: mesh, rest: rest };
}
var _inv = new THREE.Quaternion(), _p = new THREE.Vector3(), _v = new THREE.Vector3();
/** Shape the skin to the pieces, `alpha` of the way through a step; after the group has moved. */
export function syncSkin(prop, alpha) {
  if (!prop.skin) return;
  var pieces = prop.pieces, blend = prop.tuning.floppy.blend;
  var rest = prop.skin.rest, attr = prop.skin.mesh.geometry.attributes.position, out = attr.array;
  _inv.copy(prop.group.quaternion).invert();
  var mats = pieces.map(function (piece) {
    _p.lerpVectors(piece.prevPos, piece.currPos, alpha).sub(prop.group.position).applyQuaternion(_inv);
    var q = new THREE.Quaternion().copy(piece.prevQuat).slerp(piece.currQuat, alpha).premultiply(_inv);
    return { q: q, p: _p.clone() };
  });
  for (var i = 0; i < rest.length; i += 3) {
    var x = rest[i], k = 0;
    while (k < pieces.length - 2 && x > (pieces[k].x + pieces[k + 1].x) / 2 + blend) k++;
    var s = THREE.MathUtils.smoothstep(x - (pieces[k].x + pieces[k + 1].x) / 2, -blend, blend);
    out[i] = out[i + 1] = out[i + 2] = 0;
    for (var n = 0; n < 2; n++) {
      var w = n ? s : 1 - s;
      if (!w) continue;
      _v.set(x - pieces[k + n].x, rest[i + 1], rest[i + 2]).applyQuaternion(mats[k + n].q).add(mats[k + n].p);
      out[i] += _v.x * w; out[i + 1] += _v.y * w; out[i + 2] += _v.z * w;
    }
  }
  attr.needsUpdate = true;
  prop.skin.mesh.geometry.computeVertexNormals();
}
