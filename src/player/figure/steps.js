/**
 * @module player/figure/steps
 * Where the feet of the player's figure are, and the way its hips face. Walking, a foot lands
 * exactly on each footfall of the head bob (`player.bobPhase`): the right on odd ones, the left on
 * even ones, as the sounds have it. Otherwise the feet stay planted until they are too far from under
 * the body, then step round without a sound. Everything here is boat-local.
 */

import { THREE } from "../../lib/three.js";
import {
  CABIN_Z_AFT,
  DOORWAY_X_MAX,
  DOORWAY_X_MIN,
  STEP_DEPTH,
  stepSurfaceY,
  STEPS_Z_END
} from "../../config/cabin.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { player } from "../../state/player.js";
import { boatState } from "../../state/boat.js";
import { bodyPeek } from "../peek.js";
import { worldState } from "../../state/world.js";
import { insideBulwark, WALL_HALF } from "../../world/hull.js";

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
export function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

/** `at`: the point on the floor under its ankle; `pitch`: radians its toes point down; `swing`: the step it is taking. */
function newFoot(side) { return { side: side, at: new THREE.Vector3(), yaw: 0, pitch: 0, swing: null }; }

export function newSteps() {
  return { feet: [newFoot(1), newFoot(-1)], hips: 0, dir: new THREE.Vector3(), walk: 0, back: false, backwards: 0,
    tidy: false, brace: { side: 1, by: 0 }, x: NaN, z: NaN };
}

/** Put a landing place on the middle of a tread, inside the walls, and on the floor. */
function settle(at, yaw) {
  var toe = -Math.cos(yaw) * P.footAhead;   // from ankle to the middle of the foot, along z
  if (at.x > DOORWAY_X_MIN && at.x < DOORWAY_X_MAX) {
    var mid = at.z + toe;
    if (mid < CABIN_Z_AFT && mid > STEPS_Z_END) {
      var tread = Math.floor((CABIN_Z_AFT - mid) / STEP_DEPTH);
      at.z = CABIN_Z_AFT - (tread + 0.5) * STEP_DEPTH - toe;
    } else if (mid > CABIN_Z_AFT && mid < CABIN_Z_AFT + P.footHalf) at.z = CABIN_Z_AFT + P.footHalf - toe;
    else if (mid < STEPS_Z_END && mid > STEPS_Z_END - P.footHalf) at.z = STEPS_Z_END - P.footHalf - toe;
  }
  // Drawn back towards the player until clear of walls, furniture and bulwarks.
  for (var i = 0; i < 6 && blocked(at.x, at.z); i++) {
    at.x += (player.x - at.x) * 0.3; at.z += (player.z - at.z) * 0.3;
  }
  at.y = stepSurfaceY(at.x, at.z + toe);
  return at;
}
function blocked(x, z) {
  if (insideBulwark(x, z) < WALL_HALF + P.clear) return true;
  return worldState.colliders.some(function (c) {
    return x > c.minX - P.clear && x < c.maxX + P.clear && z > c.minZ - P.clear && z < c.maxZ + P.clear;
  });
}

/** Is there a wall, or the bulwark, this far from the player? Furniture and the hatch can be leaned over. */
export function leanBlocked(dx, dz) {
  var x = player.x + dx, z = player.z + dz;
  return insideBulwark(x, z) < -WALL_HALF || worldState.colliders.some(function (c) {
    return !c.low && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ;
  });
}

/** Move a point (boat-local, from the player) out of any wall, to the side the player is on. True if it was in one. */
export function clearOfWalls(at) {
  var x = player.x + at.x, z = player.z + at.z, c = P.armClear, moved = false;
  worldState.colliders.forEach(function (w) {
    if (w.low) return;
    var x0 = w.minX - c, x1 = w.maxX + c, z0 = w.minZ - c, z1 = w.maxZ + c;
    if (x <= x0 || x >= x1 || z <= z0 || z >= z1) return;
    var dx = player.x < x0 ? x0 - x : player.x > x1 ? x1 - x : Infinity;
    var dz = player.z < z0 ? z0 - z : player.z > z1 ? z1 - z : Infinity;
    if (dx === Infinity && dz === Infinity) return;
    if (Math.abs(dx) < Math.abs(dz)) x += dx; else z += dz;
    moved = true;
  });
  at.x = x - player.x; at.z = z - player.z;
  return moved;
}

