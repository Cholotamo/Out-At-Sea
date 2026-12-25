/**
 * @module physics/figurePain
 * What hurts, and what the figure does about it: every painful hit leaves a sore spot,
 * which it holds with whatever hands can get there, bent over it on its feet or curled up
 * on the deck. The worst spots get its hands, and a hand stays where it is unless something
 * clearly worse comes along. Loose things hurt it, and so does the floor. Hit hard or often
 * enough a spot goes on aching for minutes, and it holds that getting up and walking too. How much a
 * hit hurts is not how hard it pushes: a wrench on the head weighs little.
 */

import { THREE } from "../lib/three.js";
import { FIGURE_LAND, FIGURE_NURSE, FIGURE_PAIN, FIGURE_RISE } from "../config/figure.js";
import { PHYS_DT } from "../config/interaction.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { boatState } from "../state/boat.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";
import { heldAsWhole } from "./figure.js";
import { floorBelow, goLimp } from "./figureBalance.js";
import { limbSpot } from "./figureHits.js";
import { bodyTurn } from "./figureMotion.js";

var X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
var SIDES = ["right ", "left "];
// From the joints in config/figure.js: shoulder from the middle of the chest, upper arm, elbow to palm.
var SHOULDER = { x: 0.215, y: 0.13 }, UPPER = 0.29, LOWER = 0.37, PALM = 0.16;
var _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _best = new THREE.Quaternion(), _chest = new THREE.Quaternion(), _body = new THREE.Quaternion();
var _v = new THREE.Vector3(), _to = new THREE.Vector3(), _dir = new THREE.Vector3(), _pole = new THREE.Vector3(), _hold = new THREE.Vector3();
var _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

function newHand() { return { want: null, since: 0, sore: null, w: 0, off: 0, rest: false }; }

export function newPain() {
  return {
    // What hurts or still aches, worst first: { where, side, limb and at (where to hold it, in that limb's own
    // frame, hanging and facing -z), out (away from it there), back, shin, pain (of the last hit), all and left (s it hurts),
    // ache (of all hits there, wearing off), w (0..1), by (what hit it), seen }.
    sores: [], clock: 0,
    // What each hand (right, left) is meant to hold, since when (s), what it is on, how surely (`w`), and whether it rests.
    hands: [newHand(), newHand()],
    // The jolt a hit still has to give it, N·s over the deck, and s it still wants to step back from it.
    jolt: { x: 0, z: 0, left: 0, step: 0 },
    // Lying curled up: { t, side }. How much lower it stands and slower it walks for the pain,
    // how far it has bent over since it stood up, and whether a hit has it staggering still.
    // `cold`: s it still lies out cold, feeling nothing.
    down: null, bent: 0, low: 0, slow: 1, shaken: false, cold: 0
  };
}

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
function weigh(sore) { return Math.max(sore.left > 0 ? sore.pain : 0, sore.ache * FIGURE_PAIN.aching); }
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
function nursed(sore) {
  var P = FIGURE_PAIN, now = sore.left > 0 ? Math.min(1, sore.pain / P.worst) * Math.min(1, 0.25 + 1.5 * sore.left / sore.all) : 0;
  return sore.w * Math.max(now, aches(sore) * FIGURE_NURSE.aching);
}
function aches(sore) { return sore.ache > FIGURE_PAIN.mild ? Math.min(1, sore.ache / FIGURE_PAIN.worst) : 0; }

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

/** Can that hand (0 right, 1 left) get there at all, as a person would? */
function reaches(figure, i, sore) {
  if (sore.where === "arm") return sore.side !== SIDES[i];
  if (sore.back) return (sore.limb.limb.kind === "pelvis" || sore.at.y < -0.08) && (sore.at.x > 0 ? 0 : 1) === i;
  if (sore.where === "head" && sore.at.z > 0.02) return (sore.at.x > 0 ? 0 : 1) === i;
  return !sore.shin || !!figure.pain.down;
}
/** The hand it would rather use. */
function handFor(sore) {
  var near = sore.limb.limb.side ? (sore.limb.limb.side > 0 ? 0 : 1) : sore.at.x > 0 ? 0 : 1;
  return sore.where === "chest" || sore.where === "arm" ? 1 - near : near;
}
/** Bad enough for both hands? */
function needsBoth(sore) {
  return sore.left > 0 && (sore.where === "belly" || sore.shin || sore.pain > FIGURE_PAIN.both);
}

