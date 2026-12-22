/**
 * @module state/boat
 * Shared dynamic pose, interpolation snapshots, wave clock, and calm-sea /
 * test-override flags for the physics-driven rocking tugboat.
 */

import { THREE } from "../lib/three.js";

/**
 * @typedef {Object} BoatState
 * @property {THREE.Vector3} pos - Physics-step world position (m)
 * @property {THREE.Quaternion} quat - Physics-step world orientation
 * @property {THREE.Vector3} prevPos - Previous substep world position (m)
 * @property {THREE.Vector3} currPos - Latest substep world position (m)
 * @property {THREE.Quaternion} prevQuat - Previous substep orientation
 * @property {THREE.Quaternion} currQuat - Latest substep orientation
 * @property {THREE.Vector3} renderPos - Interpolated frame world position (m)
 * @property {THREE.Quaternion} renderQuat - Interpolated frame orientation
 * @property {THREE.Vector3} linVel - World linear velocity (m/s)
 * @property {THREE.Vector3} angVel - World angular velocity (rad/s)
 * @property {number} waveTime - Elapsed wave field clock (s)
 * @property {boolean} seaCalm - True when sea & boat are frozen flat (reducedMotion or tests)
 * @property {boolean} manualPoseLock - True when setBoatPose pins the boat for deterministic tests
 * @property {boolean} inPhysicsStep - True while inside stepPhysics substeps so helpers read physics pose
 * @property {number} roll - Cached roll angle about local Z (rad)
 * @property {number} pitch - Cached pitch angle about local X (rad)
 * @property {number} yaw - Cached yaw angle about local Y (rad)
 * @property {Array<{x: number, y: number, z: number, k: number, weight: number}>} buoyancyPoints - Hull sample points in boat-local world-scale metres
 * @property {WeakMap<object, number>} propPrevDeckVy - Previous boat-local Y velocity per prop for landing impulse detection
 */

/** @type {BoatState} */
export var boatState = {
  pos: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  prevPos: new THREE.Vector3(),
  currPos: new THREE.Vector3(),
  prevQuat: new THREE.Quaternion(),
  currQuat: new THREE.Quaternion(),
  renderPos: new THREE.Vector3(),
  renderQuat: new THREE.Quaternion(),
  linVel: new THREE.Vector3(),
  angVel: new THREE.Vector3(),
  waveTime: 0,
  seaCalm: false,
  manualPoseLock: false,
  inPhysicsStep: false,
  roll: 0,
  pitch: 0,
  yaw: 0,
  buoyancyPoints: [],
  propPrevDeckVy: new WeakMap()
};
