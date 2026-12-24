/**
 * @module physics/figureSteps
 * The braced figure's feet: when its weight heads past them it steps to catch it,
 * and once steady it brings them back under itself. A step is one foot swinging to
 * a spot on the deck, with both legs bent to reach where their feet are.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_STAGGER, FIGURE_STEADY, FIGURE_WALK } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatLocalToWorldPoint, boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { floorBelow, standsAt } from "./figureBalance.js";

// From the joints in config/figure.js, in the hips' own frame and in metres.
var HIP = { x: 0.09, y: -0.08 }, THIGH = 0.42, SHIN = 0.415, ANKLE_UP = 0.043, ANKLE_BACK = 0.05;
var _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _right = new THREE.Vector3();
var SIDES = ["left ", "right "];

function sideOf(name) { return name === "right " ? 1 : -1; }

/**
 * Decide on and carry out steps. `weight` is where its weight is and how it moves.
 * @returns {boolean} false when it is beyond saving
 */
export function stepFeet(figure, feet, weight, height) {
  var G = FIGURE_STAGGER, hips = figure.byName.pelvis.body, r = hips.rotation();
  _right.set(1, 0, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).setY(0).normalize();
  var at = SIDES.map(function (name) { return standsAt(figure.byName[name + "foot"]); });
  // Speed it means to have is no reason to catch itself.
  var go = figure.go, walking = Math.hypot(go.x, go.z), slipX = weight.vx - go.x, slipZ = weight.vz - go.z;
  var headX = weight.x + slipX * G.foresee, headZ = weight.z + slipZ * G.foresee;
  var pastX = headX - (at[0].x + at[1].x) / 2, pastZ = headZ - (at[0].z + at[1].z) / 2;
  var past = Math.hypot(pastX, pastZ);
  var reach = G.reach + walking * FIGURE_WALK.time * 0.75;   // walking, its feet are a stride apart
  var isSteady = Math.hypot(slipX, slipZ) < G.steadySpeed && past < reach;
  figure.calm = isSteady ? figure.calm + PHYS_DT : 0;
  if (figure.calm > G.recover) figure.stagger = 0;

  if (figure.step) swing(figure, G);
  if (!figure.step && feet.length === 2 && figure.brace === 1) {
    var off = SIDES.map(function (name, i) {
      var s = sideOf(name) * G.halfStance;
      return Math.hypot(headX + _right.x * s - at[i].x, headZ + _right.z * s - at[i].z);
    });
    var catching = past > reach;
    if (catching && (past > G.lost || figure.stagger >= G.most)) return false;
    var twist = SIDES.map(function (name) { return twistOf(figure.byName[name + "foot"]); });
    if (!catching && walking > 0.05) {
      // The foot that is behind goes to where its weight will be in half a stride's time.
      var lag = (at[0].x - at[1].x) * go.x + (at[0].z - at[1].z) * go.z, ahead = FIGURE_WALK.time * 1.5;
      begin(figure, Math.abs(lag) < 0.03 * walking ? 1 - figure.lastFoot : lag < 0 ? 0 : 1, false,
        headX + go.x * ahead, headZ + go.z * ahead, 0, 0, weight, height, FIGURE_WALK.time);
    } else if (!catching && isSteady && Math.max(twist[0], twist[1]) > FIGURE_WALK.twist) {
      begin(figure, twist[0] > twist[1] ? 0 : 1, false, headX, headZ, 0, 0, weight, height, FIGURE_WALK.time);
    } else if (catching || (isSteady && Math.max(off[0], off[1]) > G.tidy)) {
      // The foot further from where it belongs; if there is little in it, not the same one twice.
      var pick = Math.abs(off[0] - off[1]) < 0.06 ? 1 - figure.lastFoot : off[0] > off[1] ? 0 : 1;
      begin(figure, pick, catching, headX, headZ, pastX / (past || 1), pastZ / (past || 1), weight, height, G.time);
    }
    figure.striding = !!figure.step || walking > 0.05 || Math.max(off[0], off[1]) > G.tidy;
  }
  bendLegs(figure, height, _right);
  swingArms(figure, walking);
  return true;
}

/** How far a foot points away from its hips, in radians. */
function twistOf(foot) {
  var r = foot.body.rotation();
  _v.set(1, 0, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).setY(0);
  return _v.angleTo(_right);
}

/** Each arm goes with the opposite foot. */
function swingArms(figure, walking) {
  figure.joints.forEach(function (made) {
    if (made.b.limb.kind !== "upper arm") return;
    var other = figure.byName[(made.side > 0 ? "left " : "right ") + "foot"].body.translation();
    var same = figure.byName[(made.side > 0 ? "right " : "left ") + "foot"].body.translation();
    var lead = (other.x - same.x) * _right.z - (other.z - same.z) * _right.x;
    made.swing += ((walking > 0.05 ? lead * FIGURE_WALK.armSwing : 0) - made.swing) * 0.15;
  });
}

