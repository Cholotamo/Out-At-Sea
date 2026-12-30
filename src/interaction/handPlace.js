/**
 * @module interaction/handPlace
 * Where a hand has what it holds: the one place that knows. Two answers, the same but for a peek or a high rail:
 *
 * `handPlace(hold)` is where the hand really takes it: over the rail and not through it, and within an arm's reach, so that
 * the figure's shoulder and elbow need not do what no arm does. Ask this one.
 * `handAim(hold)` is where the player points it, straight along the look, as if there were no rail. Only for what is about
 * the pointing: which thing is meant, how fast the player moves the hand.
 *
 * Asking changes nothing. What is remembered of the way over the rail, `outboard` and `beyond` on the hold, is noted once
 * per substep (`noteOverRail()`).
 */

import { THREE } from "../lib/three.js";
import {
  CARRY_YAW_PAIR_LEAD,
  CONSTRAINED_DEPTH_MIN,
  CONSTRAINED_HAND_REACH_MAX,
  DEPTH_MIN,
  HAND_REACH_MAX,
  HIP_DRIFT_LAT,
  HIP_DRIFT_START,
  HIP_DRIFT_VERT
} from "../config/interaction.js";
import { PEEK as P } from "../config/peek.js";
import { player } from "../state/player.js";
import { CAP_HALF, insideBulwark, railTopNear } from "../world/hull.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { HAND_DAMP, HAND_SPRING } from "../physics/handPhysics.js";
import { slides } from "../physics/jointForces.js";
import { backToMark, cameraTiltQuat, eyePos, lookDir } from "../player/eyes.js";
import { manipulationLimits } from "./clutch.js";
import { activeHeld, holdMinDepth } from "./handHelpers.js";
import { heldUpBy, toMouth } from "./heldUp.js";

function clamp01(t) { return Math.max(0, Math.min(1, t)); }
function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }

/* ----- The aim ----- */

