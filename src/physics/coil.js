/**
 * @module physics/coil
 * A rope is loose, its segments, or coiled up, one floppy prop (`world/coil.js`); only the one of the two that it is now is among `worldState.props`. A tap on it in the hand makes
 * it the other, and thrown it goes out loose with one end kept (docs/rope-design.md, The coil). At once as far as the physics goes, past whatever is in the way; what is seen of it takes a moment (`render/ropeRoll.js`).
 * Whatever is in the hand, hold and all, is then in the same place in the same hand. With an end tied it is not to be coiled.
 */

import { THREE } from "../lib/three.js";
import { eyePos } from "../player/eyes.js";
import { heldGrabWorld } from "../interaction/handHelpers.js";
import { clampDepth, holdForProp, holdList } from "../interaction/holds.js";
import { grabProp, releaseGrab } from "../interaction/grab.js";
import { handState } from "../state/hands.js";
import { boatState } from "../state/boat.js";
import { GROUPS_SIGHT, physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { tell } from "../state/events.js";
import { boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { leaveSea } from "./floating.js";
import { partsOf, setMotion, setPose } from "./floppy.js";
import { pointOn } from "./pieces.js";
import { respawnProp, snapshotProp } from "./world.js";

function propsOf(rope, coiled) { return coiled ? [rope.coil] : rope.segments; }

/** Makes it the coil or the loose rope, wherever that is; the other is out of the world. */
export function putInPlay(rope, coiled) {
  var props = worldState.props;
  rope.coiled = coiled;
  rope.roll = null;
  propsOf(rope, !coiled).forEach(function (prop) {
    if (props.indexOf(prop) >= 0) props.splice(props.indexOf(prop), 1);
    boatState.propPrevDeckVy.delete(prop);
    partsOf(prop).forEach(function (part) { part.body.setEnabled(false); });
    prop.group.visible = false;
  });
  propsOf(rope, coiled).forEach(function (prop) {
    if (props.indexOf(prop) < 0) props.push(prop);
    partsOf(prop).forEach(function (part) { part.body.setEnabled(true); part.body.enableCcd(false); part.ccdEnabled = false; });
    prop.group.visible = true;
    prop.sleepTimer = 0;
    prop.hasPreVel = prop.releaseGrace = false;
    leaveSea(prop);
  });
}

/** What the new hold takes over, so that the hand stays as it is. */
function keepHand(from, to) {
  to.depth = from.depth;
  to.depthTarget = clampDepth(from.depthTarget, to.prop);
  to.depthSamples = [{ t: performance.now(), d: to.depthTarget, src: "grab" }];
  ["handBlend", "offsetLat", "offsetVert", "clutchMode", "outboard", "beyond"].forEach(function (k) { to[k] = from[k]; });
}
function takeAt(prop, point, from) {
  var took = grabProp({ prop: prop, point: point, dist: point.distanceTo(eyePos()) }, from.mode, from.handSide);
  if (took) keepHand(from, took);
  return took;
}

function isTiedAnywhere(rope) { return rope.segments.some(function (seg) { return seg.tiedTo; }); }
/** What a tap on it in a hand does. While it still runs in or out it is for the rope too, and does nothing: as a tap on nothing, the next one would make it a double tap, that lets go. */
export var TAP_ROPE = {
  ready: function (rope) { return !!rope.roll || rope.coiled || !isTiedAnywhere(rope); },
  run: function (rope, hold) { if (!rope.roll) (rope.coiled ? loosen : coilUp)(rope, hold); }
};

/** All of it into that hand; another hand on it lets go. */
function coilUp(rope, hold) {
  var coil = rope.coil, at = heldGrabWorld(hold), seg = hold.prop, v = boatPointVelocityWorld(at), active = handState.activeHand;
  var ends = rope.segments.map(function (s) { return boatWorldToLocalPoint(pointOn(s, rope.half)); });
  ends.push(boatWorldToLocalPoint(pointOn(rope.segments[rope.segments.length - 1], -rope.half)));
  holdList().forEach(function (h) { if (h.prop.whole === seg.whole) releaseGrab(false, h); });
  putInPlay(rope, true);
  // It hangs from the hand with its face to the player; with too little room below, it is held out towards them instead, where nothing is in its way.
  var long = 2 * (rope.spec.coil.r + rope.spec.coil.thick / 2), to = eyePos().sub(at).setY(0);
  if (to.length() < 0.05) to.set(0, 0, 1);
  to.normalize();
  var below = physicsState.world.castRay(new globalThis.RAPIER.Ray(at, { x: 0, y: -1, z: 0 }), long, true, undefined, GROUPS_SIGHT), steep = below ? Math.max(0, below.timeOfImpact - 0.08) / long : 1;
  var x = new THREE.Vector3(0, -steep, 0).addScaledVector(to, Math.sqrt(1 - steep * steep)), z = new THREE.Vector3(0, 1, 0).cross(to), y = new THREE.Vector3().crossVectors(z, x);
  var turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  setPose(coil, at.clone().addScaledVector(x, rope.spec.coil.r), turn);
  setMotion(coil, v, boatState.angVel);
  snapshotProp(coil, true);
  takeAt(coil, at, hold);
  handState.activeHand = active === hold.handSide || !handState.hands[active] ? hold.handSide : active;
  rope.roll = { into: true, since: performance.now(), time: rope.spec.coil.time, ends: ends, from: (rope.segments.indexOf(seg) + 0.5) * 2 * rope.half - hold.local.y, hand: boatWorldToLocalPoint(at) };
}

/** Its first end into the hand, the rest of it in folds right there, which fall open. `cast`, m/s: or thrown out that way, the far end that fast and the rest less the nearer it is to the hand, so that it stretches out. */
export function loosen(rope, hold, cast) {
  var at = heldGrabWorld(hold), coil = rope.coil, mid = new THREE.Vector3().copy(coil.pieces[1].body.translation()), v = boatPointVelocityWorld(at), active = handState.activeHand;
  releaseGrab(false, hold);
  putInPlay(rope, false);
  coil.group.visible = true;   // until it has run out
  var way = mid.sub(at);
  if (way.length() < 0.05) way.set(0, -1, 0);
  way.normalize();
  var aside = new THREE.Vector3(1, 0, 0).addScaledVector(way, -way.x);
  if (aside.length() < 0.1) aside.set(0, 0, 1).addScaledVector(way, -way.z);
  aside.normalize();
  var n = rope.segments.length, C = rope.spec.coil, ahead = cast && cast.clone().normalize();
  // How fast the joint after so many segments goes.
  function goes(i) { return new THREE.Vector3().copy(v).addScaledVector(cast || aside, cast ? Math.pow(i / n, C.cast.grows) : 0); }
  if (ahead) { way.addScaledVector(ahead, -way.dot(ahead)); if (way.length() < 0.1) way.set(0, -1, 0).addScaledVector(ahead, ahead.y); way.normalize(); }
  var end = at.clone().addScaledVector(way, -rope.half), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  rope.segments.forEach(function (seg, i) {
    dir.copy(way).multiplyScalar(i % 2 ? -1 : 1);
    if (i) dir.addScaledVector(aside.applyAxisAngle(way, 2.4), 0.2).normalize();   // each fold opens another way, or they would all lie in one line; and none further ahead, or the last would begin inside a wall
    var body = seg.body, middle = end.clone().addScaledVector(dir, rope.half), q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().negate());
    body.setTranslation(middle, true);
    body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    var from = goes(i), to = goes(i + 1), turns = new THREE.Vector3().crossVectors(dir, to.clone().sub(from)).divideScalar(2 * rope.half);
    body.setLinvel(from.lerp(to, 0.5), true);
    body.setAngvel(turns, true);
    snapshotProp(seg, true);
    end.addScaledVector(dir, 2 * rope.half);
  });
  takeAt(rope.segments[0], at, hold);
  handState.activeHand = active === hold.handSide || !handState.hands[active] ? hold.handSide : active;
  rope.roll = { into: false, since: performance.now(), from: rope.half, time: cast ? C.cast.time : C.time };
}

/** `comesBack` of both: it comes back coiled or loose, whichever it is to start as. True if that is all there is to do for `prop`. */
export function ropeComesBack(rope, prop) {
  var coiled = !!rope.coil && !!rope.spec.startsCoiled, its = propsOf(rope, coiled).indexOf(prop) >= 0, swaps = rope.coil && rope.coiled !== coiled;
  if (swaps) {
    propsOf(rope, rope.coiled).forEach(function (p) {
      tell("respawn", { prop: p });
      if (holdForProp(p)) releaseGrab(false, holdForProp(p), true);
    });
    putInPlay(rope, coiled);
  }
  rope.roll = null;
  if (!its && swaps) respawnProp(propsOf(rope, coiled)[0]);
  return !its;
}
