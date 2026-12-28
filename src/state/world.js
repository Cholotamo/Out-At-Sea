/**
 * @module state/world
 * Boat geometry registries shared across rendering, collision, picking,
 * and physics setup: static colliders, dynamic props, constrained
 * interactables, grab occluders, and lofted hull stations.
 */

/**
 * @typedef {Object} WorldState
 * @property {Array<any>} colliders - Movement AABB colliders (world space)
 * @property {Array<any>} props - Dynamic physics props (bucket, crate, wrench, cabin furnishings)
 * @property {Array<any>} constrainedInteractables - Jointed fixtures (hatch, door)
 * @property {Array<any>} magnets - Live special-interaction pairs (physics/magnets.js)
 * @property {any} lantern - { prop, glassMat, lit, oil (0..1), litFor (s), glow (brightness shown, 0..1) }
 * @property {any} oilBottle - { prop (with `tip`: { neck, amount 0..1 }), stream, filling (until full), drawn (0..1, eases off once full), tipping, pouring, pourFor (s) }
 * @property {any} lighter - { prop (with `tip`: { quat, amount 0..1 }), lidPart, flame, open, openFor (s), burning, leaning, touching (the lantern's fuse), flip (which way round it leans in), heat (s of that), lid (0..1) }
 * @property {any} compass - { prop, lidPart, needle, open, lid (0..1), heading (of the dial's N, clockwise from north), points (where the needle points, likewise), speed (rad/s) }
 * @property {any} notebook - { prop, pages (40 texts), spread (0..19, the pages lying open), reading, ready (s it has been right in), up, lid (0..1), turning: [{ k (the sheet between spreads k and k+1), t (0 right .. 1 left), v, goal, held, bend, skew }], shift (lines, where it is in the view), and its parts }
 * @property {any} pen - { prop, page and at (where in the notebook's text it is), capital (the next one), caps (locked), strokes and current (being drawn, screen px), due (ms: then the letter is read), rev (up with every change), up (0..1, on the page), point (lines from the middle of the book), side (its hand), noise (0..1) }
 * @property {Array<any>} grabOccluders - Boat meshes that block line-of-sight grabs
 * @property {any} figure - The figure, null unless aboard (physics/figure/state.js)
 * @property {Array<Array<number>>} HULL_STATIONS - Hull cross-section control points
 */

/** @type {WorldState} */
export var worldState = {
  colliders: [],
  props: [],
  constrainedInteractables: [],
  magnets: [],
  figure: null,
  lantern: null,
  lighter: null,
  oilBottle: null,
  compass: null,
  notebook: null,
  pen: null,
  grabOccluders: [],
  HULL_STATIONS: []
};