// The hand's aim, as if there were no rail: centre-ray depth
// target plus the hold's persistent offsets — lateral
// along camera-right (yaw only, so looking up/down never
// tilts the window plane) and vertical along world up —
// plus the active-hand drift: far away the item rides
// the centre ray (aiming stays honest), and as depth
// pulls in toward the close stop it eases toward the
// active hand's side and down to the hip (tighter for
// free props so close tools stay clearly framed). The
// drift and the clutch offsets share one allowed area
// (manipulationLimits): the hip position itself is
// always inside it, and a wipe can only use whatever
// room the drift has not already taken on that side.
// Hinged door and hatch keep the original 1.15m->0.55m
// ramp at half drift strength, so the angled pull does
// not drag them into their frames. Throw ignores all of
// this and launches pure camera direction, as before.
export function handDrift(hold) {
  hold = hold || activeHeld();
  if (!hold) return { lat: 0, vert: 0 };
  // Up before the eyes, not down at the hip. A mug goes there first, and on to the mouth (`toMouth()`).
  var up = hold.prop.tuning && hold.prop.tuning.heldUp;
  if (up && !up.mouth) return { lat: 0, vert: -hold.prop.tuning.heldUp.below * heldUpBy(hold) };
  // Two hands carry centred: no hip drift for a
  // pair, however close it is pulled in.
  if (hold.pairPartner) return { lat: 0, vert: 0 };
  if (hold.prop.tuning && hold.prop.tuning.takenInPlace) return { lat: 0, vert: 0 };
  // A drawer goes nowhere near the hip.
  if (hold.prop.kind === "constrained" && slides(hold.prop)) return { lat: 0, vert: 0 };
  if (hold.prop.kind === "constrained") {
    var ct = (1.15 - hold.depth) / (1.15 - CONSTRAINED_DEPTH_MIN);
    ct = Math.max(0, Math.min(1, ct));
    var cSmooth = ct * ct * (3 - 2 * ct);
    return {
      lat: hold.handBlend * 0.28 * cSmooth * 0.5,
      vert: -0.18 * cSmooth * 0.5
    };
  }
  var minD = up ? DEPTH_MIN : holdMinDepth(hold.prop);
  var t = (HIP_DRIFT_START - hold.depth) / Math.max(0.05, HIP_DRIFT_START - minD);
  t = Math.max(0, Math.min(1, t));
  var smooth = t * t * (3 - 2 * t);
  return {
    lat: hold.handBlend * HIP_DRIFT_LAT * smooth,
    vert: HIP_DRIFT_VERT * smooth
  };
}
export function handAim(hold) {
  hold = hold || activeHeld();
  if (!hold) return eyePos();
  var lim = manipulationLimits(hold);
  var effLat = Math.max(-lim.lat, Math.min(lim.lat,
    hold.offsetLat + lim.drift.lat));
  var effVert = Math.max(-lim.down, Math.min(lim.up,
    hold.offsetVert + lim.drift.vert));
  var off2 = effLat * effLat + effVert * effVert;
  var reachMax = hold.prop.kind === "constrained" ?
    CONSTRAINED_HAND_REACH_MAX : HAND_REACH_MAX;
  var allowed2 = reachMax * reachMax -
                 hold.depth * hold.depth;
  if (off2 > allowed2 && off2 > 0) {
    var offScale = Math.sqrt(Math.max(0, allowed2) / off2);
    effLat *= offScale;
    effVert *= offScale;
  }
  var tiltQ = cameraTiltQuat();
  var camRight = new THREE.Vector3(
    Math.cos(player.yaw), 0, -Math.sin(player.yaw)).applyQuaternion(tiltQ);
  var camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(tiltQ);
  var up = hold.prop.tuning && hold.prop.tuning.heldUp;
  // A mug only comes nearer than other small things to be at the mouth.
  var reach = up && up.mouth ? Math.max(DEPTH_MIN, hold.depth) : hold.depth, level = 0, away = player.yaw;
  if (hold.prop.kind === "constrained" && slides(hold.prop)) {
    // Pulled level. Along the look, down at a low drawer, the hand would mostly rise.
    reach = hold.reach;
    level = hold.depth - hold.tookDepth;
    away += hold.awayTurn;
  }
  var from = eyePos();
  if (hold.prop.kind === "constrained") {
    // Taking a drawer ends the lean over it. That must not move the hand, or the drawer; nor must the swing of the neck.
    from.add(backToMark(hold.eyesThen));
  }
  var target = from.addScaledVector(lookDir(), reach)
    .addScaledVector(new THREE.Vector3(-Math.sin(away), 0, -Math.cos(away)), level)
    .addScaledVector(camRight, effLat)
    .addScaledVector(camUp, effVert);
  toMouth(hold, target, camRight, camUp);
  // A pair's centre rides that target (centred, in
  // the manipulation area, at the shared depth);
  // each hand aims at its own grip offset from
  // the centre. The offset turns with the item —
  // with the rotate clutch's target while
  // rotating, so the hands walk around the crate
  // as it turns — never snapping it to a pose.
  if (hold.pairPartner && hold.pairCentreLocal) {
    var offset = hold.local.clone()
      .sub(hold.pairCentreLocal);
    if (hold.rotating || hold.rotateSettleUntil) {
      offset.applyQuaternion(hold.targetQuat);
    } else {
      var br = hold.prop.body.rotation();
      var bodyQuat = new THREE.Quaternion(br.x, br.y, br.z, br.w);
      if (hold.prop.kind === "free" && !hold.prop.grip &&
          hold.carryYaw && Math.abs(hold.carryYaw.err) > 1e-5) {
        var lead = Math.max(-CARRY_YAW_PAIR_LEAD,
          Math.min(CARRY_YAW_PAIR_LEAD, hold.carryYaw.err));
        bodyQuat.premultiply(new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), lead));
      }
      offset.applyQuaternion(bodyQuat);
    }
    target.add(offset);
  }
  return target;
}

/** Start a hold with the hand just where it took the thing, not on the middle of the view: what turns at a touch, like a
 * wheel, would else be off at once. `tuning.takenInPlace`; it then keeps clear of the hip too. */
export function aimAtPoint(hold, point) {
  var tilt = cameraTiltQuat(), look = lookDir(), to = point.clone().sub(eyePos());
  var right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).applyQuaternion(tilt);
  var up = new THREE.Vector3(0, 1, 0).applyQuaternion(tilt);
  to.applyMatrix3(new THREE.Matrix3().set(look.x, right.x, up.x, look.y, right.y, up.y, look.z, right.z, up.z).invert());
  hold.depth = hold.depthTarget = hold.depthSamples[0].d = to.x;
  hold.offsetLat = to.y;
  hold.offsetVert = to.z;
}