var _to = new THREE.Vector3();
/** Where this foot belongs with the body standing still, looking along `yaw`. */
function home(foot, yaw) {
  if (seated()) {   // ahead of the seat; under a table too, where they could not stand
    var ahead = P.sitFeet;
    _to.set(player.x - Math.sin(yaw) * ahead + Math.cos(yaw) * foot.side * P.sitStance, 0,
      player.z - Math.cos(yaw) * ahead - Math.sin(yaw) * foot.side * P.sitStance);
    _to.y = stepSurfaceY(_to.x, _to.z);
    return _to;
  }
  var back = P.behind + P.stepBack * bow() - f.brace.by * (foot.side === f.brace.side ? P.braceAhead : -P.braceBack);
  _to.set(player.x + Math.cos(yaw) * foot.side * P.stance + Math.sin(yaw) * back, 0,
    player.z - Math.sin(yaw) * foot.side * P.stance + Math.cos(yaw) * back);
  return settle(_to, yaw);
}
/** Do the feet belong in front of a seat? */
function seated() { return !!player.sit.phase && player.sit.by > P.sitFrom; }
/** How far it bows to look at the floor right in front of it, 0..1. */
export function bow() { return smooth((-player.pitch - P.bowFrom) / P.bowOver) * (1 - bodyPeek().by) * (1 - player.sit.low); }   // peeking or seated, it leans out instead

function lift(foot, time) {
  foot.swing = { from: foot.at.clone(), yaw: foot.yaw, round: 0, pitch: foot.pitch, start: null, t: 0, time: time };
}
/** `u` (0..1) of the way through its step to `to`, facing `yaw`, landing with its toes `land` down. */
function carry(foot, to, yaw, u, land, high, heel) {
  var s = foot.swing, k = smooth(u), rise = to.y - s.from.y;
  // Up a step it rises early, down one it drops late, so it clears the edge both ways.
  var climb = rise > 0 ? smooth(u * 1.6) : smooth((u - 0.35) / 0.65);
  foot.at.set(s.from.x + (to.x - s.from.x) * k, s.from.y + rise * climb + high * Math.sin(Math.PI * u),
    s.from.z + (to.z - s.from.z) * k);
  // Going the same way round all along, even if the walk turns right about meanwhile.
  s.round += wrap(yaw - s.yaw - s.round);
  foot.yaw = s.yaw + s.round * k;
  // The heel comes up behind first, then the toes lift to clear the floor and land.
  foot.pitch = s.pitch + (land - s.pitch) * smooth((u - 0.12) / 0.7) + (heel || 0) * Math.sin(Math.PI * Math.min(1, u / 0.55));
}
function plant(foot, to, yaw) {
  foot.at.copy(to); foot.yaw = yaw; foot.pitch = 0; foot.swing = null;
}

function walkFoot(foot, yaw) {
  // Steps since it last landed, 0..2.
  var c = player.bobPhase / Math.PI - (foot.side > 0 ? 1 : 0), stride = player.stride;
  c -= 2 * Math.floor(c / 2);
  var stand = P.standLong + (P.standShort - P.standLong) * clamp((1 - stride) / 0.5, 0, 1), land = f.back ? P.toesFirst : -P.heelFirst;
  // Under the hips, a little behind the eyes.
  var under = { x: player.x + Math.sin(yaw) * P.behind, z: player.z + Math.cos(yaw) * P.behind };
  var far = Math.hypot(foot.at.x - under.x, foot.at.z - under.z);
  var early = c > 0.6 && (far > P.reach * (0.3 + 0.7 * stride) || foot.swing && foot.swing.start !== null);
  if (c < stand && !early) {
    if (foot.swing && foot.swing.start !== null) {   // its footfall
      foot.landed = foot.swing.land;
      plant(foot, foot.swing.to, foot.yaw);
    }
    if (foot.swing) return stepFoot(foot, yaw);
    // Flat soon after landing, and at the end up on its toes (or heel, going backwards).
    var roll = smooth((c - 0.5) / (stand - 0.5)) * Math.min(1, stride);
    foot.pitch = (foot.landed || 0) * (1 - smooth(c / 0.16)) + roll * (f.back ? -P.heelFirst : P.toeOff);
    if (far > P.reach * 0.85) lift(foot, P.stepTime);   // turned right about
    return;
  }
  if (!foot.swing || foot.swing.start === null) { lift(foot, 0); foot.swing.start = c; }
  var s = foot.swing, ahead = (2 - c + (f.back ? P.aheadBack : P.ahead)) * stride;
  _to.set(under.x + f.dir.x * ahead + Math.cos(yaw) * foot.side * P.track, 0,
    under.z + f.dir.z * ahead - Math.sin(yaw) * foot.side * P.track);
  settle(_to, yaw);
  if (_to.y < s.from.y - 0.05) land = P.toesFirst;   // down a step, toes first
  // Turning off sharply moves the landing place, but no faster than a foot can follow.
  // (On the steps it has to be the right tread.)
  if (!s.to || s.to.y !== _to.y) s.to = _to.clone();
  s.to.add(_to.sub(s.to).clampLength(0, P.aimSpeed * f.dt));
  s.land = land;
  carry(foot, s.to, yaw, (c - s.start) / (2 - s.start), land, P.liftWalk, f.back ? 0 : P.heelUp * stride);
}
function stepFoot(foot, yaw, dt) {
  var s = foot.swing;
  s.t += dt || f.dt;
  home(foot, yaw);
  if (s.t >= s.time) plant(foot, _to, yaw);
  else carry(foot, _to, yaw, s.t / s.time, 0, P.liftTurn);
}
function standFoot(foot, other, view) {
  if (foot.swing) {
    if (foot.swing.start !== null) lift(foot, P.stepTime);   // stopped mid-stride: set it down
    return stepFoot(foot, view);
  }
  foot.pitch *= Math.exp(-f.dt * 14);
  if (other.swing) return;
  home(foot, view);
  var far = Math.hypot(_to.x - foot.at.x, _to.z - foot.at.z), round = Math.abs(wrap(view - foot.yaw));
  foot.off = Math.max(far / P.offFar, round / P.offRound);
  if (foot.off > (f.tidy ? 0.35 : 1) && !(other.off > foot.off)) {
    f.tidy = true;
    // The further behind, the quicker, so spinning round does not leave the feet behind.
    lift(foot, P.stepTime / Math.max(1, Math.min(2, foot.off * 0.7)));
  }
}

