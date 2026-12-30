/**
 * @module physics/lighter
 * The lighter, once per physics step: held near something that can be lit and is out, it opens, strikes, is drawn to its one place there and leans
 * in, and only there sets it alight. What can be lit brings that place itself, a row of `worldState.wicks`: the lantern (`world/props.js`) and the
 * stove (`world/stove.js`). What then burns: `physics/fire.js`. Drawn by `render/lighterFlame.js`. Settings: `config/lighter.js`.
 */

import { THREE } from "../lib/three.js";
import { easeTo } from "../lib/maths.js";
import { tell } from "../state/events.js";
import { quatOf } from "../lib/pose.js";
import { DRAW } from "../config/drawing.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  LIGHTER,
  LIGHTER_CATCH_S,
  LIGHTER_FAR,
  LIGHTER_LID_S,
  LIGHTER_NEAR,
  LIGHTER_STRIKE_S,
  LIGHTER_TOUCH
} from "../config/lighter.js";
import { player } from "../state/player.js";
import { physicsState } from "../state/physics.js";
import { worldState } from "../state/world.js";
import { pocketHas } from "../interaction/pocket.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { drawAt, drawTo, handOff } from "./drawing.js";

/**
 * Something the lighter lights. `wick`: `of` (what has `lit`), `light(of)` (tries to: what has no fuel stays out), `prop` it is on, or none if it is
 * fixed to the boat, and there: `mid`, `out` (from `mid`, the side the lighter comes from), `lean` (how it stands there, as `LIGHTER_AT_FUSE`), and `seen`:
 * looking at that counts as looking at it. The lighter is drawn there whenever that is out; whether it then catches is another thing.
 */
export function addWick(wick) { worldState.wicks.push(wick); }
function bodyOf(wick) { return wick.prop ? wick.prop.body : physicsState.boatBody; }
function pointOn(body, p) {
  return new THREE.Vector3(p.x, p.y, p.z).applyQuaternion(quatOf(body)).add(body.translation());
}

function click(lighter, strength) {
  tell("sound", { name: "lighter", strength: strength, at: boatWorldToLocalPoint(lighter.prop.body.translation()) });
}

/** The lighter leaning in at a place, its thin side to it: where its middle goes and how it is turned. */
function placePose(lighter, place) {
  var prop = lighter.prop, B = place.lean, body = bodyOf(place), lampQuat = quatOf(body), out = place.out.clone();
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
  function off(place) { return handOff(lighter.prop, pointOn(bodyOf(place), place.seen), hold, placePose(lighter, place).middle); }
  if (lighter.open && lighter.at && off(lighter.at) < LIGHTER_FAR) return lighter.at;
  return worldState.wicks.reduce(function (best, place) { return off(place) < off(best) ? place : best; });
}

/** Once per substep. */
export function stepLighter(lighter) {
  var prop = lighter.prop;
  var hold = holdForProp(prop), tip = prop.tip;
  var inHand = !!hold && !pocketHas(prop) && !prop.inWater;
  var place = inHand ? placeFor(lighter, hold) : lighter.at || worldState.wicks[0], B = place.lean, lit = place.of.lit;
  var pose = inHand && placePose(lighter, place);
  if (place !== lighter.at) { lighter.at = place; lighter.open = false; tip.amount = 0; }
  if (pose) tip.quat.copy(pose.quat);
  var dist = pose ? pose.middle.distanceTo(prop.body.translation()) : Infinity;
  var off = pose ? handOff(prop, pointOn(bodyOf(place), place.seen), hold, pose.middle) : Infinity, pull = drawAt(off);
  // Open, it stays open beside what it has just lit; what burns never opens it.
  var wanted = inHand && !(place.prop && place.prop.inWater) && off < (lighter.open ? LIGHTER_FAR : lit ? 0 : LIGHTER_NEAR);
  if (wanted !== lighter.open) {
    lighter.open = wanted;
    lighter.openFor = 0;
    lighter.burning = false;
    click(lighter, wanted ? 0.55 : 0.4);
  }
  lighter.lid = easeTo(lighter.lid, lighter.open ? 1 : 0, LIGHTER_LID_S, PHYS_DT);
  var drawn = lighter.open && !lit;
  lighter.leaning = drawn && pull > DRAW.lean;
  tip.amount = inHand ? easeTo(tip.amount, lighter.leaning ? 1 : 0, B.leanS, PHYS_DT) : 0;
  lighter.touching = drawn && dist < (lighter.touching ? 2.5 : 1) * LIGHTER_TOUCH && tip.quat.angleTo(quatOf(prop.body)) < B.waitTurn;
  if (!lighter.open) return;
  lighter.openFor += PHYS_DT;
  if (!lighter.burning && lighter.openFor >= LIGHTER_STRIKE_S) {
    lighter.burning = true;
    lighter.heat = 0;
    click(lighter, 0.8);
  }
  if (drawn) drawTo(prop, bodyOf(place), hold, pose.middle, pull);
  if (!lighter.touching) lighter.heat = 0;
  else if (lighter.burning) {
    lighter.heat += PHYS_DT;
    if (lighter.heat >= LIGHTER_CATCH_S) { lighter.heat = 0; place.light(place.of); }
  }
}
