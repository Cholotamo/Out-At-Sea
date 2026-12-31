/**
 * @module physics/kettleLid
 * The kettle's lid. Out of the hand, a knock or a tilt sends it off; in the hand, only the player turning the kettle right over. Then it is a loose thing like any other; it is among
 * `worldState.props` only while it is off. Picking the kettle up brings it back from wherever it is, and so does either of them
 * going overboard. On the kettle it is drawn as `lidPart`. Settings: `LID_OFF` in `config/water.js`.
 */

import { THREE } from "../lib/three.js";
import { holdForProp } from "../interaction/holds.js";
import { leaveSea } from "./floating.js";
import { tell } from "../state/events.js";
import { quatOf } from "../lib/pose.js";
import { PHYS_DT } from "../config/interaction.js";
import { KETTLE, LID_OFF } from "../config/water.js";
import { boatState } from "../state/boat.js";
import { worldState } from "../state/world.js";
import { releaseGrab } from "../interaction/grab.js";
import { boatWorldToLocalPoint } from "./boatPhysics.js";
import { turnedOver } from "./kettlePour.js";
import { setMotion, setPose } from "./floppy.js";
import { snapshotProp } from "./world.js";

/** Back on, out of any hand; `flies`: seen on its way there. */
function putOn(kettle, flies) {
  var lid = kettle.lidProp, props = worldState.props, hold = holdForProp(lid);
  if (hold) releaseGrab(false, hold, true);
  kettle.lidOff = false;
  kettle.slop = 0;
  kettle.lidBack = flies ? 1 : 0;
  // Where its hinge is now, which is what `lidPart` turns about.
  kettle.lidFrom.turn.copy(lid.group.quaternion);
  kettle.lidFrom.at.set(0, 0, -KETTLE.neck).applyQuaternion(lid.group.quaternion).add(lid.group.position);
  if (props.indexOf(lid) >= 0) props.splice(props.indexOf(lid), 1);
  boatState.propPrevDeckVy.delete(lid);
  lid.body.setEnabled(false);
  lid.group.visible = false;
  kettle.lidPart.visible = true;
}

function comesOff(kettle, up) {
  var lid = kettle.lidProp, body = kettle.prop.body, turn = quatOf(body), v = body.linvel(), w = body.angvel();
  // From under the handle, to the side that is not against the deck.
  var side = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
  if (Math.abs(side.y) > 0.1 ? side.y < 0 : Math.random() < 0.5) side.negate();
  var arm = side.clone().multiplyScalar(KETTLE.neck + 0.014).addScaledVector(up, KETTLE.h / 2 + 0.008);
  kettle.lidOff = true;
  kettle.lidBack = 0;
  kettle.lidPart.visible = false;
  lid.group.visible = true;
  lid.body.setEnabled(true);
  setPose(lid, arm.clone().add(body.translation()), turn);
  var go = new THREE.Vector3().copy(w).cross(arm).add(v).addScaledVector(up, LID_OFF.up).addScaledVector(side, LID_OFF.out);
  var spin = new THREE.Vector3().crossVectors(up, side).multiplyScalar(5).add(w);
  setMotion(lid, go, spin);
  snapshotProp(lid, true);
  lid.sleepTimer = 0;
  leaveSea(lid);
  worldState.props.push(lid);
}

/** Once per substep, after `noteKnocks()`. */
export function stepLid(kettle, hold, up) {
  if (kettle.lidOff === null) putOn(kettle, false);
  if (kettle.lidBack > 0) {
    kettle.lidBack = Math.max(0, kettle.lidBack - PHYS_DT / LID_OFF.back);
    if (!kettle.lidBack) tell("sound", { name: "lidRattle", at: boatWorldToLocalPoint(kettle.prop.body.translation()) });
  }
  // Each time it is picked up, and not again while it stays in the hand.
  if (hold && hold !== kettle.heldBy && kettle.lidOff) putOn(kettle, true);
  kettle.heldBy = hold;
  var off = hold ? up.y < 0 && turnedOver(hold) > LID_OFF.turned : kettle.knock || up.y < LID_OFF.tilt;
  if (off && !kettle.lidOff) comesOff(kettle, up);
  kettle.shut = !kettle.lidOff && kettle.lid < 0.5;
}

/** The kettle or its lid goes back to where it starts, `comesBack` of both: the two together. True if that is all there is to do for `prop`. */
export function lidComesBack(prop) {
  var kettle = worldState.kettle;
  if (kettle.lidOff !== false) putOn(kettle, false);
  return prop === kettle.lidProp;
}
