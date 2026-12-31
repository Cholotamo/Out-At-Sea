/**
 * @module physics/kettlePour
 * The kettle over the mug. In a hand and near it, with water in the one and room in the other, the kettle alone is drawn to the mug
 * from above, turns to it, tips its spout over it (`prop.tip`) and fills it; full, it rights itself and waits beside it until the hand moves
 * off. What leaves the spout falls like any stream (`vessels.js`), so if the mug is gone it lands where the mug stood.
 * Turned by the player in the rotate mode it pours by itself nowhere: the spout runs, onto whatever is there, by how far the water stands above its lip, and
 * the mug no longer draws it. Settings: `KETTLE_POUR` and `KETTLE_TILT` in `config/vessels.js`.
 */

import { THREE } from "../lib/three.js";
import { holdForProp, pocketHas } from "../interaction/holds.js";
import { easeTo } from "../lib/maths.js";
import { besideVessel, fromAbove, leantOver, nearestTaker, standsReady, toBeHad } from "./overVessel.js";
import { rimOf, upOf } from "./hollow.js";
import { fullness, levelIn } from "./liquids.js";
import { quatOf } from "../lib/pose.js";
import { DRAW } from "../config/drawing.js";
import { PHYS_DT } from "../config/interaction.js";
import { KETTLE_POUR, KETTLE_TILT, VESSELS } from "../config/vessels.js";
import { KETTLE } from "../config/water.js";
import { worldState } from "../state/world.js";
import { drawAt, drawTo, handOff, holdOver } from "./drawing.js";
import { streamFrom } from "./streams.js";
import { orAll, pourInto, takeOut } from "./vessels.js";

var P = KETTLE_POUR, T = KETTLE_TILT;

/** How far over the player has turned what a hand has, rad: not how it swings, nor how it tips by itself. */
export function turnedOver(hold) { return Math.acos(Math.max(-1, Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(hold.gripClutchQuat).y))); }

/** How high the water stands above the lip of the spout as the kettle leans, m; without end once that points straight down. */
function headAt(kettle) {
  var turn = quatOf(kettle.prop.body), x = new THREE.Vector3(1, 0, 0).applyQuaternion(turn).y, up = upOf(kettle).y;
  if (up <= 0.01) return x < 0 ? Infinity : 0;
  return levelIn(kettle) - (KETTLE.spout.y + KETTLE.spout.x * x / up);
}
/** Turned by hand: what runs out of the spout in one substep, l. It keeps what lies below the lip. */
function runsOut(kettle) {
  var head = headAt(kettle), s = VESSELS.kettle;
  if (head <= (kettle.pour.on ? 0 : 0.002)) return 0;
  return Math.min(kettle.litres, head / (s.full - s.floor) * s.litres, P.flow * PHYS_DT * Math.max(T.least, Math.min(1, head / T.head)));
}

/** Its spout over the middle of the mug: where the kettle's middle goes as far as it has tipped, and how it is turned when it has. */
function pose(kettle, mug, hold) {
  var at = mug.prop.body.translation(), from = kettle.prop.body.translation();
  // From the side it is on, or that of the hand; settled before it starts to turn.
  if (kettle.prop.tip.amount < 0.03 || !kettle.pour.side) kettle.pour.side = besideVessel(mug, kettle.prop, hold, P.handSide);
  var side = kettle.pour.side, quat = leantOver(side, kettle.pour.lean * (P.lean[0] + (P.lean[1] - P.lean[0]) * (1 - fullness(kettle))));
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

/** Once per substep, after the hands' forces. */
export function stepKettlePour() {
  var kettle = worldState.kettle, pour = kettle.pour;
  var prop = kettle.prop, tip = prop.tip, hold = holdForProp(prop), turned = hold ? turnedOver(hold) : 0, to = null, pull = 0, dist = Infinity;
  kettle.turned = turned > (kettle.turned ? T.until : T.from);
  if (!pour.beside && !pour.on) pour.over = nearestTaker(prop, "takesPour");
  var mug = pour.over;
  if (hold && !kettle.turned && mug && standsReady(mug, pour.beside ? P.keeps : P.upright) && !pocketHas(prop) && worldState.tap.into !== kettle) {
    to = pose(kettle, mug, hold);
    var mugHold = holdForProp(mug.prop);
    pull = drawAt(P.near * handOff(prop, mug.prop.body.translation(), hold, to.rest)) * toBeHad(mugHold);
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
  pour.pull = pull;
  var turning = pour.beside && pull > DRAW.lean && !to.low;
  pour.tipping = pour.filling && turning && dist < (pour.tipping ? P.tipFar : P.tipNear) && tip.quat.angleTo(quatOf(prop.body)) < P.facing;
  pour.lean = easeTo(pour.lean, pour.tipping ? 1 : 0, P.tipS, PHYS_DT);
  tip.amount = easeTo(tip.amount, turning || pour.lean > 0.1 ? 1 : 0, P.tipS, PHYS_DT);
  if (!hold) tip.amount = pour.lean = 0;
  // Hung from its handle it would stand up again: the wrist has it for as long as it is being turned, or is.
  pour.steady = hold ? easeTo(pour.steady, hold.rotating || turned > 0.05 ? 1 : 0, T.steady, PHYS_DT) : 0;
  if (pour.steady > 0.01) holdOver(prop, hold, pour.steady * (1 - pull * tip.amount));

  var turn = quatOf(prop.body), dip = -new THREE.Vector3(1, 0, 0).applyQuaternion(turn).y;
  var mouth = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(turn).add(prop.body.translation());
  var litres = P.flow * PHYS_DT;
  if (kettle.turned) pour.on = (litres = runsOut(kettle)) > 0;
  // By itself it starts only over the mug, and stops only as the spout comes up.
  else pour.on = !!hold && kettle.litres > 0 && dip > P.dip && (pour.on || pour.tipping && streamFrom(mouth, kettle).vessel === mug);
  if (pour.on && !kettle.turned && !pour.tipping && fullness(mug) >= 1) pour.on = false;
  if (!pour.on) return;
  pour.r = P.stream * Math.sqrt(litres / (P.flow * PHYS_DT));
  var out = orAll(kettle, Math.min(litres, kettle.litres)), into = pourInto(mouth, out, takeOut(kettle, out), kettle);
  pour.fall = into.fall;
  pour.to = into.vessel;
}
