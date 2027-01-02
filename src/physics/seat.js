/**
 * @module physics/seat
 * The chair as something to sit on (docs/sitting-design.md): where it stands, where it fits, the hands and legs that
 * move it, and the player's weight on it. When to do what is up to player/sit.js.
 *
 * While `player.sit.want` is set, stepSeat() moves the chair instead of the hand; seated, it is a loose prop with the player's
 * weight on it. `releaseGrace` keeps the body and the chair out of each other's way until clear; the table stays solid
 * (`bodyRadius()`). Lost overboard, it is set straight down in its place, partly under the table (`tuning.startsUnder`).
 */

import { THREE } from "../lib/three.js";
import { holdForProp, sameThing } from "../interaction/holds.js";
import { quatOf } from "../lib/pose.js";
import { wrap } from "../lib/maths.js";
import { CABIN_FLOOR_Y, stepSurfaceY } from "../config/cabin.js";
import { CHAIR, TABLE } from "../config/furniture.js";
import {
  DRAG_UPRIGHT_KD,
  DRAG_UPRIGHT_KP,
  DRAG_UPRIGHT_MAX_TORQUE
} from "../config/interaction.js";
import { SEAT_SERVO as S, SIT as P } from "../config/sit.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { insideBulwark, WALL_HALF } from "../world/hull.js";
import { boatLocalToWorldDir, boatPointVelocityWorld, boatWorldToLocalDir } from "./boatPhysics.js";

var HALF = CHAIR.height / 2;

/** Where it is on the boat, from the physics rather than the drawn boat: its middle, which way its front faces,
 * its own `up` and how far that `tilt`s. */
export function seatPose(prop) {
  var t = prop.body.translation(), inv = boatState.quat.clone().invert();
  var at = new THREE.Vector3(t.x, t.y, t.z).sub(boatState.pos).applyQuaternion(inv);
  var quat = inv.multiply(quatOf(prop.body));
  var front = new THREE.Vector3(0, 0, 1).applyQuaternion(quat), up = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
  return { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(front.x, front.z), up: up, tilt: Math.acos(Math.max(-1, Math.min(1, up.y))) };
}
/** A place `ahead` of and to the `right` of it, as seen by who sits on it. */
export function fromSeat(pose, ahead, right) {
  var s = Math.sin(pose.yaw), c = Math.cos(pose.yaw);
  return { x: pose.x + s * ahead - c * right, z: pose.z + c * ahead + s * right };
}

/** Is this a wall, furniture or other fixed thing? The table is left out for a chair pushed in under it. */
export function fixedAt(x, z, notTable) {
  return insideBulwark(x, z) < WALL_HALF || worldState.colliders.some(function (c) {
    if (notTable && Math.abs(c.minX - TABLE.x0) < 1e-6 && Math.abs(c.minZ - TABLE.z0) < 1e-6) return false;
    return x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ;
  });
}

/** Can the chair stand there, level, with nothing fixed or heavy in the way? `legs`: with room for them ahead of it. */
function fits(prop, pose, atTable, legs) {
  var x = CHAIR.width / 2 - 0.02, z = CHAIR.depth / 2 - 0.02, level = stepSurfaceY(pose.x, pose.z);
  for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) {
    var p = fromSeat(pose, j * z, i * x);
    if (stepSurfaceY(p.x, p.z) !== level || fixedAt(p.x, p.z, atTable)) return false;
  }
  return !worldState.props.some(function (other) {
    if (!other.body || other.pocketedSide || sameThing(other, prop) || other.mass < P.heavy || holdForProp(other)) return false;   // what is in a hand comes along
    var o = seatPose(other), dx = o.x - pose.x, dz = o.z - pose.z, r = 0.8 * (other.boundRadius || 0.2);
    var ahead = dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw), aside = dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw);
    var h = o.y - level;
    // What stands on the table is not in the way of a chair under it.
    if (h < -0.3 || h - r > (atTable && ahead > z ? 0.7 : CHAIR.height)) return false;
    return Math.abs(aside) < x + r && ahead > -z - r && ahead < z + (legs ? P.legs : 0) + r;
  });
}

