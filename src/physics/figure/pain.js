/**
 * @module physics/figure/pain
 * What hurts the figure and where. Every painful hit leaves a sore spot; loose things hurt it, and
 * so does the floor. Hit hard or often enough a spot goes on aching for minutes. How much a hit hurts
 * is not how hard it pushes: a wrench on the head weighs little. What it does about it: nurse.js.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_LAND, FIGURE_NURSE, FIGURE_PAIN } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { goLimp } from "./state.js";
import { heldAsWhole } from "../../interaction/handHelpers.js";
import { boatPointVelocityWorld } from "../boatPhysics.js";
import { bodyTurn } from "./body.js";
import { limbSpot } from "./hits.js";

var _q = new THREE.Quaternion(), _v = new THREE.Vector3();

/**
 * A loose object hit it. `force` is what it brought, N·s; `where` and `side` what that is on
 * the body. Returns how much it hurts, 0 if no more than it did: about what the same blow to the chest by something blunt would weigh.
 */
export function hurt(figure, prop, by, at, where, side, force, push) {
  var P = FIGURE_PAIN, pain = figure.pain, much = force * P[where] * ((by.tuning && by.tuning.hurts) || 1);
  var sore = pain.sores.find(function (s) { return s.by === by && pain.clock - s.seen < P.same; });
  var before = sore ? sore.pain : 0;
  if (sore) sore.seen = pain.clock;
  if (much <= before || much < P.felt) return 0;   // brushing past something else on its way down
  if (sore && (sore.where !== where || sore.side !== side)) {   // it was only touched there first
    sore.ache -= sore.pain;
    sore.left = 0; sore.by = null;
    sore = null;
  }
  if (!sore) {
    // Hit there again, it is the same spot, and aches the more.
    var old = pain.sores.find(function (s) { return s.where === where && s.side === side; });
    sore = { where: where, side: side, limb: null, at: new THREE.Vector3(), out: new THREE.Vector3(), pain: 0,
      ache: old ? old.ache : 0, w: old ? old.w : 0, by: by, seen: pain.clock };
    place(figure, sore, prop, at);
    pain.sores = [sore].concat(pain.sores.filter(function (s) { return s !== old; }));
    before = 0;
  }
  sore.ache = Math.min(P.acheMost, sore.ache + much - before);
  sore.pain = much;
  sore.all = sore.left = Math.min(P.longest, P.shortest + (much - P.felt) * P.lasts);
  if (figure.braced && (push.x || push.z)) {
    var more = (jolt(much) - jolt(before)) * (where === "head" ? P.joltHead : 1);
    pain.jolt.x = push.x; pain.jolt.z = push.z; pain.jolt.left += more;
    if (more > 0) pain.jolt.step = P.stepIn;
  }
  sort(pain);
  return much;
}

/** How much a spot asks for a hand: what only aches counts for less. */
export function weigh(sore) { return Math.max(sore.left > 0 ? sore.pain : 0, sore.ache * FIGURE_PAIN.aching); }

/** The worst first, and no more than it can keep in mind. */
function sort(pain) {
  pain.sores.sort(function (a, b) { return weigh(b) - weigh(a); });
  pain.sores.length = Math.min(pain.sores.length, FIGURE_PAIN.spots);
}

/** Is anything hurting right now, not just aching? */
export function hurting(figure) { return figure.pain.sores.some(function (s) { return s.left > 0; }); }

/** Nothing hurts for the moment (it is out cold, or in the sea); what aches will ache. */
export function numb(figure) {
  figure.pain.sores.forEach(function (s) { s.left = 0; });
  figure.pain.jolt.left = figure.pain.jolt.step = 0;
}

/** How hard it nurses a spot, 0..1: bent over at first, straightening slowly, then for minutes a little. */
export function nursed(sore) {
  var P = FIGURE_PAIN, now = sore.left > 0 ? Math.min(1, sore.pain / P.worst) * Math.min(1, 0.25 + 1.5 * sore.left / sore.all) : 0;
  return sore.w * Math.max(now, aches(sore) * FIGURE_NURSE.aching);
}

export function aches(sore) { return sore.ache > FIGURE_PAIN.mild ? Math.min(1, sore.ache / FIGURE_PAIN.worst) : 0; }

/** How much further than the blow itself a hit throws it, N·s: it recoils from the pain. */
function jolt(pain) {
  var P = FIGURE_PAIN;
  return Math.max(0, Math.min(1, (pain - P.recoils) / 2)) * Math.min(P.joltMost, P.jolt + (pain - P.recoils) * P.joltMore);
}

/**
 * The floor, a wall or a rail stopped one of its limbs. How hard it landed is what counts, not
 * its weight; an ordinary fall, caught with its hands, does not hurt.
 */
export function landed(figure, prop) {
  var kind = prop.limb.kind, F = FIGURE_LAND[kind], pain = figure.pain;
  if (!F || figure.resting || figure.rise || figure.wriggle || pain.down || heldAsWhole(prop)) return;
  var c = prop.body.translation(), v = prop.body.linvel(), deck = boatPointVelocityWorld(c);
  _v.set(prop.preRelVx - v.x + deck.x, prop.preRelVy - v.y + deck.y, prop.preRelVz - v.z + deck.z);   // what it lost
  var speed = _v.length();
  if (speed <= F.from) return;
  var at = _v.multiplyScalar(0.5 / speed).add(c), spot = limbSpot(prop, at), much = (speed - F.from) * F.hurts;
  hurt(figure, prop, prop, new THREE.Vector3().copy(at), spot[0], spot[1], much / FIGURE_PAIN[spot[0]], { x: 0, z: 0 });
  if (kind === "head" && speed > FIGURE_LAND.outcold) {
    goLimp(figure, FIGURE_LAND.cold);
    pain.cold = FIGURE_LAND.cold;
  }
}

