/**
 * @module physics/figureRise
 * The figure getting up by itself. It picks the recording that starts most like it
 * lies (on its back, front or either side), and its muscles follow it from there,
 * with a limited hidden push that does the heavy part. Hindered it slows down; it
 * gives up when knocked, or when it takes too long. Where it cannot get up at all, it
 * wriggles somewhere better first (figureWriggle.js).
 */

import { THREE } from "../lib/three.js";
import { FIGURE_RISE } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { boatLocalToWorldDir, boatLocalToWorldPoint, boatPointVelocityWorld, boatWorldToLocalDir, boatWorldToLocalPoint } from "./boatPhysics.js";
import { clearance, floorBelow, goLimp, stand, weightOf } from "./figureBalance.js";
import { heldAsWhole } from "./figure.js";
import { layHands } from "./figurePain.js";
import { clearSpot, onTop, startWriggle, stepWriggle } from "./figureWriggle.js";
import { placeFeet, RISES, showRise, wantedInWorld } from "./figureMotion.js";

var UP = new THREE.Vector3(0, 1, 0);
var _q = new THREE.Quaternion(), _p = new THREE.Quaternion();
var _v = new THREE.Vector3(), _w = new THREE.Vector3(), _at = new THREE.Vector3(), _turn = new THREE.Vector3();

/** Lying on something it can stand on. Hung over the rail, or with nothing between it and the sea, it stays there. */
function onFloor(hips) {
  var under = floorBelow(hips, 1);
  return under < Infinity && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(function (way) {
    var there = floorBelow({ x: hips.x + way[0] * 0.35, y: hips.y, z: hips.z + way[1] * 0.35 }, 1);
    // Against the bulwark there is nothing below, but the bulwark is in between.
    return there < Infinity || clearance(hips, { x: way[0], y: 0, z: way[1] }, 0.6) < Infinity;
  });
}

function canRise(hips) { return onFloor(hips) && clearance(hips, UP, FIGURE_RISE.headroom) >= FIGURE_RISE.headroom; }

/** Forget what did not work: it lies somewhere else now, is held, or has just been called. */
function startAfresh(figure) {
  figure.stuck = "";
  figure.failed = figure.rounds = 0;
  figure.tried.length = 0;
  figure.rolled = false;
}

/** Up as a limb has it, with no regard for which way it faces. */
function upIn(turn, out) { return out.copy(UP).applyQuaternion(_q.copy(turn).invert()); }
/** The level direction its spine points in. */
function spineOf(pelvis, chest, out) {
  return out.copy(UP).applyQuaternion(pelvis).add(_w.copy(UP).applyQuaternion(chest)).setY(0);
}

/** Pick the recording, the side and the moment that look most like how it lies, and line it up. */
function begin(figure) {
  var R = FIGURE_RISE, m = figure.motion, best = null;
  var now = {}, up = {};
  figure.limbs.forEach(function (limb) {
    var r = limb.body.rotation(), name = limb.name.replace("figure ", "");
    now[name] = new THREE.Quaternion(r.x, r.y, r.z, r.w).multiply(_p.copy(limb.limb.stand).invert());
    up[name] = upIn(now[name], new THREE.Vector3());
  });
  Object.keys(RISES).forEach(function (name) {
    [false, true].forEach(function (mirror) {
      for (var t = 0; t <= R.skip; t += 0.1) {
        showRise(m, name, mirror, t);
        // What just failed (against the bulwark, say) is not tried again at once.
        var off = R.later * t + (figure.stuck === name + mirror ? R.another : 0) + (figure.rolled && name !== "front" ? R.belly : 0);
        Object.keys(up).forEach(function (limb) {
          off += upIn(m.turns[limb], _v).angleTo(up[limb]) * (limb === "pelvis" || limb === "chest" ? 1 : 0.15);
        });
        if (!best || off < best.off) best = { off: off, name: name, mirror: mirror, t: t };
      }
    });
  });
  var at = showRise(m, best.name, best.mirror, best.t);
  var is = spineOf(now.pelvis, now.chest, new THREE.Vector3()), was = spineOf(m.turns.pelvis, m.turns.chest, _v);
  var yaw = Math.atan2(-is.x, -is.z) - Math.atan2(-was.x, -was.z);
  figure.rise = { t: 0, name: best.name, mirror: best.mirror, clock: best.t,
    ahead: boatWorldToLocalDir(_v.set(-Math.sin(yaw), 0, -Math.cos(yaw)), new THREE.Vector3()), at: new THREE.Vector3() };
  // Where the recording ends, so that it starts at its hips; drifting off a hatch's edge or the like on the way.
  var hips = figure.byName.pelvis.body.translation();
  _at.copy(at).setY(0).applyAxisAngle(UP, yaw).negate().add(hips);
  clearSpot(_at, hips);
  boatWorldToLocalPoint(_at, figure.rise.at);
}

