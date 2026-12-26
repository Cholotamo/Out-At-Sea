/**
 * @module render/oilStream
 * The thin thread of oil from the bottle's mouth to the lantern's filler, there only
 * while it pours. It casts no shadow and cannot be tapped.
 */

import { THREE } from "../lib/three.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import { FILLER, LANTERN } from "../config/lantern.js";
import { BOTTLE } from "../config/oilBottle.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";

/** A thread one metre long hanging from the mouth, to be scaled to length. */
export function buildStream(material) {
  var geo = new THREE.CylinderGeometry(0.0042, 0.003, 1, 5).toNonIndexed().translate(0, -0.5, 0);
  geo.computeVertexNormals();
  var stream = new THREE.Mesh(geo, material);
  stream.layers.set(LAYER_NO_SHADOW);
  stream.raycast = function () {};
  stream.visible = false;
  stream.position.y = BOTTLE.h / 2;
  return stream;
}

/** After the bottle and the lantern have been placed for this frame. */
export function updateOilStream() {
  var bottle = worldState.oilBottle, stream = bottle.stream;
  stream.visible = bottle.pouring;
  if (!bottle.pouring) return;
  var group = bottle.prop.group, lamp = worldState.lantern.prop.group;
  var mouth = new THREE.Vector3(0, BOTTLE.h / 2, 0).applyQuaternion(group.quaternion).add(group.position);
  var fall = mouth.y - (lamp.position.y + LANTERN.bottom + LANTERN.tankH + FILLER.top);
  // It reaches the tank a moment after it starts, and wavers a little.
  var length = Math.max(0.004, Math.min(fall, bottle.pourFor * 0.35));
  var t = runtimeState.reducedMotion ? 0 : runtimeState.elapsed;
  stream.scale.set(1 + 0.2 * Math.sin(t * 9), length, 1 + 0.2 * Math.sin(t * 7 + 1));
  stream.quaternion.copy(group.quaternion).invert();   // falls straight down, however the bottle leans
}
