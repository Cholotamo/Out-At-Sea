/**
 * @module physics/kettlePour
 * The kettle over the mug. In a hand and near it, with water in the one and room in the other, the kettle alone is drawn to the mug
 * from above, turns to it, tips its spout over it (`prop.tip`) and fills it; full, it rights itself and waits beside it until the hand moves
 * off. What leaves the spout falls like any stream (`vessels.js`), so if the mug is gone it lands where the mug stood.
 * Nothing else makes the spout pour. Settings: `KETTLE_POUR` in `config/vessels.js`.
 */

import { THREE } from "../lib/three.js";
import { easeTo } from "../lib/maths.js";
import { besideVessel, fromAbove, leantOver } from "./overVessel.js";
import { rimOf, upOf } from "./hollow.js";
import { fullness } from "./liquids.js";
import { quatOf } from "../lib/pose.js";
import { DRAW } from "../config/drawing.js";
import { PHYS_DT } from "../config/interaction.js";
import { KETTLE_POUR } from "../config/vessels.js";
import { KETTLE } from "../config/water.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { heldUpBy } from "../interaction/heldUp.js";
import { pocketHas } from "../interaction/pocket.js";
import { drawAt, drawTo, handOff, holdOver } from "./drawing.js";
import { streamFrom } from "./streams.js";
import { orAll, pourInto, takeOut } from "./vessels.js";

var P = KETTLE_POUR, side = new THREE.Vector3(1, 0, 0);

/** Its spout over the middle of the mug: where the kettle's middle goes as far as it has tipped, and how it is turned when it has. */
function pose(kettle, mug, hold) {
  var at = mug.prop.body.translation(), from = kettle.prop.body.translation();
  // From the side it is on, or that of the hand; settled before it starts to turn.
  if (kettle.prop.tip.amount < 0.03) side = besideVessel(mug, kettle.prop, hold, P.handSide);
  var quat = leantOver(side, kettle.pour.lean * (P.lean[0] + (P.lean[1] - P.lean[0]) * (1 - fullness(kettle))));
  var spout = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(quat);
  var over = rimOf(mug);
  over.y += P.over + P.lift * (1 - kettle.pour.lean);
  var middle = over.sub(spout), via = fromAbove(middle, kettle.prop, P.clear), low = middle.y - from.y > P.low;
  // From below, as beside a mug in the other hand: out from under it first, then up.
  if (low && kettle.pour.lean < 0.1) {
    via.copy(at).addScaledVector(side, P.out);
    via.y = Math.hypot(from.x - at.x, from.z - at.z) > P.out - 0.03 ? middle.y + P.clear : from.y;
  }
  // Where it would hang upright: by this the hand is near or not, however far it has tipped by itself.
  var rest = rimOf(mug).addScaledVector(side, KETTLE.spout.x);
  rest.y += P.over + P.lift - KETTLE.spout.y;
  rest.add(hold.local).sub(hold.local.clone().applyQuaternion(quatOf(kettle.prop.body)));
  return { middle: middle, via: via, rest: rest, low: low, quat: quat };
}

/** Once per substep, after the hands' forces. Returns how much of the kettle the mug has, 0..1. */
export function stepKettlePour() {
  var kettle = worldState.kettle, mug = worldState.mug, pour = kettle.pour;
  var prop = kettle.prop, tip = prop.tip, hold = holdForProp(prop), to = null, pull = 0, dist = Infinity;
  var upright = upOf(mug).y > (pour.beside ? P.keeps : P.upright);
  if (hold && upright && !pocketHas(prop) && !pocketHas(mug.prop) && !mug.prop.inWater && worldState.tap.into !== kettle) {
    to = pose(kettle, mug, hold);
    // At the player's mouth the mug is left alone.
    var mugHold = holdForProp(mug.prop);
    pull = drawAt(P.near * handOff(prop, mug.prop.body.translation(), hold, to.rest)) * (1 - (mugHold ? heldUpBy(mugHold) : 0));
    pour.filling = pull > 0 && kettle.litres > 0 && fullness(mug) < (pour.filling ? 1 : P.refill);
    // Done, it waits beside the mug until the hand moves off: given back at once, it would go through the mug to where the hand points.
    pour.beside = pull > 0 && (pour.beside || pour.filling);
    if (!pour.beside) pull = 0;
    drawTo(prop, mug.prop.body, hold, to.via, pull);
    if (tip.amount > 0.01) holdOver(prop, hold, pull * tip.amount);
    // In the other hand, the mug is steadied: its water hangs beside the handle, and the kettle brushes it.
    if (mugHold) holdOver(mug.prop, mugHold, pull);
    if (pour.beside) {
      dist = to.middle.distanceTo(prop.body.translation());
      tip.quat.copy(to.quat);
    }
  } else { pour.filling = pour.beside = false; }
  var turning = pour.beside && pull > DRAW.lean && !to.low;
  pour.tipping = pour.filling && turning && dist < (pour.tipping ? P.tipFar : P.tipNear) && tip.quat.angleTo(quatOf(prop.body)) < P.facing;
  pour.lean = easeTo(pour.lean, pour.tipping ? 1 : 0, P.tipS, PHYS_DT);
  tip.amount = easeTo(tip.amount, turning || pour.lean > 0.1 ? 1 : 0, P.tipS, PHYS_DT);
  if (!hold) tip.amount = pour.lean = 0;

  var turn = quatOf(prop.body), dip = -new THREE.Vector3(1, 0, 0).applyQuaternion(turn).y;
  var mouth = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(turn).add(prop.body.translation());
  // It starts only over the mug, and stops only as the spout comes up.
  pour.on = !!hold && kettle.litres > 0 && dip > P.dip && (pour.on || pour.tipping && streamFrom(mouth, kettle).vessel === mug);
  if (pour.on && !pour.tipping && fullness(mug) >= 1) pour.on = false;
  if (!pour.on) return pull;
  var out = orAll(kettle, Math.min(P.flow * PHYS_DT, kettle.litres)), into = pourInto(mouth, out, takeOut(kettle, out), kettle);
  pour.fall = into.fall;
  pour.to = into.vessel;
  return pull;
}
