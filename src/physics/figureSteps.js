/**
 * @module physics/figureSteps
 * The braced figure's feet: when its weight heads past them it steps to catch it,
 * and once steady it brings them back under itself. A step is one foot swinging to
 * a spot on the deck, with both legs bent to reach where their feet are.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_STAGGER, FIGURE_STEADY } from "../config/figure.js";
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
  var headX = weight.x + weight.vx * G.foresee, headZ = weight.z + weight.vz * G.foresee;
  var pastX = headX - (at[0].x + at[1].x) / 2, pastZ = headZ - (at[0].z + at[1].z) / 2;
  var past = Math.hypot(pastX, pastZ);
  var isSteady = Math.hypot(weight.vx, weight.vz) < G.steadySpeed && past < G.reach;
  figure.calm = isSteady ? figure.calm + PHYS_DT : 0;
  if (figure.calm > G.recover) figure.stagger = 0;

  if (figure.step) swing(figure, G);
  if (!figure.step && feet.length === 2 && figure.brace === 1) {
    var off = SIDES.map(function (name, i) {
      var s = sideOf(name) * G.halfStance;
      return Math.hypot(headX + _right.x * s - at[i].x, headZ + _right.z * s - at[i].z);
    });
    var catching = past > G.reach;
    if (catching && (past > G.lost || figure.stagger >= G.most)) return false;
    if (catching || (isSteady && Math.max(off[0], off[1]) > G.tidy)) {
      // The foot further from where it belongs; if there is little in it, not the same one twice.
      var pick = Math.abs(off[0] - off[1]) < 0.06 ? 1 - figure.lastFoot : off[0] > off[1] ? 0 : 1;
      begin(figure, pick, catching, headX, headZ, pastX / (past || 1), pastZ / (past || 1), weight, height);
    }
    figure.striding = !!figure.step || Math.max(off[0], off[1]) > G.tidy;
  }
  bendLegs(figure, height);
  return true;
}

function begin(figure, pick, catching, headX, headZ, dirX, dirZ, weight, height) {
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
    foot: foot, pick: pick, t: 0,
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
  step.t += PHYS_DT / G.time;
  var u = Math.min(1, step.t), ease = u * u * (3 - 2 * u);
  step.now = boatLocalToWorldPoint(_v.lerpVectors(step.from, step.to, ease), step.now || new THREE.Vector3());
  step.now.y += G.lift * Math.sin(Math.PI * u);
  var c = foot.translation(), v = foot.linvel(), deck = boatPointVelocityWorld(c);
  _v.set((step.now.x - c.x) * G.guide - (v.x - deck.x) * G.guideDrag,
    (step.now.y - c.y) * G.guide - (v.y - deck.y) * G.guideDrag,
    (step.now.z - c.z) * G.guide - (v.z - deck.z) * G.guideDrag).clampLength(0, G.guideMax).multiplyScalar(PHYS_DT);
  foot.applyImpulse({ x: _v.x, y: _v.y, z: _v.z }, true);
  if (step.t >= 1.15) figure.step = null;
}

/** While striding, aim each leg's joints so its foot is where it stands or swings to. */
function bendLegs(figure, height) {
  // Measured as if its hips were level, so that the joints also bring them level.
  var p = figure.byName.pelvis.body.translation();
  figure.joints.forEach(function (made) {
    var kind = made.b.limb.kind;
    if (kind !== "thigh" && kind !== "shin" && kind !== "foot") return;
    if (!figure.striding && !figure.step) { made.axes.forEach(function (axis) { axis.aim = axis.stand; }); return; }
    var foot = figure.byName[(made.side > 0 ? "right " : "left ") + "foot"];
    var swinging = figure.step && figure.step.foot === foot && figure.step.now;
    _v.copy(swinging ? figure.step.now : foot.body.translation()).sub(p);
    if (!swinging) _v.y -= FIGURE_STEADY.height - height;   // reach down, so it stands up tall
    var side = _v.x * _right.x + _v.z * _right.z - HIP.x * made.side;
    var ahead = _v.x * _right.z - _v.z * _right.x - ANKLE_BACK, down = HIP.y - ANKLE_UP - _v.y;
    var far = Math.max(0.45, Math.min(THIGH + SHIN - 0.002, Math.hypot(side, down, ahead)));
    var knee = Math.PI - Math.acos((THIGH * THIGH + SHIN * SHIN - far * far) / (2 * THIGH * SHIN));
    var pitch = Math.atan2(ahead, down) + Math.asin(Math.min(1, SHIN * Math.sin(knee) / far));
    var roll = Math.atan2(side, down);
    var aim = kind === "thigh" ? [pitch, 0, roll] : kind === "shin" ? [-knee] : [knee - pitch, 0, -roll];
    made.axes.forEach(function (axis, i) { axis.aim = Math.max(axis.lo, Math.min(axis.hi, aim[i])); });
  });
}
