/**
 * @module state/physics
 * Rapier3D world handle, kinematic boat body, player kinematic sensor body,
 * accumulator, and collision group bitmasks.
 */

/* Collision groups. Constrained interactables (the hatch
   lid, future doors/drawers/valves) sit in their own group
   whose filter deliberately excludes the player: a
   kinematic capsule shoving a jointed lid in the solver
   is a fight — the capsule cannot yield, the joint will
   not break, and the lid buzzes. Boat hull/deck and free
   props still collide with both. Free props also keep
   GRP_PLAYER out of their filter so shoving them with your
   shins is manual (footprint blocking + capped push force)
   instead of infinite-force capsule squeezing. */
var GRP_WORLD = 1, GRP_PROP = 2, GRP_PLAYER = 4,
    GRP_CONSTRAINED = 8, GRP_ROPE = 16, GRP_POST = 32;

export function interactionGroups(membership, filter) {
  return (membership << 16) | filter;
}

export var GROUPS_WORLD = interactionGroups(GRP_WORLD,
  GRP_PROP | GRP_PLAYER | GRP_CONSTRAINED | GRP_ROPE);
/* The bollards: part of the boat to all but the rope end that is tied to one. */
export var GROUPS_POST = interactionGroups(GRP_POST,
  GRP_PROP | GRP_PLAYER | GRP_CONSTRAINED | GRP_ROPE);
export var GROUPS_PROP = interactionGroups(GRP_PROP,
  GRP_WORLD | GRP_POST | GRP_PROP | GRP_PLAYER | GRP_CONSTRAINED | GRP_ROPE);
export var GROUPS_PROP_HELD = interactionGroups(GRP_PROP,
  GRP_WORLD | GRP_POST | GRP_PROP | GRP_CONSTRAINED | GRP_ROPE);
/* The rope meets all but itself and the player, held or not (`groups` in the tuning of its segments: anything may name its own). */
export var GROUPS_ROPE = interactionGroups(GRP_ROPE, GRP_WORLD | GRP_POST | GRP_PROP | GRP_CONSTRAINED);
/* Its end while it is tied or about to be: it lies in among the posts. */
export var GROUPS_ROPE_TIED = interactionGroups(GRP_ROPE, GRP_WORLD | GRP_PROP | GRP_CONSTRAINED);
/* What a rope has to go round, for a ray along it: the boat, without its bollards. */
export var GROUPS_SIGHT = interactionGroups(GRP_ROPE, GRP_WORLD);
/* A piece of it in the hand that hauls: it passes the rail as what is pocketed does. */
export var GROUPS_ROPE_HAULED = interactionGroups(GRP_ROPE, GRP_PROP | GRP_CONSTRAINED);
/* Rolling rim disc on the bucket mouth: a prop member that
   only filters the boat/world, so on its side the bucket
   rolls on a smooth circular rim while other props, the
   player and jointed lids still pass through the open
   mouth. Never in prop.colliders, so grab/release group
   swaps leave it alone. */
export var GROUPS_PROP_RIM = interactionGroups(GRP_PROP, GRP_WORLD | GRP_POST);
export var GROUPS_PLAYER = interactionGroups(GRP_PLAYER, GRP_PROP);
export var GROUPS_CONSTRAINED = interactionGroups(GRP_CONSTRAINED,
  GRP_WORLD | GRP_POST | GRP_PROP | GRP_CONSTRAINED | GRP_ROPE);
/* A drawer keeps to its slide by the joint alone: rubbing on the case round it
   would jam it. What is in it still meets both. The stove's wheel, on its hinge, likewise. */
export var GROUPS_DRAWER = interactionGroups(GRP_CONSTRAINED, GRP_PROP | GRP_ROPE);

/**
 * @typedef {Object} PhysicsState
 * @property {boolean} ready - True once Rapier WASM initialized and world is built
 * @property {any} world - Rapier.World instance
 * @property {any} boatBody - Kinematic rigid body carrying all tugboat colliders and joint anchors
 * @property {any} playerBody - Kinematic capsule sensor mirroring the player
 * @property {number} acc - Fixed-step physics accumulator (s)
 * @property {any} eventQueue - Rapier.EventQueue for contact force events
 * @property {Map<number, object>} colliderMeta - Collider handle -> surface/prop/constrained metadata
 */

/** @type {PhysicsState} */
export var physicsState = {
  ready: false,
  world: null,
  boatBody: null,
  playerBody: null,
  acc: 0,
  eventQueue: null,
  colliderMeta: new Map()
};
