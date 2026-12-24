/**
 * @module physics/figureRise
 * The figure getting up by itself: feet tucked under its hips, torso brought
 * upright, legs straightened. A limited hidden push does the heavy part. It gives
 * up when knocked, or when it takes too long.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_RISE, FIGURE_STAGGER, FIGURE_STEADY } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { boatLocalToWorldDir, boatWorldToLocalDir } from "./boatPhysics.js";
import { clearance, floorBelow, goLimp, stand, standsAt, weightOf } from "./figureBalance.js";
import { heldAsWhole } from "./figure.js";
import { bendLegs, guideFoot } from "./figureSteps.js";

var UP = new THREE.Vector3(0, 1, 0);
var _q = new THREE.Quaternion(), _goal = new THREE.Quaternion(), _m = new THREE.Matrix4();
var _ahead = new THREE.Vector3(), _right = new THREE.Vector3(), _back = new THREE.Vector3(), _turn = new THREE.Vector3();

function axisOf(prop, x, y, z, out) {
  var r = prop.body.rotation();
  return out.set(x, y, z).applyQuaternion(_q.set(r.x, r.y, r.z, r.w));
}

/** Floor on every side of its hips: hung over the rail, it stays hung. */
function floorAround(hips) {
  return [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(function (off) {
    return floorBelow({ x: hips.x + off[0], y: hips.y, z: hips.z + off[1] }, 1) < Infinity;
  });
}

/** Wait until it may get up, then do it. Returns whether it is getting up. */
export function stepRise(figure, lean) {
  var R = FIGURE_RISE, pelvis = figure.byName.pelvis;
  var weight = weightOf(figure, pelvis), rise = figure.rise;
  if (!rise) {
    var still = Math.hypot(weight.vx, weight.vy, weight.vz) < R.stillSpeed;
    figure.lie = still && !figure.resting && !heldAsWhole(pelvis) ? figure.lie + PHYS_DT : 0;
    if (figure.lie < (figure.order ? R.waitOrdered : R.wait)) return false;
    var hips = pelvis.body.translation();
    if (!floorAround(hips) || clearance(hips, UP, R.headroom) < R.headroom) { figure.lie = 0; return false; }
    // On its back it sits up towards its feet, on its front it pushes up the way its head points.
    var faceUp = axisOf(pelvis, 0, 0, -1, _ahead).y > 0;
    axisOf(pelvis, 0, faceUp ? -1 : 1, 0, _ahead).setY(0);
    if (_ahead.lengthSq() < 0.05) axisOf(pelvis, 0, 0, -1, _ahead).setY(0);
    rise = figure.rise = { t: 0, tall: R.tuckHeight, ahead: boatWorldToLocalDir(_ahead.normalize(), new THREE.Vector3()),
      feet: [new THREE.Vector3(), new THREE.Vector3()] };
  }
  rise.t += PHYS_DT;
  if (rise.t > R.giveUp) { goLimp(figure, 1); return false; }
  figure.brace = Math.min(1, figure.brace + PHYS_DT / R.ramp);

  var p = pelvis.body.translation(), height = Math.min(1.2, floorBelow(p, 1.4));
  boatLocalToWorldDir(rise.ahead, _ahead).setY(0).normalize();
  _right.crossVectors(_ahead, UP);
  // Feet under its weight, then its hips up over them.
  // If its feet cannot come to its weight (something in the way), its weight goes to its feet.
  var near = 0.2 + Math.max(0, rise.t - R.patience) * 0.25;
  var under = 0, footX = 0, footZ = 0, out = [];
  var feet = ["left foot", "right foot"].map(function (name, i) {
    var foot = figure.byName[name], s = (i ? 1 : -1) * FIGURE_STAGGER.halfStance;
    var to = rise.feet[i].set(weight.x + _right.x * s + _ahead.x * FIGURE_STEADY.heel, p.y - height + 0.042,
      weight.z + _right.z * s + _ahead.z * FIGURE_STEADY.heel);
    var c = foot.body.translation(), at = standsAt(foot);
    footX += at.x / 2; footZ += at.z / 2;
    out[i] = Math.hypot(to.x - c.x, to.z - c.z);
    if (out[i] < near) under++;
    return foot;
  });
  // Both slide in while its hips are down. Once it is up off them, the foot further out steps in.
  feet.forEach(function (foot, i) {
    var to = rise.feet[i], c = foot.body.translation();
    if (rise.tall < R.kneelHeight - 0.05) guideFoot(foot.body, to);
    else if (out[i] > 0.12 && out[i] >= out[1 - i] && rise.tall < 0.85) {
      to.y += Math.min(R.stepLift, out[i]);
      guideFoot(foot.body, to);
    } else to.set(c.x, c.y, c.z);
  });
  // Off its knees first if it has to, so that its feet can come through.
  if (rise.t > R.tuck && lean > 0.6) {
    rise.tall = Math.max(rise.tall, Math.min(under === 2 ? FIGURE_STEADY.height : R.kneelHeight, rise.tall + R.speed * PHYS_DT));
  }
  figure.tall = rise.tall;
  bendLegs(figure, height, _right);

  // The hidden push.
  var on = figure.brace * PHYS_DT / 2, sure = under === 2 && rise.tall >= R.kneelHeight ? 1 : 0;
  var fx = (footX - weight.x) * R.slide * sure - weight.vx * R.slideDrag;
  var fz = (footZ - weight.z) * R.slide * sure - weight.vz * R.slideDrag;
  var k = Math.min(1, R.slideMax / (Math.hypot(fx, fz) || 1)) * on;
  var fy = Math.max(0, Math.min(R.liftMax, (rise.tall - height) * R.lift - weight.vy * R.liftDrag)) * on;
  _goal.setFromRotationMatrix(_m.makeBasis(_right, UP, _back.copy(_ahead).negate()));
  [pelvis, figure.byName.chest].forEach(function (limb) {
    limb.body.applyImpulse({ x: fx * k, y: fy, z: fz * k }, true);
    var r = limb.body.rotation(), w = limb.body.angvel(), b = boatState.angVel;
    _q.set(-r.x, -r.y, -r.z, r.w).premultiply(_goal);
    var half = Math.acos(Math.min(1, Math.abs(_q.w))), sin = Math.max(1e-4, Math.sin(half));
    _turn.set(_q.x, _q.y, _q.z).multiplyScalar((_q.w < 0 ? -1 : 1) * 2 * half / sin * R.turn);
    _turn.x -= (w.x - b.x) * R.turnDrag; _turn.y -= (w.y - b.y) * R.turnDrag; _turn.z -= (w.z - b.z) * R.turnDrag;
    limb.body.applyTorqueImpulse(_turn.clampLength(0, R.turnMax).multiplyScalar(on), true);
  });
  if (height > 0.9 && lean > 0.93) stand(figure);
  return true;
}
