/**
 * @module physics/scoop
 * The coffee tin and the tea tin over the mug. In a hand and near it, the tin alone is drawn there, tips itself (`prop.tip`), and one scoop falls:
 * into the mug, or whatever is under it by then. Then it rights itself and waits there, and gives no more until the hand has moved off
 * and come back. Its lid opens as it tips. Settings: `SCOOP` in `config/tins.js`. Drawn by `render/powder.js`.
 */

import { THREE } from "../lib/three.js";
import { quatOf } from "../lib/pose.js";
import { DRAW } from "../config/drawing.js";
import { PHYS_DT } from "../config/interaction.js";
import { SCOOP } from "../config/tins.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { heldUpBy } from "../interaction/heldUp.js";
import { pocketHas } from "../interaction/pocket.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { drawAt, drawTo, handOff } from "./drawing.js";
import { addPowder, streamFrom } from "./vessels.js";

var P = SCOOP;

/** Its edge over the middle of the mug: where the tin's middle goes, and how it is turned once it has tipped so far. */
function pose(tin, mug, hold) {
  var at = mug.prop.body.translation(), from = tin.prop.body.translation();
  // From the side it is on, or that of the hand; settled before it starts to turn.
  if (!tin.beside || !tin.side) {
    var hand = P.handSide * hold.handSide;
    tin.side = new THREE.Vector3(from.x - at.x + Math.cos(player.yaw) * hand, 0, from.z - at.z - Math.sin(player.yaw) * hand).normalize();
  }
  var side = tin.side, lean = tin.lean * P.lean;
  var x = side.clone().multiplyScalar(-Math.cos(lean)).setY(-Math.sin(lean)), y = side.clone().multiplyScalar(-Math.sin(lean)).setY(Math.cos(lean));
  var quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  var rim = new THREE.Vector3(0, mug.shape.rim, 0).applyQuaternion(quatOf(mug.prop.body)).add(at);
  function middle(q, up) { return rim.clone().sub(new THREE.Vector3(tin.spec.r, tin.spec.h / 2, 0).applyQuaternion(q)).setY(rim.y + up); }
  var edge = new THREE.Vector3(tin.spec.r, tin.spec.h / 2, 0).applyQuaternion(quat);
  var goal = middle(quat, P.over + P.lift * (1 - tin.lean) - edge.y), off = Math.hypot(from.x - goal.x, from.z - goal.z);
  var rest = rim.clone().addScaledVector(side, tin.spec.r).setY(rim.y + P.over + P.lift - tin.spec.h / 2);
  return { middle: goal, via: goal.clone().setY(goal.y + Math.min(P.clear, off)), rest: rest, quat: quat };
}

function step(tin, mug) {
  var prop = tin.prop, tip = prop.tip, hold = holdForProp(prop), pull = 0, ready = false, off = Infinity;
  var upright = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(mug.prop.body)).y > P.upright;
  if (hold && upright && !pocketHas(mug.prop) && !mug.prop.inWater && !prop.inWater) {
    var to = pose(tin, mug, hold);
    // At the player's mouth the mug is left alone.
    var mugHold = holdForProp(mug.prop);
    off = handOff(prop, mug.prop.body.translation(), hold, to.rest);
    var range = tin.given ? P.waits : tin.tipping || tin.falling ? DRAW : P.draw;   // what it has begun it finishes
    pull = drawAt(off, range) * (1 - (mugHold ? heldUpBy(mugHold) : 0));
    drawTo(prop, mug.prop.body, hold, to.via, pull);
    tip.quat.copy(to.quat);
    var dist = to.middle.distanceTo(prop.body.translation());
    ready = pull > DRAW.lean && dist < (tin.tipping ? P.tipFar : P.tipNear) && to.quat.angleTo(quatOf(prop.body)) < P.facing;
  }
  tin.beside = pull > 0;
  // Let go of early, it is not away yet: that takes the hand well clear.
  if (off > DRAW.gone) tin.given = false;
  tin.tipping = ready && !tin.given;
  var ease = 1 - Math.exp(-PHYS_DT / P.tipS);
  tin.lean += ((tin.tipping ? 1 : 0) - tin.lean) * ease;
  tip.amount += ((pull > DRAW.lean || tin.lean > 0.1 ? 1 : 0) - tip.amount) * ease;
  if (!hold) tip.amount = 0;   // its lid still takes its time to shut

  tin.mouth.set(tin.spec.r, tin.spec.h / 2, 0).applyQuaternion(quatOf(prop.body)).add(prop.body.translation());
  // Once it has begun, the whole scoop falls.
  if (!tin.falling && tin.tipping && tin.lean > P.pours) tin.falling = P.s;
  if (!tin.falling) return;
  var part = Math.min(PHYS_DT, tin.falling), under = streamFrom(tin.mouth, null);
  tin.falling = tin.falling - part < 1e-6 ? 0 : tin.falling - part;
  tin.into = under.vessel;
  tin.fall = under.fall;
  tin.fellAt = boatWorldToLocalPoint({ x: tin.mouth.x, y: tin.mouth.y - under.fall, z: tin.mouth.z });
  addPowder(under.vessel, tin.spec.powder, part / P.s);
  if (!tin.falling) tin.given = true;
}

/** Once per substep, after the hands' forces and before the step. */
export function stepScoops() {
  var mug = worldState.vessels.find(function (v) { return v.prop.name === "mug"; });
  worldState.tins.forEach(function (tin) { step(tin, mug); });
}
