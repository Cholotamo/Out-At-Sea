/**
 * @module render/water
 * What is seen of heat in water: the steam of what boils and over a hot drink (`render/puffs.js`), and the kettle's lid and cap. What they do is
 * `physics/heat.js` and `physics/kettleLid.js`; the water in a vessel: `render/vesselWater.js`; what falls: `render/streams.js`.
 */

import { THREE } from "../lib/three.js";
import { holdForProp } from "../interaction/holds.js";
import { levelIn } from "../physics/liquids.js";
import { KETTLE, LID, MUG_STEAM, STEAM, STEAM_FROM } from "../config/water.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { heldUpBy } from "../interaction/heldUp.js";
import { buildPuffs } from "./puffs.js";
import { unseen } from "../world/buildHelpers.js";

var steams = new Map();

/** On its hinge, or on its way back to it from wherever it lay. */
function placeLid(kettle, group) {
  var lid = kettle.lidPart, home = new THREE.Vector3(0, KETTLE.h / 2, KETTLE.neck * kettle.lidHinge), k = kettle.lidBack * kettle.lidBack;
  lid.position.copy(home);
  if (!k) return;
  var back = group.quaternion.clone().invert(), was = lid.quaternion.clone();
  lid.position.copy(kettle.lidFrom.at).sub(group.position).applyQuaternion(back).lerp(home, 1 - k);
  lid.position.y += 0.25 * Math.sin(Math.PI * k) * k;   // over the handle, not through it
  lid.quaternion.copy(back).multiply(kettle.lidFrom.turn).slerp(was, 1 - k);
}

/** Over a hot drink. So long as it steams, it is hot enough for coffee and tea. */
function showWisps(v, steam, dt) {
  var g = v.prop.group, u = steam.material.uniforms;
  steam.visible = v.litres > 0 && v.heat > STEAM_FROM && g.visible;
  if (!steam.visible) return;
  var hold = holdForProp(v.prop);
  u.uAmount.value = (hold ? 1 - 0.6 * heldUpBy(hold) : 1) * (0.55 + 0.45 * (v.heat - STEAM_FROM) / (1 - STEAM_FROM));   // close to the eyes it would hide the room
  u.uTime.value += dt * (runtimeState.reducedMotion ? 0.4 : 1);
  steam.position.set(0, levelIn(v), 0).applyQuaternion(g.quaternion).add(g.position);
}
/** Out of what boils: through its spout if it has one, and without its lid straight up out of the top. */
function showSteam(v, steam, dt) {
  var g = v.prop.group, u = steam.material.uniforms, spout = v.pour && !v.lidOff;
  u.uAmount.value = v.steam;
  steam.visible = v.steam > 0.03 && g.visible;
  if (!steam.visible) return;
  u.uTime.value += dt * (runtimeState.reducedMotion ? 0.4 : 0.55 + 0.75 * v.steam);
  if (spout) steam.position.copy(v.pour.at());
  else steam.position.set(0, v.shape.rim, 0).applyQuaternion(g.quaternion).add(g.position);
  u.uOut.value.set(spout ? 0.72 : 0, 0.69, 0).applyQuaternion(g.quaternion).multiplyScalar(v.steam * v.steam);
}
/** Built when first asked for. */
function steamOf(v, look) {
  var its = steams.get(v) || new Map(), steam = its.get(look);
  if (steam) return steam;
  steam = unseen(buildPuffs(look));
  sceneState.scene.add(steam);
  steams.set(v, its.set(look, steam));
  return steam;
}

function showKettle(kettle) {
  // Boiling, the lid jumps, and the cap with it.
  var t = runtimeState.elapsed, shake = kettle.boiling ? Math.abs(Math.sin(t * 31) * Math.sin(t * 13)) * (runtimeState.reducedMotion ? 0.3 : 1) : 0;
  kettle.lidPart.rotation.set(-LID.open * kettle.lid - LID.rattle * shake, 0, 0);
  if (kettle.lidHinge > 0) kettle.lidPart.quaternion.premultiply(new THREE.Quaternion(0, 1, 0, 0));   // opens the other way
  placeLid(kettle, kettle.prop.group);
  kettle.cap.rotation.z = kettle.pour.on ? 1.9 : 0.12 * shake * kettle.whistle;
}

/** After the boat and all loose things have been placed for this frame. */
export function updateWater(dt) {
  showKettle(worldState.kettle);
  // Wisps last, so that they lie over the other steam.
  worldState.vessels.forEach(function (v) { if (v.shape.boils) showSteam(v, steamOf(v, STEAM), dt); });
  worldState.vessels.forEach(function (v) { if (v.shape.steams) showWisps(v, steamOf(v, MUG_STEAM), dt); });
}
