/**
 * @module physics/figureBalance
 * The figure on its feet: when it braces and when it goes limp, and the hidden
 * steadying push that helps its joints keep it up. The push is limited and needs
 * a foot on the floor, so a hard enough shove always wins. Stepping to catch
 * itself is in figureSteps.js, reacting to hits and falling in figureHits.js.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_BRACE, FIGURE_MOTION, FIGURE_NURSE, FIGURE_PAIN, FIGURE_RISE, FIGURE_STEADY } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { physicsState } from "../state/physics.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";
import { heldAsWhole } from "./figure.js";
import { feelHit, newHits, firmness, startFall, stepFall, stepHits, struck } from "./figureHits.js";
import { stepMotion, wantedInWorld } from "./figureMotion.js";
import { hurt, hurting, landed, newPain, numb, nurse, stepCurl, stepJolt, stepPain } from "./figurePain.js";
import { stepRise } from "./figureRise.js";
import { stepFeet } from "./figureSteps.js";
import { followOrder } from "./figureWalk.js";

var STOOD = 0.98;   // m, how high the recordings have its hips when it just stands
var BOUNCE = 1.5;   // stopping it dead is 1, throwing it straight back 2
var UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
var _up = new THREE.Vector3(), _spine = new THREE.Vector3(), _turn = new THREE.Vector3();
var _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _side = new THREE.Vector3();

/** Muscles off, at once, and for at least `daze` seconds. */
export function goLimp(figure, daze) {
  figure.braced = false;
  figure.brace = 0;
  figure.ready = figure.offFeet = figure.blow = figure.stagger = 0;
  figure.step = null;
  figure.striding = false;
  figure.rise = figure.wriggle = figure.fall = null;
  figure.hits = newHits();
  figure.motion.arms = 0;
  figure.pain.down = null;
  figure.pain.jolt.left = figure.pain.jolt.step = 0;
  figure.lie = figure.go.x = figure.go.z = figure.spin = figure.pace = figure.lookOff = figure.sure = 0;
  figure.motion.face = null;
  figure.motion.after = 0;
  figure.carry[0] = figure.carry[1] = 0;
  figure.planted[0] = figure.planted[1] = null;
  figure.motion.walk = figure.motion.turn = figure.motion.legs = 0;
  figure.tall = FIGURE_STEADY.height;
  figure.daze = daze || 0;
}
/**
 * A blow on one of its limbs, in N·s. One hit lands over several steps and limbs,
 * so they add up and fade. Its feet are meant to be hit by the floor. `by` is the
 * loose object that hit it, if one did: contact forces overshoot when thin walls
 * dig in, so it counts for no more than its own weight and speed can deliver.
 */
export function knockFigure(prop, blow, by, part) {
  var figure = prop.figure, B = FIGURE_BRACE, up = figure.braced || figure.rise;
  if (!by) landed(figure, prop);
  if (!by && (!figure.braced || prop.limb.kind === "foot")) return;   // lying on the deck is no blow
  var vx = by ? part.preRelVx - prop.preRelVx : 0, vy = by ? part.preRelVy - prop.preRelVy : 0, vz = by ? part.preRelVz - prop.preRelVz : 0;
  var brings = by ? by.mass * Math.hypot(vx, vy, vz) : Infinity;
  var foot = prop.limb.kind === "foot";   // it kicks things all the time: that may hurt, but never knocks it over
  if (up && !foot) figure.blow = Math.min(figure.blow + blow, Math.max(figure.blow, brings * BOUNCE));
  var much = 0, at = by && part.body.translation(), spot = by && struck(figure, prop, at);
  // What it bumps into itself does not hurt.
  if (by && Math.hypot(part.preRelVx, part.preRelVy, part.preRelVz) > FIGURE_PAIN.moving) {
    much = hurt(figure, prop, by, at, spot[0], spot[1], Math.min(brings, 2 * (up && !foot ? figure.blow : blow)), flat(vx, vz));
  }
  if (!up) { if (figure.wriggle && much) goLimp(figure); return; }
  if (figure.blow > (figure.rise ? FIGURE_RISE.knock : B.floor) || much > FIGURE_PAIN.outcold) {
    if (figure.braced) numb(figure);   // out cold
    goLimp(figure, B.daze);
  } else if (figure.rise) { if (much > FIGURE_PAIN.recoils) goLimp(figure); } else if (figure.blow > B.knock || much > FIGURE_PAIN.fells ||
    spot && spot[0] === "leg" && much > FIGURE_PAIN.fellsLeg) startFall(figure, vx, vz);
  else if (by && !foot) feelHit(figure, spot, Math.max(figure.blow, much), vx, vz, at);
}
function speedOf(weight) { return Math.hypot(weight.vx, weight.vy, weight.vz); }
function flat(x, z) {
  var far = Math.hypot(x, z);
  return far < 0.5 ? { x: 0, z: 0 } : { x: x / far, z: z / far };
}

