/**
 * @module physics/vessels
 * What holds water: the kettle, the mug and the bucket, each an entry of `worldState.vessels`. Water leaves one over its rim, tilted
 * or knocked, or brim-full, and falls straight down as a stream (`pourInto`): into the open vessel under it, or onto the boat as
 * a puddle (`world/puddles.js`). None is lost on the way; it carries its heat, its colour and any powder along, and weighs. Powder in hot water makes coffee or tea of it. Under the water of a wider one or of the sea it fills, and what it holds mixes with that (`dip`). What runs over
 * at the player's mouth is drunk, without a sound. No fluid is simulated: a vessel
 * has an amount, and a stream is a line. Settings: `config/vessels.js`. Drawn by `render/vesselWater.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import { CATCH_UP, DIP, DRINK, HELD_LEAN, KNOCK, LEAST, STREAM_REACH, SWING, VESSELS } from "../config/vessels.js";
import { BREW, COOL_S, LIQUIDS } from "../config/water.js";
import { GROUPS_PROP_RIM, physicsState } from "../state/physics.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { heldUpBy, sipLean } from "../interaction/heldUp.js";
import { pocketHas } from "../interaction/pocket.js";
import { mouthPos } from "../player/eyes.js";
import { spillOnto } from "../world/puddles.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { holdOver, quatOf } from "./drawing.js";
import { seaAt } from "./floating.js";
import { colour, mixInto } from "./liquids.js";

var KINDS = ["coffee", "tea"], SEA_WATER = { heat: 0, color: LIQUIDS.water.color, strength: 0 };

/** Make a prop a vessel of this shape. Returns it, to be added to. */
export function addVessel(prop, shape) {
  var v = { prop: prop, shape: shape, litres: 0, heat: 0, color: [0, 0, 0], strength: 0, powder: { coffee: 0, tea: 0 }, shut: false, brim: 0, slop: 0, knock: 0, wasGoing: null,
    spilling: false, spillFall: 0, spillTo: null, drunk: false, sips: false, dipped: false, under: 0, runs: [], rim: new THREE.Vector3(),
    slosh: { at: new THREE.Vector3(), going: new THREE.Vector3(), was: null, fastest: 0, swung: 0, quiet: 0, out: false, step: 0 },
    fell: 0, fellBy: 0, fellAt: { x: 0, y: 0, z: 0 }, falling: false, splashIn: 0,
    dry: prop.mass, dryPart: 0, pockets: prop.pocketable };
  worldState.vessels.push(v);
  return v;
}
export function fullness(v) { return v.litres / v.shape.litres; }
function upOf(v) { return new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(v.prop.body)); }
/** How high the water stands in it, upright. */
export function levelIn(v) { return v.shape.floor + (v.shape.full - v.shape.floor) * fullness(v); }

/** With water or powder in it, it does not go in a pocket. */
function pocketOrNot(v) { v.prop.pocketable = v.pockets && !v.litres && !v.powder.coffee && !v.powder.tea; }
/** It weighs what is in it, low down. */
export function setLitres(v, litres) {
  if (litres === v.litres) return;
  var prop = v.prop;
  v.dryPart = v.dryPart || prop.colliders[0].mass();
  v.litres = litres;
  prop.colliders[0].setMass(v.dryPart + litres);
  prop.mass = v.dry + v.shape.shown * litres;   // the hand pulls by this: the rest hangs on it, and is felt
  pocketOrNot(v);
  prop.carryAt = litres && v.shape.handle || null;
  if (!litres) v.heat = v.strength = 0;
}
/** What `litres` of its water are: { heat, color, strength, powder (scoops still floating in it) }. The powder goes out of it here, the water does not. */
export function drawOff(v, litres) {
  var share = v.litres > 0 ? Math.min(1, litres / v.litres) : 0, powder = {};
  KINDS.forEach(function (k) { powder[k] = v.powder[k] * share; v.powder[k] -= powder[k]; });
  return { heat: v.heat, color: v.color, strength: v.strength, powder: powder };
}
function takeIn(v, litres, liquid) {
  var all = v.litres + litres, room = v.shape.litres - v.litres;
  if (all > 0) v.heat = (v.heat * v.litres + liquid.heat * litres) / all;
  mixInto(v, v.litres, litres, liquid);
  if (liquid.powder) KINDS.forEach(function (k) { v.powder[k] += liquid.powder[k]; });
  setLitres(v, v.litres + Math.min(room, litres));
  v.brim += Math.max(0, litres - room);
}