/**
 * Which hand goes where. A hand keeps to its spot unless something clearly worse has none, and
 * not at once unless that is far worse; the two never swap.
 */
function chooseHands(figure) {
  var pain = figure.pain, hands = pain.hands, N = FIGURE_NURSE;
  hands.forEach(function (hand, i) {
    hand.since += PHYS_DT;
    if (hand.want && (pain.sores.indexOf(hand.want) < 0 || !reaches(figure, i, hand.want))) send(hand, null);
  });
  if (figure.rise && hands[0].want && hands[1].want) send(hands[lighter(hands)], null);   // it pushes itself up with that one
  [0, 1].sort(function (a, b) { return !!hands[a].want - !!hands[b].want; }).forEach(function (i) {
    var hand = hands[i], other = hands[1 - i], now = hand.want;
    if (figure.rise && other.want) return;
    var extra = now && now === other.want && lighter(hands) === i;
    if (now && now === other.want && !extra) return;
    var worst = pain.sores.find(function (sore) {
      if (sore === now || sore === other.want || !reaches(figure, i, sore) || pain.clock - sore.seen < N.notice) return false;
      return other.want || handFor(sore) === i || !reaches(figure, 1 - i, sore);   // else the other, free one takes it
    });
    var more = worst && now && !extra ? weigh(worst) / weigh(now) : Infinity;
    if (worst && (more > N.farWorse || more > N.worse && hand.since > N.stay)) send(hand, worst);
    else if (!now && other.want && needsBoth(other.want) && reaches(figure, i, other.want)) send(hand, other.want);
    else if (extra && !needsBoth(now)) send(hand, null);
  });
}
/** Of two hands that hold something, the one that can better be spared. */
function lighter(hands) {
  var a = hands[0].want, b = hands[1].want;
  if (a === b) return 1 - handFor(a);
  return weigh(a) < weigh(b) ? 0 : 1;
}
function send(hand, sore) { hand.want = sore; hand.since = 0; hand.rest = false; }

/**
 * Time passes: spots stop hurting, later aching. `busy`: 1 its arms are needed to balance, 2 to break a
 * fall. `tumbling`: it is still falling, and only gathers what hurts.
 */
export function stepPain(figure, busy, tumbling) {
  var N = FIGURE_NURSE, P = FIGURE_PAIN, pain = figure.pain, up = figure.braced || !!figure.rise;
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
  if (up || pain.down) chooseHands(figure);
  else pain.hands.forEach(function (hand) { if (hand.want) send(hand, null); });   // it has other worries: it feels what is worst once it lies still
  var spare = busy && pain.hands[0].want && pain.hands[1].want ? lighter(pain.hands) : -1;
  pain.hands.forEach(function (hand, i) {
    var sore = hand.want, other = pain.hands[1 - i];
    // Staggering, the hand on what hurts most stays there and the other one balances.
    var want = sore && busy < 2 && !(busy && (i === spare || sore.left <= 0)) && !armHeld(figure, SIDES[i]);
    // What only aches it lets go of now and then, more often as it wears off, and never with both hands at once.
    hand.rest = !!want && sore.left <= 0 && !figure.rise && (hand.rest || !other.rest) &&
      hand.since / N.again % 1 > N.keeps + aches(sore);
    // To another spot it lets go, moves over and then takes hold.
    if (hand.sore !== sore && hand.w <= 0 && sore) hand.sore = sore;
    var on = want && !hand.rest && hand.sore === sore;
    hand.w = Math.max(0, Math.min(1, hand.w + (on ? 1 : -1) * PHYS_DT / N.reach));
    var off = sore && sore === other.want ? (i ? -1 : 1) * (sore.where === "belly" ? -0.05 : 0.05) : 0;   // side by side
    hand.off += Math.max(-0.005, Math.min(0.005, off - hand.off));
  });
}
function armHeld(figure, side) {
  return !!(holdForProp(figure.byName[side + "forearm"]) || holdForProp(figure.byName[side + "upper arm"]));
}

