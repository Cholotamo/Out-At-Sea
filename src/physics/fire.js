/**
 * @module physics/fire
 * The lantern's oil and flame, the stove's fire, and the lighter that lights both. Once per
 * physics step: a lit lantern burns its oil, full, then low, then out; the stove burns as its
 * wheel lets it; a lighter held near one that is out opens, strikes, is drawn to its one place there
 * (`PLACES`) and leans in, and only there sets it alight. Filling the lantern is `physics/pour.js`. Drawn by
 * `render/lampLight.js`, `render/lighterFlame.js` and `render/stoveFire.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  DRAW,
  LAMP_BURN_S,
  LAMP_CATCH_LOW_S,
  LAMP_LOW,
  LAMP_LOW_OIL,
  FUSE,
  LANTERN
} from "../config/lantern.js";
import {
  LIGHTER,
  LIGHTER_AT_FUSE,
  LIGHTER_CATCH_S,
  LIGHTER_FAR,
  LIGHTER_LID_S,
  LIGHTER_NEAR,
  LIGHTER_STRIKE_S,
  LIGHTER_TOUCH
} from "../config/lighter.js";
import {
  FUEL_HIGH,
  FUEL_LOW,
  FUEL_SLACK,
  LIGHTER_AT_RING,
  RING,
  STOVE_AT,
  STOVE_CATCH_LOW_S,
  STOVE_GLOW,
  STOVE_TOP
} from "../config/stove.js";
import { player } from "../state/player.js";
import { runtimeState } from "../state/runtime.js";
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { pocketHas } from "../interaction/pocket.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { notifyBurnerCatch, notifyLighterClick } from "../audio/index.js";
import { boatPointVelocityWorld, boatWorldToLocalPoint } from "./boatPhysics.js";
import { lookDir } from "../player/eyes.js";
import { handAim, handPlace } from "../interaction/handPlace.js";
import { HAND_SPRING } from "./handPhysics.js";
import { jointAngle } from "./jointForces.js";

/** Out, from a hand or the sea. The oil stays as it was. */
export function putOut(lantern) {
  lantern.lit = false;
  lantern.glow = 0;
}

function setAlight(lantern) {
  if (lantern.oil <= 0) return;
  lantern.lit = true;
  lantern.litFor = 0;
}

function stepLantern(lantern) {
  if (lantern.lit) {
    if (runtimeState.started) lantern.oil = Math.max(0, lantern.oil - PHYS_DT / LAMP_BURN_S);
    lantern.litFor += PHYS_DT;
    if (lantern.oil <= 0) putOut(lantern);
  }
  var low = lantern.oil < LAMP_LOW_OIL || lantern.litFor < LAMP_CATCH_LOW_S;
  lantern.glow = !lantern.lit ? 0 : low ? LAMP_LOW : 1;   // steps, never a fade
}

function stepStove(stove) {
  // Each level goes on at its mark and off a little before it, so that it does not flutter there.
  var open = jointAngle(stove.wheel);
  function past(mark, on) { return open > mark - (on ? FUEL_SLACK : 0); }
  stove.fuel = past(FUEL_HIGH, stove.fuel > 1) ? 2 : past(FUEL_LOW, stove.fuel > 0) ? 1 : 0;
  if (!stove.fuel) stove.lit = false;
  if (stove.lit) stove.litFor += PHYS_DT;
  stove.glow = STOVE_GLOW[!stove.lit ? 0 : stove.litFor < STOVE_CATCH_LOW_S ? 1 : stove.fuel];
}

/** The middle of the ring, aboard. */
var ON_RING = { x: STOVE_AT.x + RING.x, y: STOVE_AT.y + STOVE_TOP, z: STOVE_AT.z + RING.z };

/** What the lighter lights: on which body, at which one place (`B`, in its own space: from `mid`, out along `out`), and
    looking at what counts as looking at it. It is drawn there whenever that is out; whether it then catches is another thing. */