var ray = null;
function below(from, not, groups) {
  ray = ray || new globalThis.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  ray.origin = { x: from.x, y: from.y, z: from.z };
  var hit = physicsState.world.castRay(ray, STREAM_REACH, true, undefined, groups, undefined, not);
  return hit ? hit.timeOfImpact : STREAM_REACH;
}
/** How far below `from` a stream comes to the mouth of `v`, 0 if it starts inside; Infinity if it misses. */
function toMouth(v, from) {
  var up = upOf(v), s = v.shape;
  if (up.y < CATCH_UP || pocketHas(v.prop)) return Infinity;
  var off = new THREE.Vector3().copy(from).sub(v.prop.body.translation()), high = off.dot(up);
  if (high <= s.rim) {
    var r = s.r0 + (s.r1 - s.r0) * (high - s.floor) / (s.rim - s.floor);
    return high > s.floor - 0.01 && off.addScaledVector(up, -high).length() < r + 0.01 ? 0 : Infinity;
  }
  var fall = (high - s.rim) / up.y;
  off.y -= fall;
  return off.addScaledVector(up, -s.rim).length() < s.r1 ? fall : Infinity;
}
/** Is it at the player's mouth, or does it fall past it, with the head back? */
function toLips(from) {
  if (player.pitch < DRINK.from) return false;
  var off = new THREE.Vector3().copy(from).sub(mouthPos());
  return off.y > -DRINK.near && off.y < 0.5 && Math.hypot(off.x, off.z) < DRINK.near;
}
/** What a stream from here runs into: { vessel (null for none), fall (m), mouth (the player's) }. Loose things in the way only get wet. */
export function streamFrom(from, source) {
  var best = null, least = below(from, undefined, GROUPS_PROP_RIM) + 0.01;
  worldState.vessels.forEach(function (v) {
    var fall = v === source ? Infinity : toMouth(v, from);
    if (fall < least) { best = v; least = fall; }
  });
  if (least > 0.03 && toLips(from)) return { vessel: null, mouth: true, fall: 0 };
  if (!best || best.shut) return { vessel: best, fall: below(from, source ? source.prop.body : undefined) };
  return { vessel: best, fall: least + (best.shape.rim - levelIn(best)) * (least > 0 ? 1 : 0.3) };
}
/** Counted by the amount, however many mugs it was; water is only water. */
function drink(litres, liquid) {
  var d = worldState.drinks;
  d.litres += litres;
  if (liquid.strength > 0.1) d.brewed += litres;
  d.finished = Math.floor(d.brewed / VESSELS.mug.litres + 1e-6);
}
/** `litres` of what `drawOff()` gives fall from a point in the world. Returns what they ran into, as `streamFrom()`. */
export function pourInto(from, litres, liquid, source) {
  var to = streamFrom(from, source);
  if (to.mouth) drink(litres, liquid);
  else if (to.vessel && !to.vessel.shut) takeIn(to.vessel, litres, liquid);
  else {
    spillOnto(from, litres, liquid);
    if (source && !to.vessel && to.fall < STREAM_REACH) {
      source.fell += litres;
      source.fellBy = to.fall;
      source.fellAt = boatWorldToLocalPoint({ x: from.x, y: from.y - to.fall, z: from.z });
    }
  }
  return to;
}

