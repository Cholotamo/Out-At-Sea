/**
 * @module render/water
 * What is seen of the tap and the kettle: the stream from either with its splash, the kettle's lid, cap and water, and its steam
 * (`render/puffs.js`). What they do is `physics/water.js`. None of it casts shadows or can be tapped, but the lid and the cap.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { KETTLE, LID, STEAM, TAP } from "../config/water.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { worldState } from "../state/world.js";
import { boatLocalToWorldPoint } from "../physics/boatPhysics.js";
import { mergeGeos } from "../world/buildHelpers.js";
import { flatGeo, psxMaterial } from "./ps1Material.js";
import { buildPuffs } from "./puffs.js";

var parts = null;
function unseen(m) { m.layers.set(LAYER_NO_SHADOW); m.raycast = function () {}; m.visible = false; sceneState.scene.add(m); return m; }

/** A stream one metre long hanging from its mouth, and the drops where it lands. */
function buildStream(r) {
  var water = psxMaterial({ color: 0xb4d2d6, emissive: 0x2a4248 }), drops = [];
  for (var i = 0; i < 7; i++) {
    var a = i * 2.4, d = 0.012 + 0.026 * ((i * 0.37) % 1);
    drops.push([new THREE.TetrahedronGeometry(0.0045), new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 0.004 + 0.02 * ((i * 0.61) % 1), Math.sin(a) * d)]);
  }
  return {
    thread: unseen(new THREE.Mesh(flatGeo(new THREE.CylinderGeometry(r, r * 0.75, 1, 6)).translate(0, -0.5, 0), water)),
    drops: unseen(new THREE.Mesh(mergeGeos(drops), water))
  };
}
function show(stream, on, mouth, fall, runFor, splash) {
  stream.thread.visible = on;
  var t = runtimeState.reducedMotion ? 0 : runtimeState.elapsed, down = Math.max(0.004, Math.min(fall, runFor * TAP.fall));
  var d = stream.drops, tick = Math.floor(t * 14);   // hard steps, like the fire
  d.visible = on && splash && down >= fall;
  d.position.set(mouth.x, mouth.y - fall, mouth.z);
  d.rotation.y = tick * 1.9;
  d.scale.setScalar(0.7 + 0.7 * ((tick * 0.37) % 1));
  if (!on) return;
  stream.thread.position.copy(mouth);
  stream.thread.scale.set(1 + 0.12 * Math.sin(t * 23), down, 1 + 0.12 * Math.sin(t * 19 + 1));
}

/** After the boat and the kettle have been placed for this frame. */
export function updateWater(dt) {
  parts = parts || { tap: buildStream(0.0075), spout: buildStream(0.006), steam: unseen(buildPuffs(STEAM)) };
  var tap = worldState.tap, kettle = worldState.kettle, group = kettle.prop.group, still = runtimeState.reducedMotion;
  show(parts.tap, tap.on, boatLocalToWorldPoint({ x: TAP.mouth.x, y: TAP.mouth.y - 0.005, z: TAP.z }), tap.fall, tap.runFor, !tap.into);
  var tip = new THREE.Vector3(KETTLE.spout.x, KETTLE.spout.y, 0).applyQuaternion(group.quaternion).add(group.position);
  var seen = group.visible;
  show(parts.spout, kettle.pouring && seen, tip, kettle.pourFall, kettle.pourFor, true);

  // Boiling, the lid jumps, and the cap with it.
  var shake = kettle.boiling ? Math.abs(Math.sin(runtimeState.elapsed * 31) * Math.sin(runtimeState.elapsed * 13)) * (still ? 0.3 : 1) : 0;
  kettle.lidPart.rotation.x = -LID.open * kettle.lid - LID.rattle * shake;
  kettle.cap.rotation.z = kettle.pouring ? 1.9 : 0.12 * shake * kettle.whistle;
  kettle.level.visible = kettle.water > 0;
  kettle.level.position.y = KETTLE.h * (-0.38 + 0.78 * kettle.water);

  var steam = parts.steam, u = steam.material.uniforms;
  u.uAmount.value = kettle.steam;
  steam.visible = kettle.steam > 0.03 && seen;
  if (!steam.visible) return;
  u.uTime.value += dt * (still ? 0.4 : 0.55 + 0.75 * kettle.steam);
  steam.position.copy(tip);
  u.uOut.value.set(0.72, 0.69, 0).applyQuaternion(group.quaternion).multiplyScalar(kettle.steam * kettle.steam);
}