function begin(figure, pick, catching, headX, headZ, dirX, dirZ, weight, height, time) {
  var G = FIGURE_STAGGER, foot = figure.byName[SIDES[pick] + "foot"], from = foot.body.translation();
  var hipY = figure.byName.pelvis.body.translation().y, s = sideOf(SIDES[pick]) * G.halfStance;
  var extra = catching ? G.extra : 0, heel = FIGURE_STEADY.heel;   // `_right` turned a quarter is straight ahead
  var x = headX + dirX * extra + _right.x * s + _right.z * heel - weight.x;
  var z = headZ + dirZ * extra + _right.z * s - _right.x * heel - weight.z;
  var k = Math.min(1, G.long / (Math.hypot(x, z) || 1)), floor = height;
  // Nowhere to put it (over the side, up on something): step short of that.
  for (var tries = 0; tries < 3; tries++) {
    floor = floorBelow({ x: weight.x + x * k, y: hipY, z: weight.z + z * k }, height + 0.4);
    if (Math.abs(floor - height) < 0.3) break;
    k *= 0.5; floor = height;
  }
  figure.step = {
    foot: foot, pick: pick, t: 0, time: time,
    from: boatWorldToLocalPoint(from, new THREE.Vector3()),
    to: boatWorldToLocalPoint({ x: weight.x + x * k, y: hipY - floor + 0.042, z: weight.z + z * k }, new THREE.Vector3())
  };
  figure.lastFoot = pick;
  figure.steps++;
  if (catching) figure.stagger++;
}

/** Help the swinging foot along its arc; the leg's own joints aim there too. */
function swing(figure, G) {
  var step = figure.step, foot = step.foot.body;
  step.t += PHYS_DT / step.time;
  var u = Math.min(1, step.t), ease = u * u * (3 - 2 * u);
  step.now = boatLocalToWorldPoint(_v.lerpVectors(step.from, step.to, ease), step.now || new THREE.Vector3());
  step.now.y += G.lift * Math.sin(Math.PI * u);
  guideFoot(foot, step.now);
  if (step.t >= 1.15) figure.step = null;
}

/** A limited hidden pull that helps a foot to a point, riding along with the deck. */
export function guideFoot(foot, to) {
  var G = FIGURE_STAGGER, c = foot.translation(), v = foot.linvel(), deck = boatPointVelocityWorld(c);
  _v.set((to.x - c.x) * G.guide - (v.x - deck.x) * G.guideDrag,
    (to.y - c.y) * G.guide - (v.y - deck.y) * G.guideDrag,
    (to.z - c.z) * G.guide - (v.z - deck.z) * G.guideDrag).clampLength(0, G.guideMax).multiplyScalar(PHYS_DT);
  foot.applyImpulse({ x: _v.x, y: _v.y, z: _v.z }, true);
}

/**
 * While striding or getting up, aim each leg's joints so its foot is where it stands
 * or swings to. `right` is the level direction to its right.
 */
export function bendLegs(figure, height, right) {
  // Measured as if its hips were level, so that the joints also bring them level.
  var p = figure.byName.pelvis.body.translation();
  figure.joints.forEach(function (made) {
    var kind = made.b.limb.kind;
    if (kind !== "thigh" && kind !== "shin" && kind !== "foot") return;
    if (!figure.striding && !figure.step && !figure.rise) { made.axes.forEach(function (axis) { axis.aim = axis.stand; }); return; }
    var foot = figure.byName[(made.side > 0 ? "right " : "left ") + "foot"];
    var swinging = figure.step && figure.step.foot === foot && figure.step.now;
    _v.copy(swinging ? figure.step.now : figure.rise ? figure.rise.feet[made.side > 0 ? 1 : 0] : foot.body.translation()).sub(p);
    if (!swinging) _v.y -= figure.tall - height;   // reach down, so it stands up tall
    var side = _v.x * right.x + _v.z * right.z - HIP.x * made.side;
    var ahead = _v.x * right.z - _v.z * right.x - ANKLE_BACK, down = HIP.y - ANKLE_UP - _v.y;
    var far = Math.max(0.35, Math.min(THIGH + SHIN - 0.002, Math.hypot(side, down, ahead)));
    var knee = Math.PI - Math.acos((THIGH * THIGH + SHIN * SHIN - far * far) / (2 * THIGH * SHIN));
    var pitch = Math.atan2(ahead, down) + Math.asin(Math.min(1, SHIN * Math.sin(knee) / far));
    var roll = Math.atan2(side, down);
    var aim = kind === "thigh" ? [pitch, 0, roll] : kind === "shin" ? [-knee] : [knee - pitch, 0, -roll];
    made.axes.forEach(function (axis, i) { axis.aim = Math.max(axis.lo, Math.min(axis.hi, aim[i])); });
  });
}
