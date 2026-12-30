/**
 * @module physics/slosh
 * The water in a vessel, hung like a pendulum from its middle, so that it swings as it is carried, knocked or set down. Only for the
 * sound (`audio/splashes.js`): nothing is drawn or spilled by it. Settings: `SWING` in `config/vessels.js`.
 */

import { THREE } from "../lib/three.js";
import { tell } from "../state/events.js";
import { PHYS_DT } from "../config/interaction.js";
import { SWING } from "../config/vessels.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { pocketHas } from "../interaction/pocket.js";
import { player } from "../state/player.js";
import { upOf } from "./hollow.js";

/** `at`: how far it leans from the vessel's own up, in the world. `fastest`: of this swing; told as it turns back. */
export function stillWater() {
  return { at: new THREE.Vector3(), going: new THREE.Vector3(), was: null, fastest: 0, out: false, step: 0 };
}

/** Once per substep. */
export function swing(v) {
  var s = v.slosh, now = new THREE.Vector3().copy(v.prop.body.linvel()), up = upOf(v);
  if (!v.litres || up.y < 0.3 || pocketHas(v.prop)) { s.at.set(0, 0, 0); s.going.set(0, 0, 0); s.was = null; s.fastest = 0; return; }
  // Where still water would lie: against gravity and whatever the vessel is being pushed by.
  var lies = s.was ? now.clone().sub(s.was).divideScalar(9.81 * PHYS_DT) : new THREE.Vector3();
  lies.y += 1;
  lies.projectOnPlane(up);
  if (!s.was) s.at.copy(lies);
  s.was = now;
  s.at.projectOnPlane(up);
  s.going.addScaledVector(lies.sub(s.at), SWING.w * SWING.w * PHYS_DT).multiplyScalar(Math.exp(-SWING.damp * PHYS_DT))
    .projectOnPlane(up).clampLength(0, SWING.most * SWING.w);
  var step = Math.floor(player.bobPhase / Math.PI);
  if (step !== s.step && player.bobAmp > 0.3 && holdForProp(v.prop)) {
    var jolt = (SWING.step[0] + Math.random() * (SWING.step[1] - SWING.step[0])) * (step % 2 ? 1 : -1) * SWING.w;
    s.going.x += Math.cos(player.yaw) * jolt;
    s.going.z -= Math.sin(player.yaw) * jolt;
  }
  s.step = step;
  var before = s.going.dot(s.at);
  s.at.addScaledVector(s.going, PHYS_DT);
  s.fastest = Math.max(s.fastest, s.going.length() / SWING.w);
  if (before > 0) s.out = true;
  else if (s.out) { s.out = false; tell("swung", { vessel: v, hard: s.fastest }); s.fastest = 0; }
}
