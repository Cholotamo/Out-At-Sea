/**
 * @module physics/figure/balance
 * The figure on its feet: when it braces and when it goes limp, and the hidden
 * steadying push that helps its joints keep it up. The push is limited and needs
 * a foot on the floor, so a hard enough shove always wins.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_BRACE, FIGURE_MOTION, FIGURE_NURSE, FIGURE_STEADY } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { boatState } from "../../state/boat.js";
import { goLimp, stand } from "./state.js";
import { heldAsWhole } from "../../interaction/handHelpers.js";
import { boatPointVelocityWorld } from "../boatPhysics.js";
import { floorBelow, standsAt, upOf, weightOf } from "./body.js";
import { stepFall, topple } from "./fall.js";
import { stepHands } from "./hands.js";
import { firmness, stepHits } from "./hits.js";
import { stepMotion, wantedInWorld } from "./motion.js";
import { nurse, stepCurl } from "./nurse.js";
import { hurting, numb, stepJolt, stepSores } from "./pain.js";
import { stepRise } from "./rise.js";
import { stepFeet } from "./steps.js";
import { followOrder } from "./walk.js";

var STOOD = 0.98;   // m, how high the recordings have its hips when it just stands
var UP = new THREE.Vector3(0, 1, 0);
var _up = new THREE.Vector3(), _spine = new THREE.Vector3(), _turn = new THREE.Vector3(), _side = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion();

export function stepBalance(figure) {
  var B = FIGURE_BRACE, pelvis = figure.byName.pelvis, chest = figure.byName.chest;
  figure.daze = Math.max(0, figure.daze - PHYS_DT);
  figure.blow *= 1 - PHYS_DT / B.knockFade;
  if (pelvis.inWater) numb(figure);
  var arms = figure.fall ? 2 : figure.braced && figure.stagger > 0 && figure.calm < 0.25 ? 1 : 0;
  stepSores(figure, !!figure.fall || !figure.braced && hurting(figure) && !heldAsWhole(pelvis) && speedOf(weightOf(figure, pelvis)) > FIGURE_NURSE.settled);
  stepHands(figure, arms);
  if (figure.fall) { stepFall(figure); return; }
  if (!figure.braced && !figure.rise && !figure.wriggle && (hurting(figure) || figure.pain.down)) {
    if (stepCurl(figure, weightOf(figure, pelvis), !heldAsWhole(pelvis) && !pelvis.inWater)) return;
  }
  if (!figure.braced && (figure.daze || pelvis.inWater)) return;
  // Mostly by its hips: straightening a chest that flops forward is the muscles' job.
  var lean = (2 * upOf(pelvis, _up).y + upOf(chest, _spine).y) / 3;
  if (heldAsWhole(pelvis)) figure.resting = false;
  if (!figure.braced && stepRise(figure, lean)) return;
  if (!figure.braced && lean < B.upright) { figure.ready = 0; return; }

  var feet = [figure.byName["left foot"], figure.byName["right foot"]].filter(function (foot) {
    return floorBelow(foot.body.translation(), B.footReach) < Infinity;
  });
  var height = floorBelow(pelvis.body.translation(), B.maxHeight + 0.2);
  // Something rolling between its legs is not the floor it stands on.
  if (figure.braced && feet.length) {
    var under = Math.min.apply(null, feet.map(function (foot) { return foot.body.translation().y; }));
    var tall = pelvis.body.translation().y - under + 0.042;
    if (tall > height + 0.1) height = tall;
  }

  if (!figure.braced) {
    var p = pelvis.body.translation(), v = pelvis.body.linvel(), deck = boatPointVelocityWorld(p);
    var ok = feet.length && height > B.minHeight && height < B.maxHeight &&
      Math.hypot(v.x - deck.x, v.y - deck.y, v.z - deck.z) < B.maxSpeed;
    figure.ready = ok ? figure.ready + PHYS_DT : 0;
    if (figure.ready < B.settle) return;
    stand(figure);
  }
  figure.offFeet = feet.length ? 0 : figure.offFeet + PHYS_DT;
  if (height < B.dropHeight || pelvis.inWater) { goLimp(figure, B.daze); return; }
  if (figure.offFeet > B.offFeet) { goLimp(figure); return; }   // lifted: ready again once set down
  figure.brace = Math.min(1, figure.brace + PHYS_DT / B.ramp);
  var weight = weightOf(figure, pelvis);
  if (lean < B.fallen) { topple(figure, weight); return; }
  followOrder(figure);
  stepHits(figure);
  stepJolt(figure);
  var catching = figure.stagger > 0 && figure.calm < 0.25;
  // Not while it catches itself, or dangles from your hands with its feet barely down.
  figure.sure = catching || !feet.length || height > figure.tall + 0.05 ? 0 : Math.min(1, figure.sure + PHYS_DT / FIGURE_MOTION.back);
  if (heldAsWhole(pelvis)) figure.motion.free = 0; else if (!catching) figure.motion.free += PHYS_DT;
  stepMotion(figure, catching);
  nurse(figure);
  figure.tall = FIGURE_STEADY.height + (figure.motion.tall - STOOD) * figure.sure - figure.pain.low;
  if (!stepFeet(figure, feet, weight, height)) { topple(figure, weight); return; }
  if (feet.length) steady(figure, feet, weight, height, pelvis, chest);
}

function speedOf(weight) { return Math.hypot(weight.vx, weight.vy, weight.vz); }

/**
 * The hidden push: weight over the feet, hips at the height and torso turned the way the
 * recording has them. Undisturbed it is strong enough to follow that closely; while it
 * staggers (`sure` 0) it is no stronger than it takes to stand.
 */