/** How surely the hand on that side (1 right, -1 left) is held to a sore spot. */
export function handFirm(figure, side) { return figure.pain.hands[side > 0 ? 0 : 1].w; }

/** How sore it is, 0..1: how much of its strength goes into that. */
export function soreness(figure) {
  return figure.pain.sores.reduce(function (most, sore) { return Math.max(most, sore.left > 0 ? sore.w : nursed(sore)); }, 0);
}

/** On its feet: bent over what hurts, a hand on it. Changes the pose its muscles aim for. */
export function nurse(figure) {
  var pain = figure.pain, turns = figure.motion.turns, m = figure.motion, bend = 0, nod = 0, arch = 0, roll = 0;
  pain.sores.forEach(function (sore) {
    var k = nursed(sore) * pain.bent, way = FIGURE_NURSE[sore.where];
    // Hit in the back it arches; out of reach there, it rolls its shoulders.
    if (sore.back) { arch = Math.max(arch, way.bend * k * 0.3); if (!reaches(figure, 0, sore) && !reaches(figure, 1, sore)) roll = Math.max(roll, 0.12 * k); }
    else bend = Math.max(bend, way.bend * k);
    nod = Math.max(nod, way.nod * k);
    pain.low = Math.max(pain.low, way.low * k);
    pain.slow = Math.min(pain.slow, 1 - way.slow * k);
    if (sore.where === "leg") {   // it hardly dares to stand on it
      pain.low += FIGURE_NURSE.dip * k * m.swing[sore.side === "right " ? 1 : 0] * m.walk;
    }
  });
  bend = bend || -arch;
  if (bend || nod || roll) {
    turns.chest.multiply(_q.setFromAxisAngle(X, -bend)).multiply(_q.setFromAxisAngle(Z, roll * Math.sin(pain.clock * 3)));
    turns.head.multiply(_q.setFromAxisAngle(X, -bend * 0.5 - nod));
  }
  layHands(figure);
}

/** Bring its hands to what they hold, in whatever pose its muscles aim for. */
export function layHands(figure) {
  var chest = figure.byName.chest, c = chest.body.translation();
  bodyTurn(chest, _chest);
  figure.pain.hands.forEach(function (hand, i) {
    if (!hand.w || !hand.sore) return;
    var sore = hand.sore, limb = sore.limb, b = limb.body.translation();
    bodyTurn(limb, _body);
    // Rubbing it a little; two hands side by side.
    _to.copy(sore.at).addScaledVector(sore.out, 0.04);
    _to.x += hand.off;
    _to.y += 0.015 * Math.sin(figure.pain.clock * 8);
    _to.applyQuaternion(_body).add(b).sub(c).applyQuaternion(_p.copy(_chest).invert());
    // Never round behind its back, except to its own side of it.
    var side = i ? -1 : 1, most = _to.x * side > 0.02 ? 0.2 : _to.y > 0.12 ? 0.06 : -0.04, close = _to.z <= most;
    _to.z = Math.min(_to.z, most);
    if (close) grip(figure.byName[SIDES[i] + "forearm"], limb, _dir.copy(_to).applyQuaternion(_chest).add(c), hand.w * figure.brace);
    reachFor(figure.motion.turns, side, _to, hand.w * hand.w * (3 - 2 * hand.w));
  });
}

/**
 * Palm and sore spot pull at each other once they are close, like magnets: the hand settles on
 * it and stays there as the limb moves. As much on the one as on the other, so it moves nothing else.
 */
