/**
 * @module physics/water
 * The tap, and the order in which water does what it does, once per physics step: the kettle pours, the tap runs into whatever stands under it
 * (the kettle there lifts its lid, as it does for a tin), what was knocked spills, vessels fill and spill (`vessels.js`), and the fire warms them (`heat.js`).
 * Settings: `config/water.js`. Heard by `audio/continuous.js`.
 */

import { THREE } from "../lib/three.js";
import { holdForProp } from "../interaction/holds.js";
import { easeTo } from "../lib/maths.js";
import { quatOf } from "../lib/pose.js";
import { tell } from "../state/events.js";
import { upOf } from "./hollow.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  LEVER,
  LID,
  LIQUIDS,
  TAP
} from "../config/water.js";
import { worldState } from "../state/world.js";
import { jointAngle } from "./jointForces.js";
import { drawToRing, stepHeat } from "./heat.js";
import { stepKettlePour } from "./kettlePour.js";
import { stepLid } from "./kettleLid.js";
import { scoopFor } from "./scoop.js";
import { noteKnocks, pourInto, stepVessels } from "./vessels.js";

/** What the tap gives. */
var COLD = { heat: 0, color: LIQUIDS.water.color, strength: 0, powder: null };

function stepTap(tap) {
  var on = jointAngle(tap.lever) > LEVER.turn / 2;
  if (on !== tap.on) {
    tap.on = on;
    tell("sound", { name: on ? "tapOpen" : "tapShut", at: LEVER });
  }
  tap.into = null;
  if (!on) return;
  var to = pourInto(tap.at(), TAP.flow * PHYS_DT, COLD, null);
  tap.fall = to.fall;
  tap.into = to.vessel;
  tap.to = to.vessel && !to.vessel.shut ? to.vessel : null;
}

/** Once per substep, after the hands' forces and before the step. */
export function stepWater() {
  var tap = worldState.tap, kettle = worldState.kettle, up = upOf(kettle);
  stepKettlePour();
  worldState.vessels.forEach(drawToRing);
  stepTap(tap);
  var tin = scoopFor(kettle);
  // Away from the tin; which way it opens is settled while it is shut.
  if (kettle.lid < 0.02) kettle.lidHinge = tin && tin.side && tin.side.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(quatOf(kettle.prop.body))) < 0 ? 1 : -1;
  kettle.lid = easeTo(kettle.lid, tap.into === kettle || tin ? 1 : 0, LID.s, PHYS_DT);
  noteKnocks();
  stepLid(kettle, holdForProp(kettle.prop), up);
  stepVessels();
  stepHeat();
}