/** Once per substep, before a lid may come off: has anything just been knocked? */
export function noteKnocks() {
  worldState.vessels.forEach(function (v) {
    v.knock = 0;
    if (holdForProp(v.prop) || pocketHas(v.prop)) { v.wasGoing = null; return; }
    var going = new THREE.Vector3().copy(v.prop.body.linvel());
    if (v.wasGoing) v.knock = going.distanceTo(v.wasGoing);
    v.wasGoing = going;
    if (v.knock < KNOCK.least) v.knock = 0;
    else v.slop = Math.max(v.slop, v.litres * Math.min(KNOCK.most, KNOCK.slop * v.knock));
  });
}

/** What it can keep, tilted so, l. */
function keepsAt(s, up, slant) {
  return up.y <= 0.01 ? 0 : s.litres * Math.max(0, Math.min(1, (s.rim - s.r1 * slant / up.y - s.floor) / (s.full - s.floor)));
}
/** What runs in over a rim so deep under water in one substep, l: a mere trickle at first. Lying on its side it takes as much of its hollow as is under. */
function comesIn(v, keeps, deep) {
  var s = v.shape;
  return Math.max(0, Math.min(Math.max(keeps, s.litres * v.under) - v.litres, s.fills * Math.pow(Math.min(1, deep / s.r1), 1.5) * PHYS_DT));
}
/** With its rim under water, of a wider vessel or the sea, it fills from there, and what it holds mixes with that. Upside down it holds only air. */
function dip(v) {
  var up = upOf(v), s = v.shape, was = v.dipped;
  v.dipped = false;
  if (v.shut || up.y < -0.2 || pocketHas(v.prop)) return;
  // The lowest of its rim.
  var slant = Math.sqrt(Math.max(0, 1 - up.y * up.y)), rim = new THREE.Vector3(0, -1, 0).addScaledVector(up, up.y);
  rim.setLength(slant < 0.03 ? 0 : s.r1).addScaledVector(up, s.rim).add(v.prop.body.translation());
  var sea = v.prop.inWater && !v.prop.afloatIn && seaAt(v.prop.body.translation()), swaps = v.litres * (1 - Math.exp(-DIP.mixes * PHYS_DT));
  if (sea) {
    if (rim.y >= sea.height(rim.x, rim.z)) return;
    v.dipped = true;
    drawOff(v, swaps);
    mixInto(v, v.litres - swaps, swaps, SEA_WATER);
    v.heat *= v.litres ? 1 - swaps / v.litres : 0;
    takeIn(v, comesIn(v, keepsAt(s, up, slant), sea.height(rim.x, rim.z) - rim.y), SEA_WATER);
    return;
  }
  worldState.vessels.forEach(function (w) {
    var o = w.shape, upW = upOf(w);
    if (w === v || w.shut || !w.litres || o.r0 <= s.r1 || upW.y < CATCH_UP) return;
    var off = rim.clone().sub(w.prop.body.translation()), high = off.dot(upW), under = levelIn(w) - high;
    if (under <= 0 || high < o.floor || off.addScaledVector(upW, -high).length() > o.r1) return;
    v.dipped = true;
    if (!was) w.slosh.swung = Math.max(w.slosh.swung, DIP.heard);
    swaps = Math.min(swaps, w.litres);
    if (swaps > 0) {
      var out = drawOff(v, swaps), back = drawOff(w, swaps), had = v.litres;
      setLitres(v, had - swaps);
      setLitres(w, w.litres - swaps);
      takeIn(v, swaps, back);
      takeIn(w, swaps, out);
    }
    // No lower than its rim is.
    var take = Math.min(comesIn(v, keepsAt(s, up, slant), under), under / (o.full - o.floor) * o.litres);
    if (take <= 0) return;
    var all = w.litres, liquid = drawOff(w, take);
    setLitres(w, all - take);
    takeIn(v, take, liquid);
  });
}

