/**
 * @module player/sit
 * Sitting down on the chair, being seated and standing up (docs/sitting-design.md). One motion that can turn round
 * anywhere: `by` is how far down it is meant to be, and the eyes follow it on a spring, so that no change of mind jumps.
 *
 * `player.sit`: `phase` is "" (not at all), "down", "seated", "up", or "clear" (up again, but still over the chair, which
 * is then not in the way). `low` 0..1 is how seated the body really is; `x`, `y`, `z` where that puts the eyes from
 * upright (boat-local, in peekWorld()); `face` which way the seat has the body face, as a view's yaw on the boat; `chair` the prop; `want` where the hands and legs move it (physics/seat.js),
 * or null when nothing does.
 */

import { THREE } from "../lib/three.js";
import { EYE, RADIUS } from "../config/boat.js";
import { CHAIR } from "../config/furniture.js";
import { SIT as P } from "../config/sit.js";
import { boatState } from "../state/boat.js";
import { handState } from "../state/hands.js";
import { player } from "../state/player.js";
import { notifyPropImpact } from "../audio/impacts.js";
import { clampDepth, heldGrabWorld, holdForProp, holdList } from "../interaction/handHelpers.js";
import { releaseGrab } from "../interaction/grab.js";
import { eyePos } from "./eyes.js";
import { playerPropContact } from "../physics/bodyPush.js";
import { boatLocalToWorldDir } from "../physics/boatPhysics.js";
import { isDragged } from "../physics/dragHold.js";
import { magnetReach } from "../physics/magnets.js";
import { fixedAt, fromSeat, planSeat, seatHeight, seatPose, weighSeat } from "../physics/seat.js";
import { restCollisionGroups } from "../physics/world.js";

var UP = new THREE.Vector3(0, 1, 0);
function clamp01(t) { return Math.max(0, Math.min(1, t)); }
function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

/** The chair while it is sat on, being sat down on or got up from: no hand can take it. */
export function sittingOn() {
  var s = player.sit;
  return s.phase && s.phase !== "clear" ? s.chair : null;
}
/** The player's collision radius: less when seated, with the legs under the table. */
export function bodyRadius() { return RADIUS - (RADIUS - P.radius) * player.sit.low; }
/** Getting up, the first steps are slow. */
export function sitWalkFactor() {
  return player.sit.phase === "up" ? 0.1 + 0.9 * smooth((1 - player.sit.by) * 1.4) : 1;
}

/** Would a tap on this held chair do anything? */
export function canSit(hold) {
  var s = player.sit, prop = hold.prop;
  if (s.phase && s.phase !== "clear" || magnetReach(prop)) return false;
  if (seatPose(prop).tilt > (isDragged(hold) ? 0.3 : 1.2)) return false;
  return !holdList().some(function (h) { return h.prop.kind === "constrained"; });
}

export function sitDown(hold) {
  var s = player.sit, chair = hold.prop, plan = planSeat(chair), pose = seatPose(chair);
  if (!plan) {   // no room: a short tug and a knock
    var away = boatLocalToWorldDir({ x: player.x - pose.x, y: 0, z: player.z - pose.z }).setY(0).normalize().multiplyScalar(0.7 * chair.mass);
    chair.body.applyImpulse(away, true);
    notifyPropImpact({ propA: chair, propB: null, surfaceMaterial: "wood", impactSpeed: 1.2, localX: pose.x, localZ: pose.z, localY: pose.y, force: true });
    return;
  }
  var dx = player.x - pose.x, dz = player.z - pose.z, swing = wrap(plan.seat.yaw + Math.PI - (player.yaw - boatState.yaw));
  var round = wrap(Math.atan2(dx, dz) - pose.yaw);   // where the player is from it: 0 in front, + to its left
  // Behind it, round the side with room.
  if (Math.abs(round) > Math.PI / 2 && !sideFree(plan.back, round > 0 ? 1 : -1) && sideFree(plan.back, round > 0 ? -1 : 1)) {
    round -= Math.sign(round) * 2 * Math.PI;
  }
  hold.lifted = false;
  hold.uprightBlend = 1;
  Object.assign(s, {
    phase: "down", t: 0, wait: 0, by: 0, chair: chair, plan: plan, hold: hold, armed: false, forced: true, aside: 0,
    start: { x: pose.x, z: pose.z, yaw: pose.yaw }, want: null, from: null,
    far: Math.hypot(dx, dz), round: round, roundTo: Math.abs(round) < 0.9 ? round : Math.sign(round) * 0.9,
    time: (plan.table ? P.time : P.timeOpen) + P.timeRound * Math.min(1, Math.abs(round) / Math.PI) +
      P.timeSwing * Math.abs(swing) / Math.PI + P.timePull * Math.max(0, Math.hypot(plan.back.x - pose.x, plan.back.z - pose.z) - 0.4),
    // The view: how far to swing round and tip, how much of it is done, and what the player added.
    swing: swing,
    nod: (plan.table ? P.pitchTable : P.pitchOpen) - player.pitch,
    seen: 0, yaw: player.yaw, pitch: player.pitch, awayYaw: 0, awayPitch: 0
  });
  moveChair(s.start, 0);
}
/** Room to go past this side of it? `side`: 1 its left, as seen by who sits on it. */
function sideFree(pose, side) {
  return [-0.2, 0.15].every(function (ahead) {
    var p = fromSeat(pose, ahead, -side * (CHAIR.width / 2 + 0.5));
    return !fixedAt(p.x, p.z, false);
  });
}
function mixPose(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + wrap(b.yaw - a.yaw) * t };
}
function moveChair(to, dt) {
  var s = player.sit, was = s.want;
  s.want = { x: to.x, z: to.z, yaw: to.yaw, vx: was && dt > 0 ? (to.x - was.x) / dt : 0, vz: was && dt > 0 ? (to.z - was.z) / dt : 0 };
}

