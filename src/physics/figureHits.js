/**
 * @module physics/figureHits
 * What a blow does to the figure while it is up: the part that was hit goes loose and
 * jerks the way it was pushed, and it looks towards where that came from. Whether it
 * keeps its feet is up to its weight and its steps (figureSteps.js); past saving, it
 * falls here: legs folding, hands reaching for the deck, then limp.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_BRACE, FIGURE_FALL, FIGURE_HIT } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatLocalToWorldDir, boatPointVelocityWorld, boatWorldToLocalDir } from "./boatPhysics.js";
import { floorBelow, goLimp } from "./figureBalance.js";
import { bodyTurn, facingOf, pointLimb } from "./figureMotion.js";

var UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
var _q = new THREE.Quaternion(), _body = new THREE.Quaternion(), _back = new THREE.Quaternion();
var _v = new THREE.Vector3(), _axis = new THREE.Vector3(), _dir = new THREE.Vector3();

export function newHits() {
  // `loose`: how far each limb's joint has let go, 0..1. `size`: of the blow so far, 0..1, and `where`
  // it landed. `look`: s left of looking towards `from` (boat-local).
  return { loose: {}, held: 0, size: 0, done: 0, where: null, push: new THREE.Vector3(), twist: 0,
    look: 0, from: new THREE.Vector3() };
}

/**
 * Where a hit lands: a bucket is as wide as a body and brushes whatever sticks out first, so
 * go by how high and how far to its side the thing is. Returns [where, "left " or "right "].
 */
export function struck(figure, prop, at) {
  if (!figure.braced) return limbSpot(prop, at);   // lying down there is no such thing as how high
  var hips = figure.byName.pelvis.body.translation(), high = at.y - hips.y;
  _v.set(at.x - hips.x, 0, at.z - hips.z).applyQuaternion(_q.copy(figure.motion.facing).invert());
  var side = prop.limb.side ? prop.limb.name.replace(prop.limb.kind, "") : _v.x < 0 ? "left " : "right ";
  if (/arm/.test(prop.limb.kind) && Math.abs(_v.x) > FIGURE_HIT.aside) return ["arm", side];
  return [high > FIGURE_HIT.high ? "head" : high > FIGURE_HIT.middle ? "chest" : high > FIGURE_HIT.low ? "belly" : "leg", side];
}

/** The same by the limb it is, with `at` near it. */
export function limbSpot(prop, at) {
  var kind = prop.limb.kind, c = prop.body.translation();
  _v.set(at.x - c.x, at.y - c.y, at.z - c.z).applyQuaternion(bodyTurn(prop, _q).invert());
  if (kind === "chest") return [_v.y < -0.06 ? "belly" : "chest", "right "];
  return [kind === "pelvis" ? "belly" : kind === "head" ? kind : /arm/.test(kind) ? "arm" : "leg", prop.limb.side < 0 ? "left " : "right "];
}

/** Which joints let go, and how each limb is jerked: `tip` along with the push at its top, in rad/s. */
function reaction(kind, side) {
  var H = FIGURE_HIT;
  if (kind === "head") return { loose: { head: 1, chest: 0.2 }, tip: { head: H.snap, chest: H.snap * 0.2 } };
  if (kind === "chest") return { loose: { chest: 0.6, head: 0.6, "right upper arm": 0.5, "left upper arm": 0.5 }, tip: { chest: H.rock } };
  if (kind === "belly") return { loose: { chest: 0.9, head: 0.5, pelvis: 0.4 }, tip: { chest: -H.fold, head: -H.fold * 0.6 } };
  var loose = {};
  if (kind === "arm") {
    loose[side + "upper arm"] = loose[side + "forearm"] = 1;
    loose.chest = 0.6;
  } else {
    loose[side + "thigh"] = 0.7; loose[side + "shin"] = 1; loose[side + "foot"] = 0.6;
  }
  return { loose: loose, tip: {} };
}

/**
 * A blow from a loose object on one of its limbs. `blow` is what has added up so far, in
 * N·s; (vx, vz) how the object came at it.
 */
export function feelHit(figure, spot, blow, vx, vz, at) {
  var H = FIGURE_HIT, hit = figure.hits, size = Math.min(1, blow / H.full);
  if (blow < H.felt || size <= hit.size) return;
  if (!hit.size) {
    hit.where = spot;
    hit.done = 0;
    hit.push.set(vx, 0, vz);
    if (hit.push.length() < 0.5) hit.push.set(0, 0, 0); else hit.push.normalize();
    // Off its middle, it is spun round as well.
    var c = figure.byName.chest.body.translation();
    hit.twist = Math.max(-1, Math.min(1, ((at.z - c.z) * hit.push.x - (at.x - c.x) * hit.push.z) / 0.2));
  }
  hit.size = size;
  hit.held = H.hold;
  if (blow > H.look && hit.push.x + hit.push.z) {
    hit.look = H.lookTime;
    boatWorldToLocalDir(_v.copy(hit.push).negate(), hit.from);
  }
}

