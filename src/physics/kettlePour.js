/**
 * @module physics/kettlePour
 * The kettle over the mug. In a hand and near it, with water in the one and room in the other, the kettle alone is drawn to the mug
 * from above, turns to it, tips its spout over it (`prop.tip`) and fills it; full, it rights itself and waits beside it until the hand moves
 * off. What leaves the spout falls like any stream (`vessels.js`), so if the mug is gone it lands where the mug stood.
 * Nothing else makes the spout pour. Settings: `KETTLE_POUR` in `config/vessels.js`.
 */

import { THREE } from "../lib/three.js";
import { DRAW } from "../config/drawing.js";
import { PHYS_DT } from "../config/interaction.js";
import { KETTLE_POUR, LEAST } from "../config/vessels.js";
import { KETTLE } from "../config/water.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { handPlace } from "../interaction/handPlace.js";
import { pocketHas } from "../interaction/pocket.js";
import { drawAt, drawTo, handOff, quatOf } from "./drawing.js";
import { HAND_SPRING } from "./handPhysics.js";
import { fullness, pourInto, setLitres, streamFrom } from "./vessels.js";

var P = KETTLE_POUR, side = new THREE.Vector3(1, 0, 0);

/** Its spout over the middle of the mug: where the kettle's middle goes as far as it has tipped, and how it is turned when it has. */
function pose(kettle, mug, hold) {
  var at = mug.prop.body.translation(), from = kettle.prop.body.translation();
  // From the side it is on, or that of the hand; settled before it starts to turn.
  if (kettle.prop.tip.amount < 0.03) {
    var hand = P.handSide * hold.handSide;
    side.set(from.x - at.x + Math.cos(player.yaw) * hand, 0, from.z - at.z - Math.sin(player.yaw) * hand).normalize();
  }
  function turned(lean) {
    var x = side.clone().multiplyScalar(-Math.cos(lean)).setY(-Math.sin(lean)), y = side.clone().multiplyScalar(-Math.sin(lean)).setY(Math.cos(lean));
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  }
  var lean = kettle.pour.lean * (P.lean[0] + (P.lean[1] - P.lean[0]) * (1 - fullness(kettle))), quat = turned(lean);
  var spout = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(quat);
  var over = new THREE.Vector3(0, mug.shape.rim, 0).applyQuaternion(quatOf(mug.prop.body)).add(at);
  over.y += P.over + P.lift * (1 - kettle.pour.lean);
  var middle = over.sub(spout), off = Math.hypot(from.x - middle.x, from.z - middle.z);
  var via = middle.clone().setY(middle.y + Math.min(P.clear, off)), low = middle.y - from.y > P.low;
  // From below, as beside a mug in the other hand: out from under it first, then up.
  if (low && kettle.pour.lean < 0.1) {
    via.copy(at).addScaledVector(side, P.out);
    via.y = Math.hypot(from.x - at.x, from.z - at.z) > P.out - 0.03 ? middle.y + P.clear : from.y;
  }
  // Where it would hang upright: by this the hand is near or not, however far it has tipped by itself.
  var rest = new THREE.Vector3(0, mug.shape.rim, 0).applyQuaternion(quatOf(mug.prop.body)).add(at).addScaledVector(side, KETTLE.spout.x);
  rest.y += P.over + P.lift - KETTLE.spout.y;
  rest.add(hold.local).sub(hold.local.clone().applyQuaternion(quatOf(kettle.prop.body)));
  return { middle: middle, via: via, rest: rest, low: low, quat: quat };
}

/** The hand has it by the handle, off its middle, and so turns it as it lifts: take that turning out. */
function holdOver(prop, hold, share) {
  var arm = hold.local.clone().applyQuaternion(quatOf(prop.body)), t = prop.body.translation();
  var pull = new THREE.Vector3().copy(handPlace(hold)).sub(arm).sub(t).multiplyScalar(HAND_SPRING).add(new THREE.Vector3(0, 9.81 * (1 - (prop.tuning.gravityComp || 0)), 0));
  prop.body.addTorque(arm.cross(pull).multiplyScalar(-prop.mass * share), true);
}

/** Once per substep, after the hands' forces. Returns how much of the kettle the mug has, 0..1. */
export function stepKettlePour() {
  var kettle = worldState.kettle, mug = worldState.vessels.find(function (v) { return v.prop.name === "mug"; }), pour = kettle.pour;
  var prop = kettle.prop, tip = prop.tip, hold = holdForProp(prop), to = null, pull = 0, dist = Infinity;
  var upright = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(mug.prop.body)).y > (pour.beside ? P.keeps : P.upright);
  if (hold && upright && !pocketHas(prop) && !pocketHas(mug.prop) && !mug.prop.inWater && worldState.tap.into !== kettle) {
    to = pose(kettle, mug, hold);
    pull = drawAt(P.near * handOff(prop, mug.prop.body.translation(), hold, to.rest));
    pour.filling = pull > 0 && kettle.litres > 0 && fullness(mug) < (pour.filling ? 1 : P.refill);
    // Done, it waits beside the mug until the hand moves off: given back at once, it would go through the mug to where the hand points.
    pour.beside = pull > 0 && (pour.beside || pour.filling);
    if (!pour.beside) pull = 0;
    drawTo(prop, mug.prop.body, hold, to.via, pull);
    if (tip.amount > 0.01) holdOver(prop, hold, pull * tip.amount);
    // In the other hand, the mug is steadied: its water hangs beside the handle, and the kettle brushes it.
    var mugHold = holdForProp(mug.prop);
    if (mugHold) holdOver(mug.prop, mugHold, pull);
    if (pour.beside) {
      dist = to.middle.distanceTo(prop.body.translation());
      tip.quat.copy(to.quat);
    }
  } else { pour.filling = pour.beside = false; }
  var turning = pour.beside && pull > DRAW.lean && !to.low;
  pour.tipping = pour.filling && turning && dist < (pour.tipping ? P.tipFar : P.tipNear) && tip.quat.angleTo(quatOf(prop.body)) < P.facing;
  pour.lean += ((pour.tipping ? 1 : 0) - pour.lean) * (1 - Math.exp(-PHYS_DT / P.tipS));
  tip.amount += ((turning || pour.lean > 0.1 ? 1 : 0) - tip.amount) * (1 - Math.exp(-PHYS_DT / P.tipS));
  if (!hold) tip.amount = pour.lean = 0;

  var turn = quatOf(prop.body), dip = -new THREE.Vector3(1, 0, 0).applyQuaternion(turn).y;
  var mouth = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(turn).add(prop.body.translation());
  // It starts only over the mug, and stops only as the spout comes up.
  pour.on = !!hold && kettle.litres > 0 && dip > P.dip && (pour.on || pour.tipping && streamFrom(mouth, kettle).vessel === mug);
  if (pour.on && !pour.tipping && fullness(mug) >= 1) pour.on = false;
  pour.runFor = pour.on ? pour.runFor + PHYS_DT : 0;
  if (!pour.on) return pull;
  var out = Math.min(P.flow * PHYS_DT, kettle.litres), heat = kettle.heat;
  if (kettle.litres - out < LEAST) out = kettle.litres;
  setLitres(kettle, kettle.litres - out);
  var into = pourInto(mouth, out, heat, kettle);
  pour.fall = into.fall;
  pour.to = into.vessel;
  return pull;
}