function grip(arm, limb, to, part) {
  to = _hold.copy(to);
  var N = FIGURE_NURSE, a = arm.body.translation(), b = limb.body.translation();
  _y.set(0, -PALM, 0).applyQuaternion(bodyTurn(arm, _q));   // from the middle of the forearm
  _x.copy(_y).add(a);
  _z.copy(to).sub(_x);
  var far = _z.length();
  if (far > N.near) return;
  _dir.copy(to).sub(b);
  speedAt(limb, _dir, _v); speedAt(arm, _y, _pole);
  _z.multiplyScalar(N.pull).addScaledVector(_v.sub(_pole), N.pullDrag).clampLength(0, N.pullMost);
  _z.multiplyScalar(part * Math.min(1, 2 - 2 * far / N.near) * PHYS_DT);
  arm.body.applyImpulseAtPoint({ x: _z.x, y: _z.y, z: _z.z }, _x, true);
  limb.body.applyImpulseAtPoint({ x: -_z.x, y: -_z.y, z: -_z.z }, _x, true);   // both at the palm, or it would turn it
}
function speedAt(limb, from, out) {
  var v = limb.body.linvel(), w = limb.body.angvel();
  return out.set(w.x, w.y, w.z).cross(from).add(v);
}

/**
 * Bend an arm so that its hand is at a point, given in the chest's own frame. The elbow may go
 * anywhere round the line from shoulder to hand: where it twists the arm least, and not inside the body.
 */
function reachFor(turns, side, to, part) {
  _dir.copy(to); _dir.x -= SHOULDER.x * side; _dir.y -= SHOULDER.y;
  var far = Math.max(0.24, Math.min(UPPER + LOWER - 0.005, _dir.length())), best = Infinity, bend = 0;
  _dir.normalize();
  var a = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + far * far - LOWER * LOWER) / (2 * UPPER * far))));
  _pole.set(side, -0.3, 0).addScaledVector(_dir, -(side * _dir.x - 0.3 * _dir.y)).normalize();
  for (var i = -4; i <= 4; i++) {
    _v.copy(_pole).applyAxisAngle(_dir, i * 0.4);
    _y.copy(_dir).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a)).normalize();   // shoulder to elbow
    _z.copy(_dir).multiplyScalar(far).addScaledVector(_y, -UPPER).normalize();                  // elbow to hand
    var angle = Math.acos(Math.max(-1, Math.min(1, _z.dot(_y)))), inside = Math.max(0, 0.05 - _y.x * side) + Math.max(0, _y.z - 0.6);
    // The elbow turns about its own x, towards its own -z.
    _z.addScaledVector(_y, -_z.dot(_y)).normalize().negate();
    _p.setFromUnitVectors(DOWN, _y);
    _y.negate();
    _x.crossVectors(_y, _z);
    _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    var cost = _q.angleTo(_p) + 4 * inside + 0.1 * Math.abs(i);
    if (cost < best) { best = cost; bend = angle; _best.copy(_q); }
  }
  _best.premultiply(turns.chest);
  var name = side > 0 ? "right " : "left ";
  turns[name + "upper arm"].slerp(_best, part);
  turns[name + "forearm"].slerp(_best.multiply(_p.setFromAxisAngle(X, bend)), part);
}

