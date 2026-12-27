/**
 * @module state/player
 * Live first-person player pose, horizontal velocity, impact knockback
 * velocity, head-bob phase, and supporting surface height.
 * Based on `checkpoint/index.html`, plus impact knockback fields.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y, START } from "../config/boat.js";

/**
 * @typedef {Object} PlayerState
 * @property {number} x - World X position (m)
 * @property {number} z - World Z position (m)
 * @property {number} yaw - Look yaw (rad)
 * @property {number} pitch - Look pitch (rad)
 * @property {number} vx - Current X velocity (m/s)
 * @property {number} vz - Current Z velocity (m/s)
 * @property {number} knockVx - Transient X knockback velocity from heavy/fast prop impacts (m/s)
 * @property {number} knockVz - Transient Z knockback velocity from heavy/fast prop impacts (m/s)
 * @property {boolean} walking - Move input held this frame (false while merely sliding on the tilt)
 * @property {number} bobPhase - Stride phase for head bob
 * @property {number} stride - Metres the player covers per step right now (shorter on the companionway)
 * @property {number} bobAmp - Current bob amplitude
 * @property {number} bobTimer - Sample-and-hold bob update timer
 * @property {number} bobY - Current vertical bob offset (m)
 * @property {number} feetY - Boat-local Y of the surface under the feet
 * @property {any} peek - Peeking over the rail (player/peek.js): where the eyes are from upright, boat-local; `drawer`: the same into a drawer (player/drawerPeek.js)
 * @property {any} sit - Sitting on the chair (player/sit.js): `phase`, `by`, `low`, where the eyes are from upright, `chair` and where it is moved to (`want`)
 * @property {any} figure - The player's figure, posed each frame (player/figure/)
 */

/** @type {PlayerState} */
export var player = {
  x: START.x, z: START.z, yaw: START.yaw, pitch: START.pitch,
  vx: 0, vz: 0,
  knockVx: 0, knockVz: 0,
  walking: false,
  bobPhase: 0, stride: 1, bobAmp: 0, bobTimer: 0,
  peek: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, by: 0, tip: 0, toes: 0, over: false, rail: null, lastX: NaN, lastZ: NaN,
    drawer: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, by: 0, tip: 0, rail: null, into: null, full: null } },
  sit: { phase: "", by: 0, low: 0, x: 0, y: 0, z: 0, vlow: 0, vx: 0, vy: 0, vz: 0, tilt: new THREE.Quaternion(), face: 0, chair: null, want: null },
  figure: null,
  bobY: 0,
  // Boat-local Y of the surface under the feet — the standing
  // level. updatePlayer() reads it from standingLevelY(): the
  // deck, the companionway slope or the sunken cabin floor, so
  // eye, shadow, capsule and floor reach all agree about which
  // floor you are on.
  feetY: DECK_WORLD_Y
};
