/**
 * @module physics/figure/steps
 * The braced figure's feet: when its weight heads past them it steps to catch it,
 * and once steady it puts them back beside each other. A step is one foot swinging to
 * a spot on the deck, with both legs bent to reach where their feet are. Walking or
 * turning, the recording places the feet instead; standing, they stay planted.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_MOTION, FIGURE_PAIN, FIGURE_STAGGER, FIGURE_STEADY, FIGURE_WALK } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { boatLocalToWorldPoint, boatPointVelocityWorld, boatWorldToLocalPoint } from "../boatPhysics.js";
import { floorBelow, standsAt } from "./body.js";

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
  // Speed and sway it means to have are no reason to catch itself.
  var m = figure.motion, sure = figure.sure;
  _v.set(1, 0, 0).applyQuaternion(m.facing);
  var leanX = _v.x * m.side * sure * (1 - m.legs), leanZ = _v.z * m.side * sure * (1 - m.legs);
  var go = figure.go, slipX = weight.vx - go.x - _v.x * m.sway * sure, slipZ = weight.vz - go.z - _v.z * m.sway * sure;
  var headX = weight.x - leanX + slipX * G.foresee, headZ = weight.z - leanZ + slipZ * G.foresee;
  var jolt = figure.pain.jolt;
  if (jolt.step > 0 && !figure.stagger) {   // hurt, it steps back from it, needed or not
    headX += jolt.x * FIGURE_PAIN.stepBack; headZ += jolt.z * FIGURE_PAIN.stepBack;
  }
  var pastX = headX - (at[0].x + at[1].x) / 2, pastZ = headZ - (at[0].z + at[1].z) / 2;
  var past = Math.hypot(pastX, pastZ);
  var gone = past;
  // Undisturbed it may stand on either foot: only leaving the line between them counts.
  var lineX = at[1].x - at[0].x, lineZ = at[1].z - at[0].z;
  var along = Math.max(0, Math.min(1, ((headX - at[0].x) * lineX + (headZ - at[0].z) * lineZ) / (lineX * lineX + lineZ * lineZ || 1)));
  past = Math.min(past, past + (Math.hypot(headX - at[0].x - lineX * along, headZ - at[0].z - lineZ * along) + 0.03 - past) * sure);
  // Walking, its feet are a stride apart as they should be: what counts is how far off that it is.
  var legs = m.legs, calm = G.reach + FIGURE_MOTION.ease * sure, reach = calm + (FIGURE_MOTION.reach - calm) * legs;
  if (legs) {
    _v.copy(m.feet[0]).add(m.feet[1]).multiplyScalar(0.5).applyQuaternion(m.facing);
    var c = hips.translation(), l = figure.byName["left foot"].body.translation(), f = figure.byName["right foot"].body.translation();
    past += (Math.hypot(slipX * G.foresee + c.x + _v.x - (l.x + f.x) / 2, slipZ * G.foresee + c.z + _v.z - (l.z + f.z) / 2) - past) * legs;
  }
  var isSteady = Math.hypot(slipX, slipZ) < G.steadySpeed && past < reach;
  figure.calm = isSteady ? figure.calm + PHYS_DT : 0;
  if (figure.calm > G.recover) figure.stagger = 0;

  if (figure.step) swing(figure, G);
  if (!figure.step && figure.motion.legs > 0.3) carryFeet(figure, height);
  else figure.carry[0] = figure.carry[1] = 0;
  if (!figure.step && feet.length === 2 && figure.brace === 1) {
    var catching = past > reach;
    // Catching itself its feet go under its weight; otherwise a foot is tidied beside the other
    // one, not under a body that sways, or it would wander about.
    var middle = SIDES.map(function (name, i) {
      var s = sideOf(name) * FIGURE_MOTION.stance, other = at[1 - i];
      return catching ? { x: headX, z: headZ } : { x: other.x + _right.x * s, z: other.z + _right.z * s };
    });
    var off = SIDES.map(function (name, i) {
      var s = sideOf(name) * (catching ? G.halfStance : FIGURE_MOTION.stance);
      return Math.hypot(middle[i].x + _right.x * s - at[i].x, middle[i].z + _right.z * s - at[i].z);
    });
    if (catching && (gone > G.lost || figure.stagger >= G.most * (m.free < FIGURE_MOTION.untwist ? G.led : 1))) return false;
    var twist = SIDES.map(function (name) { return twistOf(figure.byName[name + "foot"]); });
    if (!catching && figure.motion.legs > 0.3) {
      // The recording has its feet.
    } else if (!catching && isSteady && Math.max(twist[0], twist[1]) > FIGURE_WALK.twist) {
      var turned = twist[0] > twist[1] ? 0 : 1;
      begin(figure, turned, false, middle[turned].x, middle[turned].z, 0, 0, weight, height, FIGURE_WALK.time);
    } else if (catching || (isSteady && Math.max(off[0], off[1]) > G.tidy)) {
      // The foot further from where it belongs; if there is little in it, not the same one twice.
      var pick = Math.abs(off[0] - off[1]) < 0.06 ? 1 - figure.lastFoot : off[0] > off[1] ? 0 : 1;
      if (!catching) {   // the one that carries less, so it comes up beside the other
        var bear = at.map(function (a) { return Math.hypot(a.x - headX, a.z - headZ); });
        if (Math.abs(bear[0] - bear[1]) > 0.03) pick = bear[0] > bear[1] ? 0 : 1;
      }
      begin(figure, pick, catching, middle[pick].x, middle[pick].z, pastX / (gone || 1), pastZ / (gone || 1), weight, height, G.time);
    }
    figure.striding = !!figure.step || Math.max(off[0], off[1]) > G.tidy;
  }
  plantFeet(figure, feet);
  bendLegs(figure, height, _right);
  return true;
}

/**
 * Just standing, each foot stays where it was set down: its legs aim at where it is, so
 * without this every sway would shift it a little. Dragged further off, it stays there instead.
 */
