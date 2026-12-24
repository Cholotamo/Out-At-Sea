/**
 * @module state/world
 * Boat geometry registries shared across rendering, collision, picking,
 * and physics setup: static colliders, dynamic props, constrained
 * interactables, grab occluders, and lofted hull stations.
 */

/**
 * @typedef {Object} WorldState
 * @property {Array<any>} colliders - Movement AABB colliders (world space)
 * @property {Array<any>} props - Dynamic physics props (bucket, crate, wrench, cabin chair)
 * @property {Array<any>} constrainedInteractables - Jointed fixtures (hatch, door)
 * @property {Array<any>} magnets - Live special-interaction pairs (physics/magnets.js)
 * @property {Array<any>} grabOccluders - Boat meshes that block line-of-sight grabs
 * @property {any} figure - The figure: `limbs` (its props), `byName`, `joints` (physics/figure.js)
 * @property {Array<Array<number>>} HULL_STATIONS - Hull cross-section control points
 */

/** @type {WorldState} */
export var worldState = {
  colliders: [],
  props: [],
  constrainedInteractables: [],
  magnets: [],
  figure: null,
  grabOccluders: [],
  HULL_STATIONS: []
};