/* ----- The place ----- */

/** Where the hand really takes it, world. */
export function handPlace(hold) {
  var target = handAim(hold);
  if (hold.prop.kind === "free") overTheRail(hold, target);
  return target;
}
/** Has what is held come to that place, to within `slack` m? Walking, it trails the hand by as much as the spring gives,
 * and anywhere on that stretch it has; and leaning out, the rail may be what stops it. */
export function atHandPlace(hold, slack) {
  var grab = hold.local.clone().applyQuaternion(hold.prop.group.quaternion).add(hold.prop.group.position);
  var short = grab.clone().sub(besideRail(handPlace(hold), grab));
  var trail = boatLocalToWorldDir({ x: -player.vx, y: 0, z: -player.vz }).multiplyScalar(HAND_DAMP / HAND_SPRING);
  var along = clamp01(short.dot(trail) / (trail.lengthSq() || 1));
  return short.addScaledVector(trail, -along).length() <= slack;
}

/* ----- Over the rail ----- */

/** Once per substep, before the hand pulls: is it out over the rail (until it is back), and near enough to hang down
 * outside of it. Two hands on it agree. */
export function noteOverRail(hold) {
  var k = player.peek, leaning = k.by && k.rail;
  if (hold.prop.kind !== "free" || !leaning && !hold.outboard) return;
  var r = atRail(hold), arm = leaning && shoulderOf(hold);
  hold.outboard = insideBulwark(r.from.x, r.from.z) < 0;
  if (arm && leadOf(hold) === hold) {
    hold.beyond = Math.hypot(leastOut(hold, r) + insideBulwark(arm.x, arm.z), arm.y - r.top) < P.armReach + (hold.beyond ? 0.12 : 0.08);
  }
}
function leadOf(hold) { return hold.pairPartner && hold.handSide < 0 ? hold.pairPartner : hold; }
/** Boat-local: where the grip is now, the thing's middle and half size, the top of the rail there and how high the grip must be for it to clear that. */
function atRail(hold) {
  var body = hold.prop.body, t = body.translation(), q = body.rotation();
  var at = hold.local.clone().applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).add(new THREE.Vector3(t.x, t.y, t.z));
  var from = boatWorldToLocalPoint(at), half = hold.prop.pushHalf || { x: 0.1, y: 0.1, z: 0.1 }, top = railTopNear(from.x, from.z);
  return { from: from, middle: boatWorldToLocalPoint(t), half: half, top: top, clear: top + Math.max(0, at.y - t.y + half.y) + P.overClear };
}
/** How far out the grip must be for the thing to hang clear of the cap. */
function leastOut(hold, r) {
  var n = player.peek.rail;
  return CAP_HALF + 0.03 + Math.max(0, (r.from.x - r.middle.x) * n.x + (r.from.z - r.middle.z) * n.z + Math.min(r.half.x, r.half.z));
}
/**
 * Where a hand can take a held thing during a peek. Changes `target` (world). Never further
 * from the shoulder than an arm reaches, so the arm need not stretch: past the rail and down where that is near
 * enough, else above the cap. And the bulwark is in the way between the thing and a target on its other side: up
 * first, then across. Upright again it only sees to that way back over the rail: the hand itself is where it always is.
 */