function steady(figure, feet, weight, height, pelvis, chest) {
  var S = FIGURE_STEADY, M = FIGURE_MOTION, on = figure.brace * PHYS_DT, m = figure.motion, sure = figure.sure;
  function mix(a, b) { return a + (b - a) * sure; }
  var footX = 0, footZ = 0, step = figure.step;
  // Tidying a foot it leans onto the other one.
  if (step && !step.catching && feet.length === 2) feet = feet.filter(function (foot) { return foot !== step.foot; });
  feet.forEach(function (foot) {
    var c = standsAt(foot);
    footX += c.x / feet.length; footZ += c.z / feet.length;
  });
  // To its right, over the deck: the recorded sway from foot to foot.
  _side.set(1, 0, 0).applyQuaternion(m.facing);
  var lean = step ? 0 : m.side * (1 - m.legs), sway = m.sway * sure;
  // Catching itself, mid-step it only slows down: its feet are not yet where its weight should go.
  var slide = step && step.catching ? 0 : mix(S.slide, M.slide) * (1 - m.legs), drag = mix(S.slideDrag, M.slideDrag);
  var fx = (footX + _side.x * lean - weight.x) * slide - (weight.vx - figure.go.x - _side.x * sway) * drag;
  var fz = (footZ + _side.z * lean - weight.z) * slide - (weight.vz - figure.go.z - _side.z * sway) * drag;
  var k = Math.min(1, mix(S.slideMax, M.slideMax) / (Math.hypot(fx, fz) || 1)) * on / 2;
  // Standing, its own legs carry more of it, or its feet would creep over the deck.
  var up = sure * m.legs, lift = S.lift + (M.lift - S.lift) * up, liftMax = S.liftMax + (M.liftMax - S.liftMax) * up;
  var fy = Math.max(0, Math.min(liftMax, (figure.tall - height) * lift - weight.vy * S.liftDrag)) * on / 2;
  [pelvis, chest].forEach(function (limb) {
    limb.body.applyImpulse({ x: fx * k, y: fy, z: fz * k }, true);
    var w = limb.body.angvel(), b = boatState.angVel, r = limb.body.rotation();
    _turn.crossVectors(upOf(limb, _up), UP).multiplyScalar(S.turn * (1 - sure));
    // The shortest way from how it is turned to how it should be.
    wantedInWorld(figure, limb, _q).multiply(_p.set(-r.x, -r.y, -r.z, r.w));
    var half = Math.acos(Math.min(1, Math.abs(_q.w))), sin = Math.max(1e-4, Math.sin(half));
    var pull = (_q.w < 0 ? -1 : 1) * 2 * half / sin * M.turn * sure, slow = mix(S.turnDrag, M.turnDrag);
    _turn.x += _q.x * pull - (w.x - b.x) * slow;
    _turn.y += _q.y * pull - (w.y - b.y - figure.spin) * slow;
    _turn.z += _q.z * pull - (w.z - b.z) * slow;
    var firm = firmness(figure, limb.limb.name);
    limb.body.applyTorqueImpulse(_turn.clampLength(0, mix(S.turnMax, M.turnMax)).multiplyScalar(on * firm / 2), true);
  });
}