/**
 * Once per frame, just before the player moves: takes over `player.vx`, `vz` (and seated, the place itself).
 * `stick` is how far it is pushed, 0..1.
 */
export function steerSit(dt, stick) {
  var s = player.sit;
  if (!s.phase || dt <= 0) return;
  var chair = s.chair, pose = seatPose(chair);
  if (stick < P.stickRest) s.armed = true;
  var push = s.armed && stick > P.stick;
  if (s.phase !== "clear") {
    chair.releaseGrace = true;   // the player's body and the chair are not in each other's way
    if (s.phase !== "up") {
      // Put back at its place or otherwise suddenly elsewhere, it does not take the player along.
      var gone = Math.hypot(pose.x - player.x, pose.z - player.z) > (s.phase === "seated" ? 0.6 : 2);
      if (pose.tilt > P.tipped && s.want === null || gone || pose.tilt > 2 * P.tipped) standUp(pose, "tipped");
    }
  }
  if (s.phase === "down") goDown(dt, push, pose);
  else if (s.phase === "seated") stay(dt, push, pose);
  if (s.phase === "up") goUp(dt, stick > P.stick, pose);
  if (s.phase === "up" || s.phase === "clear") pastChair(stick > P.stick, pose);
}

function goDown(dt, push, pose) {
  var s = player.sit, plan = s.plan;
  s.awayYaw += player.yaw - s.yaw;
  s.awayPitch += player.pitch - s.pitch;
  if (push || Math.hypot(s.awayYaw, s.awayPitch) > P.turnAway) { standUp(pose); return; }
  if (seatHeight(pose) > 0.04 && s.t === 0 && s.wait < 1.5) {   // put down first
    s.wait += dt;
    moveChair(s.start, dt);
    player.vx = player.vz = 0;
    s.yaw = player.yaw; s.pitch = player.pitch;
    return;
  }
  s.t += dt;
  var u = s.t / s.time;
  var out = smooth(u / 0.36), inn = smooth((u - 0.68) / 0.3);
  moveChair(mixPose(mixPose(s.start, plan.back, out), plan.seat, inn), dt);
  s.by = smooth((u - 0.42) / 0.45);
  if (s.hold && u > P.letGo) {
    if (handState.hands[s.hold.handSide] === s.hold) releaseGrab(false, s.hold);
    s.hold = null;
  }

  // Round its side, in towards the seat only once past the back rest.
  var k = smooth((u - 0.1) / 0.72), about = pose.yaw + s.round + (s.roundTo - s.round) * k;
  var r = s.far * (1 - smooth((k - 0.3) / 0.7));
  var tx = pose.x + Math.sin(about) * r - player.x, tz = pose.z + Math.cos(about) * r - player.z;
  var speed = Math.hypot(tx, tz) / dt, slow = Math.min(1, P.fastest / Math.max(1e-6, speed));
  player.vx = tx / dt * slow; player.vz = tz / dt * slow;
  player.walking = s.by < 0.6;

  var seen = smooth((u - 0.06) / 0.8);
  player.yaw += s.swing * (seen - s.seen);
  player.pitch += s.nod * (seen - s.seen);
  s.seen = seen;
  s.yaw = player.yaw; s.pitch = player.pitch;

  if (u < 1) return;
  if (Math.hypot(tx, tz) < 0.1 && Math.hypot(pose.x - plan.seat.x, pose.z - plan.seat.z) < 0.12) {
    s.phase = "seated"; s.by = 1; s.want = null;
    weighSeat(s.chair, true);
  } else if (s.t > s.time + P.late) standUp(pose);
}