var PLACES = [{
  B: LIGHTER_AT_FUSE, mid: { x: 0, y: LANTERN.bottom + LANTERN.tankH, z: 0 }, out: wayOut(FUSE), seen: { x: 0, y: 0, z: 0 },
  body: function () { return worldState.lantern.prop.body; },
  lit: function () { return worldState.lantern.lit; },
  gone: function () { return worldState.lantern.prop.inWater; },
  light: function () { setAlight(worldState.lantern); }
}, {
  B: LIGHTER_AT_RING, mid: ON_RING, out: new THREE.Vector3(1, 0, 0), seen: ON_RING,
  body: function () { return physicsState.boatBody; },
  lit: function () { return worldState.stove.lit; },
  gone: function () { return false; },
  light: function () {
    var stove = worldState.stove;
    if (!stove.fuel) return;
    stove.lit = true;
    stove.litFor = 0;
    notifyBurnerCatch(ON_RING.x, ON_RING.z, ON_RING.y);
  }
}];
function pointOn(body, p) {
  return new THREE.Vector3(p.x, p.y, p.z).applyQuaternion(quatOf(body)).add(body.translation());
}

function click(lighter, strength) {
  var at = boatWorldToLocalPoint(lighter.prop.body.translation());
  notifyLighterClick(strength, at.x, at.z, at.y);
}

export function quatOf(body) {
  var r = body.rotation();
  return new THREE.Quaternion(r.x, r.y, r.z, r.w);
}
/** The way out from the lantern through one of its fittings, in its own space. */
export function wayOut(fitting) {
  return new THREE.Vector3(Math.cos(fitting.angle), 0, Math.sin(fitting.angle));
}
/** The lighter leaning in at a place, its thin side to it: where its middle goes and how it is turned. */
function placePose(lighter, place) {
  var prop = lighter.prop, B = place.B, body = place.body(), lampQuat = quatOf(body), out = place.out.clone();
  var y = out.clone().multiplyScalar(-Math.sin(B.lean)).setY(Math.cos(B.lean));
  var x = out.clone().multiplyScalar(Math.cos(B.lean)).setY(Math.sin(B.lean));
  // Either thin side will do: the one that leaves the open lid behind the flame, or seen
  // straight on, the one that takes less turning. Settled before it starts to turn.
  if (prop.tip.amount < 0.02 || lighter.at !== place) {
    var back = lampQuat.clone().invert(), z = new THREE.Vector3().crossVectors(x, y);
    var toYou = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).applyQuaternion(back);
    var now = new THREE.Vector3(0, 0, 1).applyQuaternion(quatOf(prop.body)).applyQuaternion(back);
    lighter.flip = z.dot(toYou) + 0.4 * z.dot(now) < 0;
  }
  if (lighter.flip) x.negate();
  var turn = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  var quat = lampQuat.clone().multiply(turn);
  // Not yet turned, it waits a little way out, clear of the rim and the cage.
  var off = Math.min(1, quat.angleTo(quatOf(prop.body)) / B.waitTurn);
  var middle = out.multiplyScalar(B.wickR + B.waitOut * off).setY(B.wickUp + B.waitUp * off).add(place.mid).addScaledVector(y, -LIGHTER.wick);
  return { middle: middle.applyQuaternion(lampQuat).add(body.translation()), quat: quat };
}

/** Which it is held to: open, the same one until it is out of reach; else the nearest the hand is aimed at. */
function placeFor(lighter, hold) {
  function off(place) { return handOff(lighter.prop, pointOn(place.body(), place.seen), hold, placePose(lighter, place).middle); }
  if (lighter.open && lighter.at && off(lighter.at) < LIGHTER_FAR) return lighter.at;
  return PLACES.reduce(function (best, place) { return off(place) < off(best) ? place : best; });
}