function plantFeet(figure, feet) {
  var M = FIGURE_MOTION, still = !figure.step && !figure.stagger && figure.motion.legs < 0.3;
  SIDES.forEach(function (name, i) {
    var foot = figure.byName[name + "foot"], c = foot.body.translation();
    if (!still || feet.indexOf(foot) < 0) { figure.planted[i] = null; return; }
    if (!figure.planted[i]) figure.planted[i] = boatWorldToLocalPoint(c, new THREE.Vector3());
    boatLocalToWorldPoint(figure.planted[i], _v).sub(c).setY(0);
    if (_v.length() > M.dragged) { figure.planted[i] = null; return; }
    var v = foot.body.linvel(), deck = boatPointVelocityWorld(c);
    _v.multiplyScalar(M.plant); _v.x -= (v.x - deck.x) * M.plantDrag; _v.z -= (v.z - deck.z) * M.plantDrag;
    foot.body.applyImpulse(_v.clampLength(0, M.plantMax).multiplyScalar(PHYS_DT), true);
  });
}

/** Walking or turning, bring the foot that is in the air to where the recording has it, clear of the floor. */
function carryFeet(figure, height) {
  var m = figure.motion, M = FIGURE_MOTION, hips = figure.byName.pelvis.body.translation();
  ["left foot", "right foot"].forEach(function (name, i) {
    var feet = m.feet[1 - i], up = m.swing[1 - i], ease = PHYS_DT / 0.05;
    figure.carry[i] += Math.max(-ease, Math.min(ease, up - figure.carry[i]));
    // Up from the floor rather than down from its hips, which may have sagged.
    var to = figure.carryTo[i].copy(feet).applyQuaternion(m.facing).add(hips);
    to.y = hips.y - height + 0.042 + m.lift[1 - i] + M.clear * figure.carry[i];
    if (figure.carry[i] > 0.05) guideFoot(figure.byName[name].body, to, figure.carry[i] * M.carry);
  });
}

/** How far a foot points away from its hips, in radians. */
function twistOf(foot) {
  var r = foot.body.rotation();
  _v.set(1, 0, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).setY(0);
  return _v.angleTo(_right);
}

function begin(figure, pick, catching, headX, headZ, dirX, dirZ, weight, height, time) {
  var G = FIGURE_STAGGER, foot = figure.byName[SIDES[pick] + "foot"], from = foot.body.translation();
  var hipY = figure.byName.pelvis.body.translation().y, s = sideOf(SIDES[pick]) * (catching ? G.halfStance : FIGURE_MOTION.stance);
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
    foot: foot, pick: pick, catching: catching, t: 0, time: time,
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
function guideFoot(foot, to, part) {
  var G = FIGURE_STAGGER, c = foot.translation(), v = foot.linvel(), deck = boatPointVelocityWorld(c);
  _v.set((to.x - c.x) * G.guide - (v.x - deck.x) * G.guideDrag,
    (to.y - c.y) * G.guide - (v.y - deck.y) * G.guideDrag,
    (to.z - c.z) * G.guide - (v.z - deck.z) * G.guideDrag).clampLength(0, G.guideMax).multiplyScalar(PHYS_DT * (part || 1));
  foot.applyImpulse({ x: _v.x, y: _v.y, z: _v.z }, true);
}

/**
 * Aim each leg's joints so its foot is where it stands
 * or swings to. `right` is the level direction to its right.
 */
function bendLegs(figure, height, right) {
  // Measured as if its hips were level, so that the joints also bring them level.
  var p = figure.byName.pelvis.body.translation();
  figure.joints.forEach(function (made) {
    var kind = made.b.limb.kind;
    if (kind !== "thigh" && kind !== "shin" && kind !== "foot") return;
    var foot = figure.byName[(made.side > 0 ? "right " : "left ") + "foot"], carried = figure.carry[made.side > 0 ? 1 : 0] > 0.05;
    var swinging = figure.step && figure.step.foot === foot && figure.step.now;
    _v.copy(swinging ? figure.step.now : carried ? figure.carryTo[made.side > 0 ? 1 : 0] : foot.body.translation()).sub(p);
    if (!swinging && !carried) _v.y -= figure.tall - height;   // reach down, so it stands up tall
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