/** Over the lowest part of its rim: what it is too tilted to keep, what a knock threw up, and what no longer fits. */
function spill(v) {
  var up = upOf(v), s = v.shape, slant = Math.sqrt(Math.max(0, 1 - up.y * up.y));
  var keeps = keepsAt(s, up, slant);
  var hold = holdForProp(v.prop), flow = s.flow;
  // At the mouth until it is level again: after a quick look down the mug is still on its way there.
  var sips = !!hold && (sipLean(hold) > 0.05 || v.sips && slant > 0.15 && heldUpBy(hold) > 0.5);
  v.sips = sips;
  if (sips) {
    v.slop = 0;
    flow = DRINK.flow[0] + (DRINK.flow[1] - DRINK.flow[0]) * Math.min(1, Math.max(0, v.litres - keeps) / s.litres / DRINK.well);
    // The head is ahead of it, or it is held aside: it waits for the lips.
    if (slant < 0.03 || !toLips(new THREE.Vector3(0, -1, 0).addScaledVector(up, up.y).setLength(s.r1).addScaledVector(up, s.rim).add(v.prop.body.translation()))) keeps = s.litres;
  } else if (hold && up.y > Math.cos(HELD_LEAN)) { keeps = s.litres; v.slop = 0; }
  if (v.shut) { keeps = s.litres; v.slop = 0; }
  // Under water it keeps what lies below the water round it.
  if (v.dipped) { keeps = Math.max(keeps, s.litres * v.under); v.slop = 0; }
  v.slop = Math.min(v.slop, v.litres);
  var least = Math.min(keeps, v.litres - v.slop), out = Math.min(v.litres - least, flow * PHYS_DT);
  var spilling = out > 1e-6 || v.brim > 1e-6, ran = v.spilling;
  v.spilling = spilling;
  v.drunk = false;
  if (!spilling) { v.slop = 0; return; }
  v.slop = Math.max(0, v.slop - out);
  if (v.litres - out < LEAST) out = v.litres;
  var had = v.litres, liquid = drawOff(v, (out + v.brim) * had / (had + v.brim));
  setLitres(v, had - out);
  out = had - v.litres + v.brim;
  v.brim = 0;
  // Down the slope; standing straight, the way it always did before.
  var way = new THREE.Vector3(0, -1, 0).addScaledVector(up, up.y);
  if (slant < 0.03) way.copy(v.rim.lengthSq() ? v.rim : { x: 1, y: 0, z: 0 }).projectOnPlane(up);
  if (way.lengthSq() < 1e-8) way.set(1, 0, 0).projectOnPlane(up);
  way.normalize();
  if (s.outline) {
    // Not down its spout but beside it; standing straight, down its front.
    var turn = new THREE.Quaternion().copy(v.prop.body.rotation());
    if (slant < 0.03 && !ran) way.set(0, 0, 1);
    else way.applyQuaternion(turn.clone().invert());
    if (way.x > 0 && Math.abs(way.z) < 0.4) way.set(0.917, 0, way.z < 0 ? -0.4 : 0.4);
    way.applyQuaternion(turn);
  }
  v.runs = [];
  var r = slant < 0.6 ? s.lip : s.r1, y = s.rim;
  if (s.outline) {
    // Down its outside to where that is furthest out: from there on it curves in under itself.
    var o = s.outline, i = 0;
    function reach(p) { return p[0] * up.y + p[1] * slant; }
    o.forEach(function (p, k) { if (reach(p) > reach(o[i])) i = k; });
    r = o[i][0] + 0.003;
    y = o[i][1];
    v.runs = o.slice(0, i + 1);
  }
  v.rim.copy(way.multiplyScalar(r).addScaledVector(up, y));
  var to = pourInto(v.rim.clone().add(v.prop.body.translation()), out, liquid, v);
  v.spillFall = to.fall;
  v.spillTo = to.vessel;
  v.drunk = !!to.mouth;
}
/** Its water, hung like a pendulum from the middle of the vessel: `at`, how far it leans from the vessel's own up, in the world.
    `swung`: how hard the last swing was, as it turned back. For the sound; nothing is drawn or spilled by it. */