/** Lying there in pain: curled round it. Returns whether it is. `able`: not held, dangling or afloat. */
export function stepCurl(figure, weight, able) {
  var N = FIGURE_NURSE, pain = figure.pain, down = pain.down, pelvis = figure.byName.pelvis, chest = figure.byName.chest;
  if (!hurting(figure) || !able) {
    if (down) {
      goLimp(figure);
      if (able) figure.lie = FIGURE_RISE.wait - N.after;
    }
    return false;
  }
  var p = pelvis.body.translation();
  if (!down) {
    if (floorBelow(p, 0.45) === Infinity || Math.hypot(weight.vx, weight.vy, weight.vz) > N.settled) return false;
    var worst = pain.sores[0];
    worst.left = worst.all = Math.max(worst.left, Math.min(N.longest, N.shortest + worst.pain * 0.06));
    bodyTurn(pelvis, _body);
    // The way it already lies more, else whichever foot it stepped with last.
    var lean = _v.copy(X).applyQuaternion(_body).y;
    down = pain.down = { t: 0, side: Math.abs(lean) > 0.15 ? Math.sign(lean) : figure.lastFoot ? 1 : -1 };
  }
  down.t += PHYS_DT;
  var left = Math.max.apply(null, pain.sores.map(function (s) { return s.left; }));
  figure.brace = Math.max(0, Math.min(1, down.t / N.curl, left / N.easeOff)) * N.firm;
  figure.sure = figure.brace;
  var turns = figure.motion.turns, curl = { bend: 0, nod: 0, hip: [0, 0], knee: [0, 0] };
  // Landed on its heels it would sit there balled up: its legs only draw up once it is over.
  bodyTurn(pelvis, turns.pelvis);
  var over = Math.max(0, Math.min(1, (0.8 - _v.copy(UP).applyQuaternion(turns.pelvis).y) / 0.3));
  pain.sores.forEach(function (sore, n) {
    if (sore.left <= 0) return;
    var way = N.lying[sore.back ? "chest" : sore.where], k = n ? 0.6 : 1;
    curl.bend = Math.max(curl.bend, way.bend * k * (sore.back ? -0.3 : 1)); curl.nod = Math.max(curl.nod, way.nod * k);
    [0, 1].forEach(function (i) {
      var bad = sore.where === "leg" && sore.side === SIDES[i];   // that knee up to its chest
      curl.hip[i] = Math.max(curl.hip[i], (bad ? N.lying.kneeUp.hip : way.hip) * k);
      curl.knee[i] = Math.max(curl.knee[i], (bad ? N.lying.kneeUp.knee : way.knee) * k);
    });
  });
  turns.chest.copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, -curl.bend));
  turns.head.copy(turns.chest).multiply(_q.setFromAxisAngle(X, -curl.nod));
  SIDES.forEach(function (side, i) {
    turns[side + "thigh"].copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, curl.hip[i] * over));
    turns[side + "shin"].copy(turns[side + "thigh"]).multiply(_q.setFromAxisAngle(X, -curl.knee[i] * over));
    turns[side + "foot"].copy(turns[side + "shin"]);
    turns[side + "upper arm"].copy(turns.chest).multiply(_q.setFromAxisAngle(X, 0.5));
    turns[side + "forearm"].copy(turns[side + "upper arm"]).multiply(_q.setFromAxisAngle(X, 1.2));
  });
  layHands(figure);
  rock(figure, down, pelvis, chest, p);
  return true;
}

/** On its side for the belly, else rocking a little; not where there is somewhere to roll off. */
function rock(figure, down, pelvis, chest, p) {
  var N = FIGURE_NURSE, safe = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(function (way) {
    return floorBelow({ x: p.x + way[0] * 0.6, y: p.y + 0.1, z: p.z + way[1] * 0.6 }, 0.7) < Infinity;
  });
  if (!safe) return;
  bodyTurn(pelvis, _body);
  var lean = _v.copy(X).applyQuaternion(_body).y;
  // About its own length, up on the side it chose.
  var over = figure.pain.sores.some(function (s) { return s.where === "belly" && !s.back; });
  var want = over ? Math.max(-1, Math.min(1, (down.side * 0.95 - lean) * 2)) * N.roll : 0;
  want += N.rock * Math.sin(down.t * 3);
  // Turning about its spine lifts its right side by cos of how far the spine is from level.
  _dir.copy(UP).applyQuaternion(_body);
  var lifts = _to.crossVectors(_dir, _v).y;   // how fast lean grows per rad/s about the spine
  if (over) want = Math.sign(lifts || 1) * want;
  [pelvis, chest].forEach(function (limb) {
    var v = limb.body.angvel(), b = boatState.angVel;
    var now = (v.x - b.x) * _dir.x + (v.y - b.y) * _dir.y + (v.z - b.z) * _dir.z;
    var t = Math.max(-1, Math.min(1, (want - now) / 2)) * N.torque * figure.brace * PHYS_DT / 2;
    limb.body.applyTorqueImpulse({ x: _dir.x * t, y: _dir.y * t, z: _dir.z * t }, true);
  });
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