/** How far a limb's joint still holds, 1 down to 0. */
export function firmness(figure, name) { return 1 - (figure.hits.loose[name] || 0); }

/** One step of it: jerk what was hit, tighten up again, and look round. */
export function stepHits(figure) {
  var H = FIGURE_HIT, hit = figure.hits;
  if (hit.size) {
    var kind = hit.where[0], way = reaction(kind, hit.where[1]), more = hit.size - hit.done;
    // Never tight: even a tap gives a little.
    for (var name in way.loose) hit.loose[name] = Math.max(hit.loose[name] || 0, way.loose[name] * H.loose * Math.sqrt(hit.size));
    if (more > 0) {
      _axis.crossVectors(UP, hit.push);
      for (var limb in way.tip) jerk(figure.byName[limb], _axis, way.tip[limb] * more);
      if (kind !== "belly" && kind !== "leg") jerk(figure.byName.chest, UP, H.spin * hit.twist * more);
      hit.done = hit.size;
    }
    hit.held -= PHYS_DT;
    if (hit.held <= 0) hit.size = 0;
  } else {
    for (var loose in hit.loose) hit.loose[loose] = Math.max(0, hit.loose[loose] - PHYS_DT / H.tighten);
  }
  if (hit.look > 0) {
    hit.look -= PHYS_DT;
    if (hit.look < H.lookTime - H.notice) {
      var off = Math.atan2(-hit.from.x, -hit.from.z) - facingOf(figure);
      figure.lookOff = Math.atan2(Math.sin(off), Math.cos(off));
    }
  }
}
function jerk(prop, axis, speed) {
  var v = prop.body.angvel();
  prop.body.setAngvel({ x: v.x + axis.x * speed, y: v.y + axis.y * speed, z: v.z + axis.z * speed }, true);
}

/** Past saving: it goes down towards (x, z), and its hands go out to the deck. */
export function startFall(figure, x, z) {
  goLimp(figure);
  figure.fall = { t: 0, down: 0, way: new THREE.Vector3(x, 0, z).normalize() };
  figure.brace = 1;
}

export function stepFall(figure) {
  var F = FIGURE_FALL, fall = figure.fall, chest = figure.byName.chest, pelvis = figure.byName.pelvis;
  var c = chest.body.translation(), v = chest.body.linvel(), deck = boatPointVelocityWorld(c), turns = figure.motion.turns;
  fall.t += PHYS_DT;
  if (floorBelow(c, F.low) < Infinity) fall.down += PHYS_DT;
  if (pelvis.inWater || fall.t > F.longest || fall.down > F.catching) { goLimp(figure, FIGURE_BRACE.daze); return; }
  figure.sure = Math.min(1, fall.t / F.notice);
  _v.set(v.x - deck.x, 0, v.z - deck.z);
  if (_v.length() > 0.4) fall.way.lerp(_v.normalize(), PHYS_DT / 0.1).normalize();

  bodyTurn(pelvis, turns.pelvis);
  bodyTurn(chest, _body);
  _back.copy(_body).invert();
  // Which way that is for its own body: ahead is -z.
  _dir.copy(fall.way).applyQuaternion(_back);
  var ahead = Math.max(-1, Math.min(1, -_dir.z));
  turns.chest.copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, -0.2 + 0.2 * ahead));
  turns.head.copy(_body).multiply(_q.setFromAxisAngle(X, 0.45 * ahead));   // face or skull off the deck
  ["right ", "left "].forEach(function (side) {
    var s = side === "right " ? 1 : -1;
    // Out along the fall and down; an arm does not go through its own body or far behind it.
    _v.copy(fall.way).multiplyScalar(1.1).addScaledVector(UP, -1).applyQuaternion(_back);
    _v.x = Math.max(-0.25, _v.x * s + 0.35) * s;
    _v.y = Math.min(_v.y, _v.z > 0 ? -_v.z / 0.8 : 0.3);
    pointLimb(turns, side + "upper arm", side + "forearm", _v.applyQuaternion(_body), F.elbow, _body);
    // Forwards it pitches over its toes rather than sitting down.
    figure.hits.loose[side + "thigh"] = figure.hits.loose[side + "shin"] = F.legs - (F.legs - F.stiff) * Math.max(0, ahead);
    figure.hits.loose[side + "foot"] = 0.95;
    turns[side + "thigh"].copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, 0.45 - 0.45 * ahead));
    turns[side + "shin"].copy(turns[side + "thigh"]).multiply(_q.setFromAxisAngle(X, -0.8 + 0.3 * ahead));
    turns[side + "foot"].copy(turns[side + "shin"]);
  });
  figure.hits.loose.chest = 0.5;
}