/** Where on the body that is: the nearest point of a limb there to the thing that hit it, or the nearest a hand gets. */
function place(figure, sore, prop, at) {
  var names = { head: ["head"], chest: ["chest"], belly: ["pelvis", "chest"], arm: [sore.side + "upper arm", sore.side + "forearm"],
    leg: [sore.side + "thigh", sore.side + "shin"] }[sore.where], best = Infinity;
  names.forEach(function (name) {
    var limb = figure.byName[name], near = limb.body.collider(0).projectPoint(at, false);
    if (!near) return;
    var far = Math.hypot(near.point.x - at.x, near.point.y - at.y, near.point.z - at.z);
    if (far >= best) return;
    best = far;
    sore.limb = limb;
    var c = limb.body.translation();
    bodyTurn(limb, _q).invert();
    sore.at.set(near.point.x - c.x, near.point.y - c.y, near.point.z - c.z).applyQuaternion(_q);
  });
  if (!sore.limb) sore.limb = prop;
  var kind = sore.limb.limb.kind, x = sore.at.x > 0 ? 1 : -1;
  sore.shin = kind === "shin";
  sore.back = !!sore.limb.limb.torso && sore.at.z > 0.04;
  // Its hands go round the limb, not through it.
  sore.out.copy(sore.at);
  if (kind !== "head") sore.out.y = 0;
  var armHit = prop.limb.kind === "upper arm";   // something wide may touch its back as well
  if (sore.where === "arm") x = sore.side === "right " ? 1 : -1;
  else if (armHit) x = prop.limb.side;
  if (kind === "upper arm" && sore.at.z > 0.01 || kind === "chest" && sore.back && (armHit || sore.at.y > -0.02 && Math.abs(sore.at.x) > 0.1)) {
    // The back of a shoulder: the other hand comes over the top of it, not round behind its back.
    if (sore.where !== "arm") { sore.where = "arm"; sore.side = x > 0 ? "right " : "left "; }
    sore.limb = figure.byName.chest;
    sore.back = false;
    sore.at.set(0.19 * x, 0.16, 0);
    sore.out.set(0, 1, -0.4);
  } else if (kind === "forearm" && sore.at.z > 0) {
    sore.at.z *= -1; sore.out.z *= -1;
  } else if (kind === "head" && sore.at.z > 0.03) {
    sore.at.set(0.08 * x, sore.at.y, 0.03);   // round the side of its head
    sore.out.set(x, 0, 0.3);
  } else if (sore.back) {
    sore.at.x = x * Math.max(0.08, Math.abs(sore.at.x));
    sore.out.set(x * 0.6, 0, 0.8);
  }
  if (sore.out.lengthSq() < 1e-6) sore.out.set(0, 0, -1);
  sore.out.normalize();
}

/** How sore it is, 0..1: how much of its strength goes into that. */
export function soreness(figure) {
  return figure.pain.sores.reduce(function (most, sore) { return Math.max(most, sore.left > 0 ? sore.w : nursed(sore)); }, 0);
}

/**
 * Time passes: spots stop hurting, later aching. `tumbling`: it is still falling, and only gathers
 * what hurts.
 */
export function stepSores(figure, tumbling) {
  var N = FIGURE_NURSE, P = FIGURE_PAIN, pain = figure.pain;
  pain.clock += PHYS_DT;
  if (pain.cold > 0) { pain.cold -= PHYS_DT; numb(figure); }
  pain.low = 0; pain.slow = 1;
  // Having trouble staying up it straightens: bent over it would never find its balance.
  var upright = figure.stagger > 2 && !hurting(figure);
  pain.bent = figure.braced ? Math.max(0, Math.min(1, pain.bent + (upright ? -1 : 1) * PHYS_DT / N.bend)) : 0;
  // Until it has its feet under it again.
  pain.shaken = figure.braced && (pain.jolt.step > 0 || figure.stagger > 0 && (pain.shaken || hurting(figure) ||
    figure.stagger > 2 && pain.sores.length > 0 && !heldAsWhole(figure.byName.pelvis)));
  if (pain.sores.length) {
    var ended = false;
    pain.sores.forEach(function (sore) {
      if (pain.clock - sore.seen < N.notice && !sore.w) return;
      if (sore.left > 0 && !tumbling) { sore.left -= PHYS_DT; ended = ended || sore.left <= 0; }
      sore.ache = Math.max(0, sore.ache - P.fades * PHYS_DT);
      sore.w = Math.max(0, Math.min(1, sore.w + (sore.left > 0 || aches(sore) ? PHYS_DT / N.bend : -PHYS_DT / N.easeOff)));
    });
    pain.sores = pain.sores.filter(function (sore) { return sore.left > 0 || sore.w > 0 || aches(sore); });
    if (ended) sort(pain);
  }
}

/** The recoil, over a moment, on its hips and chest. */
export function stepJolt(figure) {
  var j = figure.pain.jolt;
  j.step = Math.max(0, j.step - PHYS_DT);
  if (j.left <= 0) return;
  var now = Math.min(j.left, FIGURE_PAIN.joltMost * PHYS_DT / FIGURE_PAIN.joltTime);
  j.left -= now;
  [figure.byName.pelvis, figure.byName.chest].forEach(function (limb) {
    limb.body.applyImpulse({ x: j.x * now / 2, y: 0, z: j.z * now / 2 }, true);
  });
}