/** Wait until it may get up, then do it. Returns whether it is getting up. */
export function stepRise(figure, lean) {
  var R = FIGURE_RISE, pelvis = figure.byName.pelvis, m = figure.motion, rise = figure.rise;
  var weight = weightOf(figure, pelvis), p = pelvis.body.translation();
  if (!rise) {
    var held = heldAsWhole(pelvis);
    if (held || figure.resting) startAfresh(figure);
    if (figure.wriggle) {
      if (!held) { stepWriggle(figure, weight, canRise); return !!figure.wriggle; }
      goLimp(figure);
    }
    var still = Math.hypot(weight.vx, weight.vy, weight.vz) < R.stillSpeed;
    figure.lie = still && !figure.resting && !held ? figure.lie + PHYS_DT : 0;
    if (figure.lie < (figure.order ? R.waitOrdered : R.wait)) return false;
    // Moved by something since it gave up: worth trying again.
    var here = boatWorldToLocalPoint(p, _at);
    if (here.distanceTo(figure.gaveUp) > R.moved) startAfresh(figure);
    figure.gaveUp.copy(here);
    var able = canRise(p);
    if ((!able || !figure.rolled && (figure.stuck || onTop(p))) && startWriggle(figure)) return true;
    if (!able || figure.failed >= R.tries) { figure.lie = 0; return false; }
    begin(figure);
    rise = figure.rise;
  }
  rise.t += PHYS_DT;
  var time = RISES[rise.name].time;
  if (rise.t > time + R.giveUp) {
    figure.stuck = rise.name + rise.mirror;
    figure.failed++;
    figure.rolled = false;
    boatWorldToLocalPoint(_v.copy(p), figure.gaveUp);
    goLimp(figure, 1);
    return false;
  }
  figure.brace = Math.min(1, figure.brace + PHYS_DT / R.ramp);
  figure.sure = figure.brace;

  var at = _at.copy(showRise(m, rise.name, rise.mirror, rise.clock));
  boatLocalToWorldDir(rise.ahead, _v);
  m.facing.setFromAxisAngle(UP, Math.atan2(-_v.x, -_v.z));
  var tall = at.y, height = Math.min(1.2, floorBelow(p, 1.4));
  at.setY(0).applyQuaternion(m.facing).add(boatLocalToWorldPoint(rise.at, _v)).sub(p).setY(0);
  // Coming up, what counts is its weight over its feet, wherever those ended up.
  placeFeet(m);
  var l = figure.byName["left foot"].body.translation(), f = figure.byName["right foot"].body.translation();
  _v.copy(m.feet[0]).add(m.feet[1]).multiplyScalar(-0.5).applyQuaternion(m.facing);
  _v.x += (l.x + f.x) / 2 - weight.x; _v.z += (l.z + f.z) / 2 - weight.z; _v.y = 0;
  var over = Math.max(0, Math.min(1, (tall - 0.45) / 0.3));
  if (_v.length() < 0.5) at.lerp(_v, over);
  // Pushed or dragged off its place, it gets up where it is now.
  var away = at.length();
  if (away > R.dragged && !over) {
    boatWorldToLocalPoint(boatLocalToWorldPoint(rise.at, _v).addScaledVector(at, R.dragged / away - 1), rise.at);
    at.setLength(R.dragged);
  }

  layHands(figure);   // one to what aches, the other pushes

  // The hidden push: hips and chest to where the recording has them.
  var on = figure.brace * PHYS_DT / 2, worst = 0;
  var fx = at.x * R.slide - weight.vx * R.slideDrag, fz = at.z * R.slide - weight.vz * R.slideDrag;
  var k = Math.min(1, R.slideMax / (Math.hypot(fx, fz) || 1)) * on;
  var fy = Math.max(0, Math.min(R.liftMax, (tall - height) * R.lift - weight.vy * R.liftDrag)) * on;
  [pelvis, figure.byName.chest].forEach(function (limb) {
    limb.body.applyImpulse({ x: fx * k, y: fy, z: fz * k }, true);
    var r = limb.body.rotation(), w = limb.body.angvel(), b = boatState.angVel;
    wantedInWorld(figure, limb, _q).multiply(_p.set(-r.x, -r.y, -r.z, r.w));
    var half = Math.acos(Math.min(1, Math.abs(_q.w))), sin = Math.max(1e-4, Math.sin(half));
    worst = Math.max(worst, 2 * half);
    _turn.set(_q.x, _q.y, _q.z).multiplyScalar((_q.w < 0 ? -1 : 1) * 2 * half / sin * R.turn);
    _turn.x -= (w.x - b.x) * R.turnDrag; _turn.y -= (w.y - b.y) * R.turnDrag; _turn.z -= (w.z - b.z) * R.turnDrag;
    limb.body.applyTorqueImpulse(_turn.clampLength(0, R.turnMax).multiplyScalar(on), true);
  });
  // The movement waits for a body that lags behind, but never quite stops.
  var behind = Math.max(0, tall - height) / R.behind + worst / R.turned;
  rise.clock = Math.min(time, rise.clock + PHYS_DT * Math.max(R.slowest, Math.min(1, 1.6 - behind)));
  if (rise.clock >= time && height > R.up && lean > 0.8 && Math.hypot(weight.vx, weight.vz) < R.steady) {
    m.after = 1;
    startAfresh(figure);
    stand(figure);
  }
  return true;
}