/** Back where it started: lying there until handled or called. */
export function layDown(figure) {
  goLimp(figure);
  figure.pain = newPain();
  figure.resting = true;
  figure.order = figure.arrived = figure.blocked = false;
}

/** How far straight below a point the nearest thing that is not the figure is. */
export function floorBelow(from, reach) { return clearance(from, DOWN, reach); }
/** How far from a point the nearest solid thing that is not the figure is, along a direction. */
export function clearance(from, dir, reach) {
  var RAPIER = globalThis.RAPIER;
  var hit = physicsState.world.castRay(new RAPIER.Ray(from, dir), reach, true,
    undefined, undefined, undefined, undefined, function (collider) {
      var meta = physicsState.colliderMeta.get(collider.handle);
      return !!meta && !(meta.prop && meta.prop.figure);
    });
  return hit ? hit.timeOfImpact : Infinity;
}
function upOf(prop, out) {
  var r = prop.body.rotation();
  return out.copy(UP).applyQuaternion(_q.set(r.x, r.y, r.z, r.w));
}

export function stepBalance(figure) {
  var B = FIGURE_BRACE, pelvis = figure.byName.pelvis, chest = figure.byName.chest;
  figure.daze = Math.max(0, figure.daze - PHYS_DT);
  figure.blow *= 1 - PHYS_DT / B.knockFade;
  if (pelvis.inWater) numb(figure);
  stepPain(figure, figure.fall ? 2 : figure.braced && figure.stagger > 0 && figure.calm < 0.25 ? 1 : 0,
    !!figure.fall || !figure.braced && hurting(figure) && !heldAsWhole(pelvis) && speedOf(weightOf(figure, pelvis)) > FIGURE_NURSE.settled);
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

/** It cannot save itself: down it goes. In your hands it just goes limp. */
function topple(figure, weight) {
  if (heldAsWhole(figure.byName.pelvis)) goLimp(figure, FIGURE_BRACE.daze);
  else startFall(figure, weight.vx, weight.vz);
}

/** On its feet, muscles on. */
export function stand(figure) {
  figure.braced = true;
  figure.resting = false;
  figure.rise = figure.wriggle = null;
  figure.offFeet = 0;
  figure.tall = FIGURE_STEADY.height;
}

/** Where a foot carries the weight: under its ankle, not in the middle of its sole. */
export function standsAt(foot) {
  var r = foot.body.rotation(), c = foot.body.translation();
  _up.set(0, 0, 1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).setY(0).setLength(FIGURE_STEADY.heel);
  return { x: c.x + _up.x, y: c.y, z: c.z + _up.z };
}

/** Where its weight is, and how it moves over the deck. */
export function weightOf(figure, pelvis) {
  var w = { x: 0, z: 0, vx: 0, vy: 0, vz: 0 }, mass = 0;
  figure.limbs.forEach(function (limb) {
    var c = limb.body.translation(), v = limb.body.linvel(), m = limb.mass;
    w.x += c.x * m; w.z += c.z * m; w.vx += v.x * m; w.vy += v.y * m; w.vz += v.z * m; mass += m;
  });
  for (var key in w) w[key] /= mass;
  var deck = boatPointVelocityWorld(pelvis.body.translation());
  w.vx -= deck.x; w.vy -= deck.y; w.vz -= deck.z;
  return w;
}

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