function stepLighter(lighter) {
  var prop = lighter.prop;
  var hold = holdForProp(prop), tip = prop.tip;
  var inHand = !!hold && !pocketHas(prop) && !prop.inWater;
  var place = inHand ? placeFor(lighter, hold) : lighter.at || PLACES[0], B = place.B, lit = place.lit();
  var pose = inHand && placePose(lighter, place);
  if (place !== lighter.at) { lighter.at = place; lighter.open = false; tip.amount = 0; }
  if (pose) tip.quat.copy(pose.quat);
  var dist = pose ? pose.middle.distanceTo(prop.body.translation()) : Infinity;
  var off = pose ? handOff(prop, pointOn(place.body(), place.seen), hold, pose.middle) : Infinity, pull = drawAt(off);
  // Open, it stays open beside what it has just lit; what burns never opens it.
  var wanted = inHand && !place.gone() && off < (lighter.open ? LIGHTER_FAR : lit ? 0 : LIGHTER_NEAR);
  if (wanted !== lighter.open) {
    lighter.open = wanted;
    lighter.openFor = 0;
    lighter.burning = false;
    click(lighter, wanted ? 0.55 : 0.4);
  }
  lighter.lid += ((lighter.open ? 1 : 0) - lighter.lid) * (1 - Math.exp(-PHYS_DT / LIGHTER_LID_S));
  var drawn = lighter.open && !lit;
  lighter.leaning = drawn && pull > DRAW.lean;
  tip.amount = inHand ? tip.amount + ((lighter.leaning ? 1 : 0) - tip.amount) * (1 - Math.exp(-PHYS_DT / B.leanS)) : 0;
  lighter.touching = drawn && dist < (lighter.touching ? 2.5 : 1) * LIGHTER_TOUCH && tip.quat.angleTo(quatOf(prop.body)) < B.waitTurn;
  if (!lighter.open) return;
  lighter.openFor += PHYS_DT;
  if (!lighter.burning && lighter.openFor >= LIGHTER_STRIKE_S) {
    lighter.burning = true;
    lighter.heat = 0;
    click(lighter, 0.8);
  }
  if (drawn) drawTo(prop, place.body(), hold, pose.middle, pull);
  if (!lighter.touching) lighter.heat = 0;
  else if (lighter.burning) {
    lighter.heat += PHYS_DT;
    if (lighter.heat >= LIGHTER_CATCH_S) { lighter.heat = 0; place.light(); }
  }
}

/** How far the hand wants a held thing's middle from `seen` (the lantern's middle, say) or from `place` beside it,
    or anywhere between, in m: looking at either will do. Too near or too far counts less
    than to the side, so that looking away is what parts them. */
export function handOff(prop, seen, hold, place) {
  var look = lookDir(), goal = middleWith(handAim(hold), prop, hold), to = new THREE.Vector3().copy(seen);
  function flat(v) { return v.addScaledVector(look, (DRAW.deep - 1) * v.dot(look)); }
  var off = flat(goal.sub(place)), across = flat(to.sub(place));
  var along = Math.max(0, Math.min(1, off.dot(across) / (across.lengthSq() || 1)));
  return off.addScaledVector(across, -along).length();
}
/** Where its middle is with the grip at `grip`, which it changes. */
function middleWith(grip, prop, hold) {
  return grip.sub(hold.local.clone().applyQuaternion(quatOf(prop.body)));
}

/** How much of a held thing the lantern has, 0..1, for a hand `off` from its place. It goes
    by where the hand is, not the thing, so it lets go as readily as it takes hold. */
export function drawAt(off) {
  var t = Math.max(0, Math.min(1, (off - DRAW.full) / (DRAW.gone - DRAW.full)));
  return 1 - t * t * (3 - 2 * t);
}

/** Move the hand's own spring over to `place` by `amount`, by way of `via`. No pull of
    its own is added, so nothing snaps. Never pulls `body`, which that place is on. */
export function drawTo(prop, body, hold, via, amount) {
  if (amount <= 0) return;
  var v = prop.body.linvel(), w = body === physicsState.boatBody ? boatPointVelocityWorld(via) : body.linvel(), m = prop.mass * amount;
  prop.body.addForceAtPoint(via.clone().sub(middleWith(handPlace(hold), prop, hold)).multiplyScalar(m * HAND_SPRING)
    .add(new THREE.Vector3(w.x - v.x, w.y - v.y, w.z - v.z).multiplyScalar(m * DRAW.damp)),
    prop.body.translation(), true);
}

/** Once per substep, after the hands' forces and before the step. */
export function stepFire() {
  stepLantern(worldState.lantern);
  stepStove(worldState.stove);
  stepLighter(worldState.lighter);
}
