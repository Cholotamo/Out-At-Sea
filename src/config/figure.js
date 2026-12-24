/**
 * @module config/figure
 * The figure: its limbs and joints, measured standing upright in metres from the
 * floor between its feet, facing -z like the player, its eyes at the player's
 * eye height (EYE, 1.65). One list drives what is drawn, collided and jointed.
 */

import { DECK_WORLD_Y } from "./boat.js";

/* Limbs: `at` is the centre. `capsule` is [radius, half length of its straight
   part] along y, `box` half extents. `side` 0 is modelled once; the others twice,
   for x (right, starboard when facing the bow) and -x. `ahead` limbs measure
   their angles from pointing straight ahead instead of hanging down: a ball
   joint's limits go wrong near half a turn, and arms reach right overhead. Masses add up to 45 kg,
   the weight the boat gives the player (PLAYER_WEIGHT_KG). */
export var FIGURE_LIMBS = [
  { name: "pelvis", at: [0, 1.0, 0], box: [0.145, 0.095, 0.09], mass: 7.4, torso: true },
  { name: "chest", at: [0, 1.29, 0], box: [0.16, 0.175, 0.1], mass: 11.4, torso: true },
  { name: "head", at: [0, 1.64, -0.01], capsule: [0.095, 0.025], mass: 3.6 },
  { name: "upper arm", at: [0.215, 1.275, 0], capsule: [0.045, 0.1], mass: 1.6, sides: true, ahead: true },
  { name: "forearm", at: [0.215, 0.92, 0], capsule: [0.04, 0.165], mass: 1.4, sides: true, ahead: true },
  { name: "thigh", at: [0.09, 0.71, 0], capsule: [0.07, 0.14], mass: 4.6, sides: true },
  { name: "shin", at: [0.09, 0.295, 0], capsule: [0.052, 0.15], mass: 2.5, sides: true },
  { name: "foot", at: [0.09, 0.042, -0.05], box: [0.045, 0.04, 0.125], mass: 1.2, sides: true }
];

/* Joints: [parent, child, where, limits]. Angles turn the child about the
   figure's axes, in radians: `x` positive swings a hanging limb forward (and tips
   the head and chest back), `y` twists, `z` positive swings a right limb outward.
   For the shoulder zero is
   straight ahead, so -x lowers the arm, -y swings a right arm outward, z twists.
   `hinge` bends about x only. Left limbs mirror y and z. */
export var FIGURE_JOINTS = [
  { a: "pelvis", b: "chest", at: [0, 1.1, 0], x: [-1.0, 0.35], y: [-0.5, 0.5], z: [-0.45, 0.45] },
  { a: "chest", b: "head", at: [0, 1.5, 0], x: [-0.8, 0.6], y: [-1.0, 1.0], z: [-0.5, 0.5] },
  { a: "chest", b: "upper arm", at: [0.215, 1.42, 0], x: [-2.3, 1.5], y: [-1.9, 0.7], z: [-1.2, 1.2], sides: true },
  { a: "upper arm", b: "forearm", at: [0.215, 1.13, 0], hinge: [0, 2.4], sides: true },
  { a: "pelvis", b: "thigh", at: [0.09, 0.92, 0], x: [-0.4, 1.9], y: [-0.5, 0.5], z: [-0.2, 0.8], sides: true },
  { a: "thigh", b: "shin", at: [0.09, 0.5, 0], hinge: [-2.3, 0], sides: true },
  { a: "shin", b: "foot", at: [0.09, 0.085, 0], x: [-0.6, 0.5], y: [-0.2, 0.2], z: [-0.25, 0.25], sides: true }
];

// Limp: joints only drag a little, so limbs settle instead of flapping.
export var FIGURE_JOINT_DRAG = 3.0;
export var FIGURE_SOLVER_ITERATIONS = 8;   // extra, so thirteen linked limbs stay together

// Lying on its back across the open aft deck, just ahead of where the player starts.
export var FIGURE_SPAWN = { x: 0.35, y: DECK_WORLD_Y + 0.12, z: 7.75, yaw: 1.35 };

/* A hand on the figure has a real strength in newtons instead of one that grows
   with what it holds. The figure weighs 441 N: one hand lifts a limb or drags it
   all, two together heave it up slowly. Much less, and it slides back
   from the rail more often than it goes over. */
export var FIGURE_HAND_FORCE = 280;
export var FIGURE_HAND_KP = 1100;          // N per metre the grip lags behind
export var FIGURE_HAND_KD_MAX = 90;        // N per m/s, less for light limbs
export var FIGURE_STRAIN_DIST = 1.15;      // m behind the hand before the grip starts to slip
export var FIGURE_STRAIN_TIME = 0.9;       // s of that before it does
export var FIGURE_BREAK_DIST = 1.6;        // m behind and it slips at once
export var FIGURE_WALK_LOAD = 1.1;         // walking slows by this much when a hand pulls its hardest

export var FIGURE_TORSO_PUSH_FORCE = 300;  // N, leaning on it slowly shifts it
export var FIGURE_LIMB_SCOOT_FORCE = 45;   // N, limbs give way underfoot
export var FIGURE_RESPAWN_DELAY = 5.0;     // s afloat before it is back aboard