function stay(dt, push, pose) {
  var s = player.sit;
  sitStill(dt, pose);
  var aside = wrap(player.yaw - boatState.yaw - pose.yaw - Math.PI);   // + to the left
  if (Math.abs(aside) > P.neck) standUp(pose, "neck", Math.sign(aside));
  else if (push) { standUp(pose); s.forced = false; }
}
/** On the seat, wherever it goes. */
function sitStill(dt, pose) {
  var k = 1 - Math.exp(-14 * dt);
  player.vx = player.vz = 0;
  player.walking = false;
  player.x += (pose.x - player.x) * k;
  player.z += (pose.z - player.z) * k;
}

/** Turn round, from wherever it is. `forced` until the stick alone brought it on: no sinking back. */
function standUp(pose, why, side) {
  var s = player.sit;
  s.was = s.phase;
  if (s.phase === "seated") weighSeat(s.chair, false);
  var held = s.hold && holdForProp(s.chair) === s.hold;
  s.phase = "up"; s.forced = true; s.fast = why === "tipped"; s.armed = true;
  // The legs push it back only from the seat; before that it stays where it had got to.
  s.from = s.by > 0.6 && !s.fast && !held ? { x: pose.x, z: pose.z, yaw: pose.yaw } : null;
  s.want = null;
  if (s.from) {   // no further back than it needs: it may not have been pulled in yet
    var seat = s.was === "seated" ? pose : s.plan.seat;
    s.back = Math.max(0, (s.plan.table ? P.pushTable : P.pushOpen) - Math.hypot(pose.x - seat.x, pose.z - seat.z));
  }
  if (held) {   // still in the hand, as if never tapped
    s.hold.depth = s.hold.depthTarget = clampDepth(heldGrabWorld(s.hold).distanceTo(eyePos()), s.chair);
    s.hold.breakTimer = 0;
    s.phase = s.by > 0 ? "up" : "";
  }
  s.hold = null;
  s.aside = 0;
  if (why) {
    s.aside = side || 1;
    if (!sideFree(pose, s.aside)) s.aside = -s.aside;
  }
}

function goUp(dt, push, pose) {
  var s = player.sit;
  if (push || s.forced || s.by <= 0.5) s.by = Math.max(0, s.by - dt / (s.fast ? P.upFast : P.upTime));
  else {
    s.by = Math.min(1, s.by + dt / P.sinkBack);
    var k = 1 - Math.exp(-P.spring * dt);   // on top of the slowing down in movement.js
    player.vx += (9 * (pose.x - player.x) - player.vx) * k; player.vz += (9 * (pose.z - player.z) - player.vz) * k;
  }
  if (s.from) {
    var back = s.back * smooth((1 - s.by) / 0.75), to = fromSeat(s.from, -back, 0);
    moveChair({ x: to.x, z: to.z, yaw: s.from.yaw }, dt);
  }
  // Back down, but the weight only comes on once the chair and the player are there too.
  if (s.by >= 1 && Math.hypot(pose.x - s.want.x, pose.z - s.want.z) < 0.015 && Math.hypot(pose.x - player.x, pose.z - player.z) < 0.02) {
    s.phase = "seated"; s.want = null; s.armed = false;
    weighSeat(s.chair, true);
  } else if (s.by <= 0 && s.low < 0.02) {
    s.phase = "clear"; s.want = null;
  }
}

