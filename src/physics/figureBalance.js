/**
 * @module physics/figureBalance
 * The figure on its feet: when it braces and when it goes limp, and the hidden
 * steadying push that helps its joints keep it up. The push is limited and needs
 * a foot on the floor, so a hard enough shove always wins. Stepping to catch
 * itself is in figureSteps.js.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_BRACE, FIGURE_RISE, FIGURE_STEADY } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { physicsState } from "../state/physics.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";
import { heldAsWhole } from "./figure.js";
import { stepRise } from "./figureRise.js";
import { stepFeet } from "./figureSteps.js";
import { followOrder } from "./figureWalk.js";

var BOUNCE = 1.5;   // stopping it dead is 1, throwing it straight back 2
var UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
var _up = new THREE.Vector3(), _spine = new THREE.Vector3(), _turn = new THREE.Vector3();
var _q = new THREE.Quaternion();

/** Muscles off, at once, and for at least `daze` seconds. */
export function goLimp(figure, daze) {
  figure.braced = false;
  figure.brace = 0;
  figure.ready = figure.offFeet = figure.blow = figure.stagger = 0;
  figure.step = null;
  figure.striding = false;
  figure.rise = null;
  figure.lie = figure.go.x = figure.go.z = figure.spin = 0;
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
  var figure = prop.figure;
  if (!(figure.braced || figure.rise) || prop.limb.kind === "foot") return;
  if (figure.rise && !by) return;   // it is still lying on the deck; that is no blow
  var most = by ? by.mass * BOUNCE * Math.hypot(part.preRelVx - prop.preRelVx,
    part.preRelVy - prop.preRelVy, part.preRelVz - prop.preRelVz) : Infinity;
  figure.blow = Math.min(figure.blow + blow, Math.max(figure.blow, most));
  if (figure.blow > (figure.rise ? FIGURE_RISE : FIGURE_BRACE).knock) goLimp(figure, FIGURE_BRACE.daze);
}

/** Back where it started: lying there until handled or called. */
export function layDown(figure) {
  goLimp(figure);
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

  if (!figure.braced) {
    var p = pelvis.body.translation(), v = pelvis.body.linvel(), deck = boatPointVelocityWorld(p);
    var ok = feet.length && height > B.minHeight && height < B.maxHeight &&
      Math.hypot(v.x - deck.x, v.y - deck.y, v.z - deck.z) < B.maxSpeed;
    figure.ready = ok ? figure.ready + PHYS_DT : 0;
    if (figure.ready < B.settle) return;
    stand(figure);
  }
  figure.offFeet = feet.length ? 0 : figure.offFeet + PHYS_DT;
  if (lean < B.fallen || height < B.dropHeight || pelvis.inWater) { goLimp(figure, B.daze); return; }
  if (figure.offFeet > B.offFeet) { goLimp(figure); return; }   // lifted: ready again once set down
  figure.brace = Math.min(1, figure.brace + PHYS_DT / B.ramp);
  var weight = weightOf(figure, pelvis);
  followOrder(figure);
  if (!stepFeet(figure, feet, weight, height)) { goLimp(figure, B.daze); return; }
  if (feet.length) steady(figure, feet, weight, height, pelvis, chest);
}

/** On its feet, muscles on. */
export function stand(figure) {
  figure.braced = true;
  figure.resting = false;
  figure.rise = null;
  figure.offFeet = 0;
  figure.tall = FIGURE_STEADY.height;
}

function limited(value, max) { return Math.max(-max, Math.min(max, value)); }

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

/** The hidden push: weight over the feet, hips at standing height, torso upright. */
function steady(figure, feet, weight, height, pelvis, chest) {
  var S = FIGURE_STEADY, on = figure.brace * PHYS_DT;
  var footX = 0, footZ = 0;
  feet.forEach(function (foot) {
    var c = standsAt(foot);
    footX += c.x / feet.length; footZ += c.z / feet.length;
  });
  // Mid-step it only slows down: its feet are not yet where its weight should go.
  var walking = figure.go.x || figure.go.z, slide = figure.step || walking ? 0 : S.slide;
  var fx = (footX - weight.x) * slide - (weight.vx - figure.go.x) * S.slideDrag;
  var fz = (footZ - weight.z) * slide - (weight.vz - figure.go.z) * S.slideDrag;
  var k = Math.min(1, S.slideMax / (Math.hypot(fx, fz) || 1)) * on / 2;
  var fy = Math.max(0, Math.min(S.liftMax, (S.height - height) * S.lift - weight.vy * S.liftDrag)) * on / 2;
  [pelvis, chest].forEach(function (limb) {
    limb.body.applyImpulse({ x: fx * k, y: fy, z: fz * k }, true);
    var w = limb.body.angvel(), b = boatState.angVel;
    _turn.crossVectors(upOf(limb, _up), UP).multiplyScalar(S.turn);
    _turn.x -= (w.x - b.x) * S.turnDrag; _turn.y -= (w.y - b.y - figure.spin) * S.turnDrag; _turn.z -= (w.z - b.z) * S.turnDrag;
    _turn.multiplyScalar(limited(S.turnMax / (_turn.length() || 1), 1) * on / 2);
    limb.body.applyTorqueImpulse(_turn, true);
  });
}