/** The place at the side of the table it stands close to and faces, or null. Pushed right in, its back is still outside. */
function atTable(pose) {
  if (stepSurfaceY(pose.x, pose.z) !== CABIN_FLOOR_Y) return null;
  var T = TABLE, best = null;
  [[1, 0, T.x1, T.z0, T.z1], [-1, 0, -T.x0, T.z0, T.z1], [0, 1, T.z1, T.x0, T.x1], [0, -1, -T.z0, T.x0, T.x1]].forEach(function (side) {
    var nx = side[0], nz = side[1], off = Math.abs(wrap(Math.atan2(-nx, -nz) - pose.yaw));
    var out = pose.x * nx + pose.z * nz - side[2], along = nx ? pose.z : pose.x;
    var on = Math.max(side[3] + P.tableCorner, Math.min(side[4] - P.tableCorner, along));
    if (off > P.tableFacing || out < -CHAIR.depth || out - CHAIR.depth / 2 > P.tableNear || Math.abs(along - on) > P.tableBeside) return;
    if (best && best.off <= off) return;
    var edge = side[2] + P.tableOut;
    best = { off: off, x: nx ? nx * edge : on, z: nz ? nz * edge : on, yaw: Math.atan2(-nx, -nz) };
  });
  return best;
}

/** Where to sit with the chair standing as it does: `seat` for good and `back` where it is pulled first. Null: nowhere. */
export function planSeat(prop) {
  var now = seatPose(prop), at = atTable(now);
  function pulled(seat, list, table) {
    if (!fits(prop, seat, table, true)) return null;
    for (var i = 0; i < list.length; i++) {
      var p = fromSeat(seat, -list[i], 0), back = { x: p.x, z: p.z, yaw: seat.yaw };
      if (fits(prop, back, table, false)) return { seat: seat, back: back, table: table, floor: stepSurfaceY(seat.x, seat.z) };
    }
    return null;
  }
  return at && pulled(at, P.backTable, true) || pulled({ x: now.x, z: now.z, yaw: now.yaw }, P.backOpen, false);
}

/** How far its feet are off the floor it is over. */
export function seatHeight(pose) { return pose.y - HALF - stepSurfaceY(pose.x, pose.z); }

/** The player's weight on it, or off it again. */
export function weighSeat(prop, on) {
  if (!prop.body) return;
  if (on) prop.body.setAdditionalMassProperties(P.weight, P.weightAt, P.weightTurn, { x: 0, y: 0, z: 0, w: 1 }, true);
  else prop.body.setAdditionalMassProperties(0, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true);
}

/** Is it being moved by sitting down or standing up, rather than by a hand or by itself? */
export function seatMoved(prop) { return player.sit.chair === prop && !!player.sit.want; }

/** Once per substep, before the step: bring it to `player.sit.want`, upright, as hands and legs would. */
export function stepSeat() {
  var want = player.sit.want, prop = player.sit.chair;
  if (!want || !prop || !prop.body) return;
  var body = prop.body, m = prop.mass, pose = seatPose(prop);
  body.resetForces(true);
  body.resetTorques(true);
  var com = body.worldCom(), lv = body.linvel(), vb = boatPointVelocityWorld(com);
  var v = boatWorldToLocalDir({ x: lv.x - vb.x, y: lv.y - vb.y, z: lv.z - vb.z });
  var f = new THREE.Vector3(m * (S.kp * (want.x - pose.x) + S.kd * (want.vx - v.x)), 0,
    m * (S.kp * (want.z - pose.z) + S.kd * (want.vz - v.z))).clampLength(0, S.most);
  // Taken out of the air it is put down first.
  if (seatHeight(pose) > 0.015) f.y = m * (9.81 + 12 * (-S.lower - v.y));
  body.addForce(boatLocalToWorldDir(f), true);

  var av = body.angvel(), spin = boatWorldToLocalDir(av);
  var turn = m * Math.max(-S.turnMost, Math.min(S.turnMost, S.turnKp * wrap(want.yaw - pose.yaw) - S.turnKd * spin.y));
  var axis = pose.up.clone().cross(new THREE.Vector3(0, 1, 0));
  if (axis.lengthSq() > 1e-8) axis.normalize().multiplyScalar(DRAG_UPRIGHT_KP * m * pose.tilt); else axis.set(0, 0, 0);
  axis.x -= DRAG_UPRIGHT_KD * m * spin.x; axis.z -= DRAG_UPRIGHT_KD * m * spin.z; axis.y = 0;
  axis.clampLength(0, DRAG_UPRIGHT_MAX_TORQUE * m).y = turn;
  body.addTorque(boatLocalToWorldDir(axis), true);
}