/** Off the chair the player goes round it, never through it, unless already in it: out by a side. */
function pastChair(push, pose) {
  var s = player.sit, chair = s.chair;
  if (holdForProp(chair)) { if (s.phase === "clear") s.phase = ""; return; }
  var contact = playerPropContact(chair, player.x, player.z);
  if (!contact || contact.dist >= RADIUS) {
    if (s.phase === "clear") {
      chair.releaseGrace = false;
      chair.colliders.forEach(function (c) { c.setCollisionGroups(restCollisionGroups(chair)); });
      s.phase = "";
    }
    return;
  }
  if (s.aside && !push && s.by < 0.7) {   // out past that side by itself
    var to = fromSeat(pose, 0, -s.aside), k = P.asideSpeed * smooth((0.7 - s.by) / 0.5);
    player.vx = (to.x - pose.x) * k; player.vz = (to.z - pose.z) * k;
    player.walking = true;
    return;
  }
  if (!push) return;
  s.aside = 0;
  var cx = pose.x - player.x, cz = pose.z - player.z, far = Math.hypot(cx, cz);
  if (far < 0.05) { var b = fromSeat(pose, -1, 0); cx = b.x - pose.x; cz = b.z - pose.z; far = 1; }
  cx /= far; cz /= far;
  var into = player.vx * cx + player.vz * cz;
  if (into <= 0) return;
  // Which way round: as it is going already, or else where there is room.
  var along = player.vz * cx - player.vx * cz, left = fromSeat(pose, 0, -1), way = Math.sign(along);
  if (Math.abs(along) < 0.35 * into) {
    way = 1;
    var side = (left.z - pose.z) * cx - (left.x - pose.x) * cz > 0 ? 1 : -1;   // the chair's side that way leads past
    if (!sideFree(pose, side)) way = -1;
  }
  player.vx -= (cx + cz * way) * into;
  player.vz -= (cz - cx * way) * into;
}

/** Once per frame, after the player has moved: where the eyes are. */
export function updateSit(dt) {
  var s = player.sit;
  if (!s.phase && !s.low && !s.x && !s.y && !s.z) { s.tilt.identity(); return; }
  if (dt <= 0) return;
  var x = 0, y = 0, z = 0, tilt = null, down = s.phase ? s.by : 0;
  if (s.phase === "down" || s.phase === "seated") s.face = wrap(seatPose(s.chair).yaw + Math.PI);
  if (s.phase === "seated" || s.phase === "up" && !s.fast) {
    var pose = seatPose(s.chair), rel = wrap(player.yaw - boatState.yaw - pose.yaw - Math.PI);
    // Turning far, the shoulders go along; looking down at the table, the whole trunk leans to it.
    var over = P.shoulderShift * smooth((Math.abs(rel) - P.shoulders) / (P.neck - P.shoulders)) * Math.sign(rel);
    var lean = s.plan.table ? smooth((-player.pitch - P.leanFrom) / (P.leanFull - P.leanFrom)) * smooth((1.2 - Math.abs(rel)) / 0.5) : 0;
    var at = fromSeat(pose, P.leanAhead * lean, -over);
    x = (at.x - pose.x) * down; z = (at.z - pose.z) * down; y = -P.leanDown * lean * down;
    if (s.phase === "seated") {   // a tilted seat takes the eyes along
      var h = P.eye - CHAIR.height / 2;
      x += pose.up.x * h; z += pose.up.z * h; y += (pose.up.y - 1) * h;
      tilt = new THREE.Quaternion().setFromUnitVectors(UP, pose.up);
    }
  }
  spring("low", down); spring("x", x); spring("y", y); spring("z", z);
  s.tilt.slerp(tilt || new THREE.Quaternion(), 1 - Math.exp(-P.spring * dt));
  function spring(axis, to) {   // critically damped, solved exactly
    var w = P.spring, v = "v" + axis, off = s[axis] - to, c = s[v] + w * off, e = Math.exp(-w * dt);
    s[axis] = to + (off + c * dt) * e;
    s[v] = (s[v] - w * c * dt) * e;
    if (Math.abs(s[axis] - to) < 1e-4 && Math.abs(s[v]) < 1e-3) { s[axis] = to; s[v] = 0; }
  }
}
/** How far the eyes are under standing height. */
export function sitDrop() { return (EYE - P.eye) * player.sit.low - player.sit.y; }
/** How the seat tilts the view, in world directions; null when it does not. */
export function sitTilt() {
  var q = player.sit.tilt;
  if (Math.abs(q.w) > 0.999999) return null;
  var axis = boatLocalToWorldDir({ x: q.x, y: q.y, z: q.z });
  return new THREE.Quaternion(axis.x, axis.y, axis.z, q.w);
}
