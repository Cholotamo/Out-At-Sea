/**
 * @module physics/figureBalance
 * The figure on its feet: when it braces and when it goes limp, and the hidden
 * steadying push that helps its joints keep it up. The push is limited and needs
 * a foot on the floor, so a hard enough shove always wins.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_BRACE, FIGURE_STEADY } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { boatState } from "../state/boat.js";
import { physicsState } from "../state/physics.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";

var UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
var _up = new THREE.Vector3(), _spine = new THREE.Vector3(), _turn = new THREE.Vector3();
var _q = new THREE.Quaternion();

/** Muscles off, at once, and for at least `daze` seconds. */
export function goLimp(figure, daze) {
  figure.braced = false;
  figure.brace = 0;
  figure.ready = figure.offFeet = figure.blow = 0;
  figure.daze = daze || 0;
}
/**
 * A blow on one of its limbs, in N·s. One hit lands over several steps and limbs,
 * so they add up and fade. Its feet are meant to be hit by the floor.
 */
export function knockFigure(prop, blow) {
  var figure = prop.figure;
  if (!figure.braced || prop.limb.kind === "foot") return;
  figure.blow += blow;
  if (figure.blow > FIGURE_BRACE.knock) goLimp(figure, FIGURE_BRACE.daze);
}

/** How far straight below a limb's middle the nearest thing that is not the figure is. */
function floorBelow(prop, reach) {
  var RAPIER = globalThis.RAPIER;
  var hit = physicsState.world.castRay(new RAPIER.Ray(prop.body.translation(), DOWN), reach, true,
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
  if (!figure.braced && lean < B.upright) { figure.ready = 0; return; }

  var feet = [figure.byName["left foot"], figure.byName["right foot"]].filter(function (foot) {
    return floorBelow(foot, B.footReach) < Infinity;
  });
  var height = floorBelow(pelvis, B.maxHeight + 0.2);

  if (!figure.braced) {
    var p = pelvis.body.translation(), v = pelvis.body.linvel(), deck = boatPointVelocityWorld(p);
    var ok = feet.length && height > B.minHeight && height < B.maxHeight &&
      Math.hypot(v.x - deck.x, v.y - deck.y, v.z - deck.z) < B.maxSpeed;
    figure.ready = ok ? figure.ready + PHYS_DT : 0;
    if (figure.ready < B.settle) return;
    figure.braced = true;
    figure.offFeet = 0;
  }
  figure.offFeet = feet.length ? 0 : figure.offFeet + PHYS_DT;
  if (lean < B.fallen || height < B.dropHeight || pelvis.inWater) { goLimp(figure, B.daze); return; }
  if (figure.offFeet > B.offFeet) { goLimp(figure); return; }   // lifted: ready again once set down
  figure.brace = Math.min(1, figure.brace + PHYS_DT / B.ramp);
  if (feet.length) steady(figure, feet, height, pelvis, chest);
}

function limited(value, max) { return Math.max(-max, Math.min(max, value)); }

/** The hidden push: weight over the feet, hips at standing height, torso upright. */
function steady(figure, feet, height, pelvis, chest) {
  var S = FIGURE_STEADY, on = figure.brace * PHYS_DT;
  var x = 0, z = 0, vx = 0, vy = 0, vz = 0, mass = 0;
  figure.limbs.forEach(function (limb) {
    var c = limb.body.translation(), v = limb.body.linvel(), m = limb.mass;
    x += c.x * m; z += c.z * m; vx += v.x * m; vy += v.y * m; vz += v.z * m; mass += m;
  });
  var footX = 0, footZ = 0;
  feet.forEach(function (foot) {
    var c = foot.body.translation();
    footX += c.x / feet.length; footZ += c.z / feet.length;
  });
  var deck = boatPointVelocityWorld(pelvis.body.translation());
  var fx = (footX - x / mass) * S.slide - (vx / mass - deck.x) * S.slideDrag;
  var fz = (footZ - z / mass) * S.slide - (vz / mass - deck.z) * S.slideDrag;
  var k = Math.min(1, S.slideMax / (Math.hypot(fx, fz) || 1)) * on / 2;
  var fy = Math.max(0, Math.min(S.liftMax, (S.height - height) * S.lift - (vy / mass - deck.y) * S.liftDrag)) * on / 2;
  [pelvis, chest].forEach(function (limb) {
    limb.body.applyImpulse({ x: fx * k, y: fy, z: fz * k }, true);
    var w = limb.body.angvel(), b = boatState.angVel;
    _turn.crossVectors(upOf(limb, _up), UP).multiplyScalar(S.turn);
    _turn.x -= (w.x - b.x) * S.turnDrag; _turn.y -= (w.y - b.y) * S.turnDrag; _turn.z -= (w.z - b.z) * S.turnDrag;
    _turn.multiplyScalar(limited(S.turnMax / (_turn.length() || 1), 1) * on / 2);
    limb.body.applyTorqueImpulse(_turn, true);
  });
}