var f = null;
/** Move the feet and hips on by one frame. `brace`: the foot that goes ahead for a long reach, and how much. */
export function moveFeet(steps, brace, dt) {
  f = steps;
  f.brace = brace;
  f.dt = dt;
  var view = player.yaw - boatState.yaw, dx = player.x - f.x, dz = player.z - f.z, gone = Math.hypot(dx, dz);
  f.x = player.x; f.z = player.z;
  if (!(gone < 0.5)) {   // the first frame, or put somewhere else
    f.hips = view; f.walk = f.backwards = 0; f.dir.set(0, 0, 0); f.back = f.tidy = false;
    f.feet.forEach(function (foot) { plant(foot, home(foot, view), view); });
    return;
  }
  if (dt <= 0) return;
  var pace = gone / dt, going = player.walking && pace > P.slowest;
  f.walk += ((going ? Math.min(1, pace) : 0) - f.walk) * (1 - Math.exp(-dt * 9));
  if (!going) {
    var to = seated() ? player.sit.face : view;   // seated, looking about moves neither feet nor hips
    f.feet.forEach(function (foot, i) { standFoot(foot, f.feet[1 - i], to); });
    if (!f.feet[0].swing && !f.feet[1].swing && Math.max(f.feet[0].off, f.feet[1].off) <= 0.35) f.tidy = false;
    var a = f.feet[0].yaw, mean = a + wrap(f.feet[1].yaw - a) / 2;
    turnHips(mean + wrap(to - mean) * (seated() ? 1 : 0.4), view, dt, 10);
    f.dir.multiplyScalar(Math.exp(-dt * 8));
    return;
  }
  var k = f.dir.lengthSq() < 0.1 ? 1 : 1 - Math.exp(-dt * 12);
  f.dir.x += (dx / gone - f.dir.x) * k; f.dir.z += (dz / gone - f.dir.z) * k;
  var off = wrap(Math.atan2(-f.dir.x, -f.dir.z) - view);
  f.back = Math.abs(off) > (f.back ? 1.4 : 1.9);
  f.backwards += ((f.back ? 1 : 0) - f.backwards) * (1 - Math.exp(-dt * 12));   // the arms change over in a moment, not at once
  var hips = view + clamp(f.back ? wrap(off + Math.PI) : off, -P.hipsRound, P.hipsRound);
  turnHips(hips, view, dt, 10);
  f.tidy = true;
  f.feet.forEach(function (foot) { walkFoot(foot, hips - foot.side * P.splay); });
}
function turnHips(want, view, dt, rate) {
  f.hips += wrap(want - f.hips) * (1 - Math.exp(-dt * rate));
  var most = P.twist + (Math.PI - P.twist) * smooth(player.sit.low * 1.5);
  f.hips = view + clamp(wrap(f.hips - view), -most, most);
}
