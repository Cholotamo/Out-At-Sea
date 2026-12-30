/**
 * @module physics/drawing
 * How a tool in the hand is drawn to a place on something else and does its work there: the lighter to a fuse, the oil bottle to
 * the filler, the kettle to the ring. How far the hand is off (`handOff`), how much of it the place has (`drawAt`), and the pull (`drawTo`).
 * Settings: `config/drawing.js`. How it is meant to feel: docs/special-interactions.md.
 */

import { THREE } from "../lib/three.js";
import { DRAW } from "../config/drawing.js";
import { physicsState } from "../state/physics.js";
import { lookDir } from "../player/eyes.js";
import { handAim, handPlace } from "../interaction/handPlace.js";
import { boatPointVelocityWorld } from "./boatPhysics.js";
import { HAND_SPRING } from "./handPhysics.js";

export function quatOf(body) {
  var r = body.rotation();
  return new THREE.Quaternion(r.x, r.y, r.z, r.w);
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
export function middleWith(grip, prop, hold) {
  return grip.sub(hold.local.clone().applyQuaternion(quatOf(prop.body)));
}

/** How much of a held thing the place has, 0..1, for a hand `off` from its place. It goes
    by where the hand is, not the thing, so it lets go as readily as it takes hold. `range`, { full, gone }: `DRAW` unless told. */
export function drawAt(off, range) {
  var R = range || DRAW, t = Math.max(0, Math.min(1, (off - R.full) / (R.gone - R.full)));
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

/** The hand has it by the handle, off its middle, and so turns it as it lifts: take that turning out. */
export function holdOver(prop, hold, share) {
  var arm = hold.local.clone().applyQuaternion(quatOf(prop.body)), t = prop.body.translation();
  var pull = new THREE.Vector3().copy(handPlace(hold)).sub(arm).sub(t).multiplyScalar(HAND_SPRING).add(new THREE.Vector3(0, 9.81 * (1 - (prop.tuning.gravityComp || 0)), 0));
  prop.body.addTorque(arm.cross(pull).multiplyScalar(-prop.mass * share), true);
}
