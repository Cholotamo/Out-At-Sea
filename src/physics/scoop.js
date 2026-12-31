/**
 * @module physics/scoop
 * The coffee tin and the tea tin over the mug or the kettle, whichever the hand aims at. In a hand and near it, the tin alone is drawn there, tips itself (`prop.tip`), and one scoop falls:
 * into that, or whatever is under it by then. Then it rights itself and waits there, and gives no more until the hand has moved off
 * and come back. Its lid opens as it tips. Settings: `SCOOP` in `config/tins.js`. Drawn by `render/powder.js`.
 */

import { THREE } from "../lib/three.js";
import { holdForProp } from "../interaction/holds.js";
import { tell } from "../state/events.js";
import { easeTo } from "../lib/maths.js";
import { besideArch, besideVessel, fromAbove, leantOver, standsReady, toBeHad } from "./overVessel.js";
import { rimOf } from "./hollow.js";
import { quatOf } from "../lib/pose.js";
import { DRAW } from "../config/drawing.js";
import { PHYS_DT } from "../config/interaction.js";
import { SCOOP } from "../config/tins.js";
import { worldState } from "../state/world.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { drawAt, drawTo, handOff } from "./drawing.js";
import { streamFrom } from "./streams.js";
import { addPowder } from "./vessels.js";

var P = SCOOP;

/** Its edge over the middle of the mug, or beside the kettle's handle: where the tin's middle goes, and how it is turned once it has tipped so far. */
function pose(tin, mug, hold) {
  var arch = mug.shape.arch;
  // From the side it is on, or that of the hand; settled before it starts to turn.
  if (!tin.beside || !tin.side) tin.side = (arch ? besideArch : besideVessel)(mug, tin.prop, hold, P.handSide);
  var side = tin.side, quat = leantOver(side, tin.lean * P.lean), rim = rimOf(mug).addScaledVector(side, arch ? arch.aside : 0), lift = P.lift + (arch ? arch.lift : 0);
  function middle(q, up) { return rim.clone().sub(new THREE.Vector3(tin.spec.r, tin.spec.h / 2, 0).applyQuaternion(q)).setY(rim.y + up); }
  var edge = new THREE.Vector3(tin.spec.r, tin.spec.h / 2, 0).applyQuaternion(quat);
  var goal = middle(quat, P.over + lift * (1 - tin.lean) - edge.y);
  var rest = rim.clone().addScaledVector(side, tin.spec.r).setY(rim.y + P.over + lift - tin.spec.h / 2);
  return { middle: goal, via: fromAbove(goal, tin.prop, P.clear), rest: rest, quat: quat };
}

/** How far the hand is off a vessel, m, wherever the tin would stand beside it. */
function offFrom(tin, v, hold) {
  return handOff(tin.prop, v.prop.body.translation(), hold, rimOf(v).setY(rimOf(v).y + P.over + P.lift - tin.spec.h / 2));
}
/** It is for the vessel the hand aims at, not the one the tin happens to be nearest: drawn to one of two, it would never get to the other. */
function aimAt(tin, hold) {
  var best = null, least = Infinity;
  worldState.vessels.forEach(function (v) {
    if (!v.shape.takesScoops || !standsReady(v, P.upright)) return;
    var off = offFrom(tin, v, hold) - (v === tin.over ? P.keeps : 0);
    if (off < least) { best = v; least = off; }
  });
  if (!best || best === tin.over) return;
  tin.over = best;
  tin.side = null;
  tin.given = false;
}

/** What it has begun with one mug it ends there. */
function step(tin) {
  var prop = tin.prop, tip = prop.tip, hold = holdForProp(prop);
  if (hold && !tin.tipping && !tin.falling && tin.lean < 0.05) aimAt(tin, hold);
  var mug = tin.over, pull = 0, ready = false, off = Infinity;
  if (hold && mug && standsReady(mug, P.upright) && !prop.inWater) {
    var to = pose(tin, mug, hold);
    var mugHold = holdForProp(mug.prop);
    off = handOff(prop, mug.prop.body.translation(), hold, to.rest);
    var range = tin.given ? P.waits : tin.tipping || tin.falling ? DRAW : tin.clear ? P.draw : P.fresh;   // what it has begun it finishes
    pull = drawAt(off, range) * toBeHad(mugHold);
    drawTo(prop, mug.prop.body, hold, to.via, pull);
    tip.quat.copy(to.quat);
    var dist = to.middle.distanceTo(prop.body.translation());
    ready = pull > DRAW.lean && dist < (tin.tipping ? P.tipFar : P.tipNear) && to.quat.angleTo(quatOf(prop.body)) < P.facing;
  }
  tin.beside = pull > 0;
  // Let go of early, it is not away yet: that takes the hand well clear.
  if (off > DRAW.gone) tin.given = false;
  tin.clear = !!hold && (tin.clear || off > DRAW.gone);
  tin.tipping = ready && !tin.given;
  tin.lean = easeTo(tin.lean, tin.tipping ? 1 : 0, P.tipS, PHYS_DT);
  tip.amount = easeTo(tip.amount, pull > DRAW.lean || tin.lean > 0.1 ? 1 : 0, P.tipS, PHYS_DT);
  if (!hold) tip.amount = 0;   // its lid still takes its time to shut

  tin.mouth.set(tin.spec.r, tin.spec.h / 2, 0).applyQuaternion(quatOf(prop.body)).add(prop.body.translation());
  // Once it has begun, the whole scoop falls.
  if (!tin.falling && tin.tipping && tin.lean > P.pours) { tin.falling = P.s; tell("scoop", { tin: tin }); }
  if (!tin.falling) return;
  var part = Math.min(PHYS_DT, tin.falling), under = streamFrom(tin.mouth, null);
  tin.falling = tin.falling - part < 1e-6 ? 0 : tin.falling - part;
  tin.into = under.vessel;
  tin.fall = under.fall;
  tin.fellAt = boatWorldToLocalPoint({ x: tin.mouth.x, y: tin.mouth.y - under.fall, z: tin.mouth.z });
  addPowder(under.vessel, tin.spec.powder, part / P.s);
  if (!tin.falling) tin.given = true;
}

/** The tin that is about to tip into `v` or does so, or none. Asked by the kettle's lid. */
export function scoopFor(v) {
  return worldState.tins.find(function (tin) { return tin.over === v && (tin.beside && !tin.given || tin.falling || tin.lean > 0.05); });
}

/** Once per substep, after the hands' forces and before the step. */
export function stepScoops() {
  worldState.tins.forEach(step);
}