function overTheRail(hold, target) {
  var k = player.peek;
  var held = player.figure && player.figure.pose.railBack > 0.02;
  if (!k.by && !hold.outboard && !held || !k.rail && !held) return;
  var to = boatWorldToLocalPoint(target), arm = shoulderOf(hold);
  if (!k.by || !k.rail) {
    // Standing against a high rail the body cannot follow the hands: what they hold stays nearer.
    if (held && arm && insideBulwark(to.x, to.z) <= CAP_HALF) reachable(to, arm, P.armReach + P.armSpare, 0);
    if (!hold.outboard) { target.copy(boatLocalToWorldPoint(to)); return; }
    arm = null;
  }
  var r = atRail(hold), from = r.from, middle = r.middle, half = r.half, top = r.top, clear = r.clear, lead = leadOf(hold);
  var was = hold.outboard, out = -insideBulwark(to.x, to.z);
  var most = (hold.pairPartner ? P.armsReach : P.armReach) + P.armSpare * (1 - smooth(k.by * 2));
  if (arm) {
    var n = k.rail;
    if (out > -CAP_HALF) {
      if (!lead.beyond) to.y = Math.max(to.y, clear);
      reachable(to, arm, most, lead.beyond ? 1 : 0);
      if (!lead.beyond) {
        // Up there it stays in front of the face.
        var eyes = -insideBulwark(player.x + k.x, player.z + k.z), wide = Math.max(half.x, half.z);
        var near = eyes + wide + P.faceClear + insideBulwark(to.x, to.z) - ((middle.x - from.x) * n.x + (middle.z - from.z) * n.z);
        if (near > 0) { to.x += n.x * near; to.z += n.z * near; reachable(to, arm, P.armReach + P.armSpare, 0); }
      }
      if (lead.beyond && (was || out > 0)) {
        var short = leastOut(hold, r) + insideBulwark(to.x, to.z);
        if (short > 0) { to.x += n.x * short; to.z += n.z * short; reachable(to, arm, most, -1); }
        // The arm goes over the edge of the cap, not through it: the hand no lower than the line past that.
        var a = -insideBulwark(arm.x, arm.z), past = -insideBulwark(to.x, to.z);
        if (a < CAP_HALF) to.y = Math.max(to.y, arm.y + (top + P.armOver - arm.y) * (past - a) / (CAP_HALF - a));
      }
      out = -insideBulwark(to.x, to.z);
    }
  }
  if (was !== out > 0 && to.y < clear || arm && !lead.beyond && out > -CAP_HALF && from.y < clear - 0.12) {
    // Straight up beside it first, and over by as much as it is up.
    var up = clamp01(1 - (clear - from.y) / 0.12);
    to.x = from.x + (to.x - from.x) * up;
    to.z = from.z + (to.z - from.z) * up;
    to.y = Math.max(to.y, clear + 0.04);
  }
  target.copy(boatLocalToWorldPoint(to));
}
/** Leaning out, a place wanted in the wood of the rail, or right beside it, by a thing on the inside of it at `at`:
 * as near to there as that wood lets it. World; changes `target`. */
function besideRail(target, at) {
  var k = player.peek;
  if (!k.by || !k.rail) return target;
  var to = boatWorldToLocalPoint(target), from = boatWorldToLocalPoint(at);
  var short = Math.min(insideBulwark(from.x, from.z), CAP_HALF + P.beside) - insideBulwark(to.x, to.z);
  if (short <= 0 || insideBulwark(to.x, to.z) < 0) return target;
  to.x -= k.rail.x * short; to.z -= k.rail.z * short;
  return target.copy(boatLocalToWorldPoint(to));
}
/** Boat-local, where the figure has the shoulder of the hand that holds this; null before there is one. */
function shoulderOf(hold) {
  var hand = player.figure && player.figure.hands.all.find(function (h) { return h.hold === hold; });
  if (!hand || !hand.shoulder.lengthSq()) return null;
  return boatWorldToLocalPoint(boatLocalToWorldPoint({ x: player.x, y: player.feetY, z: player.z }).add(hand.shoulder));
}
/** Bring `to` within `most` of the shoulder: straight in, or keeping its height (`way` 0) or its place (-1). */
function reachable(to, arm, most, way) {
  var x = to.x - arm.x, y = to.y - arm.y, z = to.z - arm.z, flat = Math.hypot(x, z), far = Math.hypot(flat, y);
  if (far <= most) return;
  if (way > 0) { x *= most / far; y *= most / far; z *= most / far; }
  else if (way < 0) y = Math.sign(y) * Math.sqrt(Math.max(0, most * most - flat * flat));
  else {
    y = Math.min(y, most * 0.95);
    var less = Math.min(1, Math.sqrt(most * most - y * y) / Math.max(1e-3, flat));
    x *= less; z *= less;
  }
  to.x = arm.x + x; to.y = arm.y + y; to.z = arm.z + z;
}