function swing(v) {
  var s = v.slosh, now = new THREE.Vector3().copy(v.prop.body.linvel()), up = upOf(v);
  if (!v.litres || up.y < 0.3 || pocketHas(v.prop)) { s.at.set(0, 0, 0); s.going.set(0, 0, 0); s.was = null; s.fastest = 0; return; }
  // Where still water would lie: against gravity and whatever the vessel is being pushed by.
  var lies = s.was ? now.clone().sub(s.was).divideScalar(9.81 * PHYS_DT) : new THREE.Vector3();
  lies.y += 1;
  lies.projectOnPlane(up);
  if (!s.was) s.at.copy(lies);
  s.was = now;
  s.at.projectOnPlane(up);
  s.going.addScaledVector(lies.sub(s.at), SWING.w * SWING.w * PHYS_DT).multiplyScalar(Math.exp(-SWING.damp * PHYS_DT))
    .projectOnPlane(up).clampLength(0, SWING.most * SWING.w);
  var step = Math.floor(player.bobPhase / Math.PI);
  if (step !== s.step && player.bobAmp > 0.3 && holdForProp(v.prop)) {
    var jolt = (SWING.step[0] + Math.random() * (SWING.step[1] - SWING.step[0])) * (step % 2 ? 1 : -1) * SWING.w;
    s.going.x += Math.cos(player.yaw) * jolt;
    s.going.z -= Math.sin(player.yaw) * jolt;
  }
  s.step = step;
  var before = s.going.dot(s.at);
  s.at.addScaledVector(s.going, PHYS_DT);
  s.fastest = Math.max(s.fastest, s.going.length() / SWING.w);
  if (before > 0) s.out = true;
  else if (s.out) { s.out = false; s.swung = Math.max(s.swung, s.fastest); s.fastest = 0; }
}
/** So many scoops fall into `v`; into nothing, they are lost. */
export function addPowder(v, kind, scoops) { if (v && !v.shut) v.powder[kind] += scoops; }
/** Powder in hot water becomes coffee or tea; in cold it stays as it is, and dry it falls out of what is turned over. */
function brew(v) {
  if (!v.litres && !v.shut && (v.powder.coffee || v.powder.tea) && upOf(v).y < 0.2) {
    var under = streamFrom(upOf(v).multiplyScalar(v.shape.rim).add(v.prop.body.translation()), v);
    KINDS.forEach(function (k) { addPowder(under.vessel, k, v.powder[k]); v.powder[k] = 0; });
  }
  KINDS.forEach(function (k) {
    if (!v.powder[k] || !v.litres || v.heat < BREW.heat) return;
    var goes = v.powder[k] < 0.02 ? v.powder[k] : v.powder[k] * (1 - Math.exp(-PHYS_DT / BREW.s));
    v.powder[k] -= goes;
    colour(v, v.litres, goes * LIQUIDS[k].strength * VESSELS.mug.litres, LIQUIDS[k].color);
  });
}
/** Once per substep, after the tap and the lid. */
export function stepVessels() {
  worldState.vessels.forEach(function (v) {
    if (!v.onFire) v.heat *= Math.exp(-PHYS_DT / COOL_S);
    if (v.shape.steady && holdForProp(v.prop)) v.prop.body.setAngularDamping(v.prop.heldAngDamp + v.shape.steady * fullness(v));
    if (v.shape.sloshes) swing(v);
    // At the mouth it hangs straight, not from its handle.
    var hold = v.prop.tuning.heldUp && holdForProp(v.prop);
    if (hold) holdOver(v.prop, hold, 0.7 * heldUpBy(hold));
    brew(v);
    dip(v);
    spill(v);
    pocketOrNot(v);
  });
}
function empty(v) {
  setLitres(v, 0);
  v.slop = v.brim = v.powder.coffee = v.powder.tea = 0;
}
/** Back where it starts, it is empty. */
export function emptyRespawned(prop) {
  worldState.vessels.forEach(function (v) { if (v.prop === prop) { empty(v); v.wasGoing = null; } });
}
