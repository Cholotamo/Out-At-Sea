/**
 * @module render/water
 * What is seen of the tap and the kettle: the tap's stream, the kettle's lid and cap, its steam (`render/puffs.js`), and a hot mug's. What they do is
 * `physics/water.js`; the water in the kettle is drawn like any vessel's (`render/vesselWater.js`).
 */

import { THREE } from "../lib/three.js";
import { KETTLE, LID, MUG_STEAM, STEAM, STEAM_FROM, TAP } from "../config/water.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { boatLocalToWorldPoint } from "../physics/boatPhysics.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { heldUpBy } from "../interaction/heldUp.js";
import { levelIn } from "../physics/vessels.js";
import { buildPuffs } from "./puffs.js";
import { buildStream, dyeStream, showStream, unseen } from "./vesselWater.js";

var parts = null;

/** On its hinge, or on its way back to it from wherever it lay. */
function placeLid(kettle, group) {
  var lid = kettle.lidPart, home = new THREE.Vector3(0, KETTLE.h / 2, -KETTLE.neck), k = kettle.lidBack * kettle.lidBack;
  lid.position.copy(home);
  if (!k) return;
  var back = group.quaternion.clone().invert(), was = lid.quaternion.clone();
  lid.position.copy(kettle.lidFrom.at).sub(group.position).applyQuaternion(back).lerp(home, 1 - k);
  lid.position.y += 0.25 * Math.sin(Math.PI * k) * k;   // over the handle, not through it
  lid.quaternion.copy(back).multiply(kettle.lidFrom.turn).slerp(was, 1 - k);
}

/** So long as it steams, it is hot enough for coffee and tea. */
function showMugSteam(steam, dt) {
  var mug = worldState.vessels.find(function (v) { return v.prop.name === "mug"; }), g = mug.prop.group, u = steam.material.uniforms;
  steam.visible = mug.litres > 0 && mug.heat > STEAM_FROM && g.visible;
  if (!steam.visible) return;
  var hold = holdForProp(mug.prop);
  u.uAmount.value = (hold ? 1 - 0.6 * heldUpBy(hold) : 1) * (0.55 + 0.45 * (mug.heat - STEAM_FROM) / (1 - STEAM_FROM));   // close to the eyes it would hide the room
  u.uTime.value += dt * (runtimeState.reducedMotion ? 0.4 : 1);
  steam.position.set(0, levelIn(mug), 0).applyQuaternion(g.quaternion).add(g.position);
}

/** After the boat and the kettle have been placed for this frame. */
export function updateWater(dt) {
  parts = parts || { tap: buildStream(0.0075), spout: buildStream(0.006), steam: unseen(buildPuffs(STEAM)), mugSteam: unseen(buildPuffs(MUG_STEAM)) };
  if (!parts.steam.parent) sceneState.scene.add(parts.steam, parts.mugSteam);
  var tap = worldState.tap, kettle = worldState.kettle, group = kettle.prop.group, still = runtimeState.reducedMotion;
  showStream(parts.tap, tap.on, boatLocalToWorldPoint({ x: TAP.mouth.x, y: TAP.mouth.y - 0.005, z: TAP.z }), tap.fall, !tap.into || tap.into.shut);
  var tip = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(group.quaternion).add(group.position);
  var seen = group.visible;

  // Boiling, the lid jumps, and the cap with it.
  var shake = kettle.boiling ? Math.abs(Math.sin(runtimeState.elapsed * 31) * Math.sin(runtimeState.elapsed * 13)) * (still ? 0.3 : 1) : 0;
  kettle.lidPart.rotation.set(-LID.open * kettle.lid - LID.rattle * shake, 0, 0);
  placeLid(kettle, group);
  var pour = kettle.pour;
  dyeStream(parts.spout, kettle);
  showStream(parts.spout, pour.on && seen, tip, pour.fall, !pour.to);
  kettle.cap.rotation.z = pour.on ? 1.9 : 0.12 * shake * kettle.whistle;

  showMugSteam(parts.mugSteam, dt);
  var steam = parts.steam, u = steam.material.uniforms;
  u.uAmount.value = kettle.steam;
  steam.visible = kettle.steam > 0.03 && seen;
  if (!steam.visible) return;
  u.uTime.value += dt * (still ? 0.4 : 0.55 + 0.75 * kettle.steam);
  // Without its lid, straight up out of the top.
  if (kettle.lidOff) steam.position.set(0, KETTLE.h / 2, 0).applyQuaternion(group.quaternion).add(group.position);
  else steam.position.copy(tip);
  u.uOut.value.set(kettle.lidOff ? 0 : 0.72, 0.69, 0).applyQuaternion(group.quaternion).multiplyScalar(kettle.steam * kettle.steam);
}
