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
 * @property {Array<any>} constrainedInteractables - Jointed fixtures (hatch, door, drawers, the stove's wheel, the tap's lever)
 * @property {Array<any>} magnets - Live special-interaction pairs (physics/magnets.js)
 * @property {any} lantern - { prop, glassMat, lit, oil (0..1), litFor (s), glow (brightness shown, 0..1) }
 * @property {any} stove - { group (fixed to the boat), wheel (the fixture), flames, smoke, fuel (0 off, 1 low, 2 high, by the wheel), lit, litFor (s), glow (brightness shown, 0..1) } (world/stove.js)
 * @property {Array<any>} streams - Wherever water can fall from: the tap, the kettle's spout, each vessel's rim. { on, fall (m), to (the open vessel it lands in, or null), and what it was made with } (`addStream()`, physics/streams.js)
 * @property {any} tap - One of the streams, with { lever (the fixture), into (the vessel under it, also a shut one, or null) } (physics/water.js)
 * @property {Array<any>} vessels - What holds water (physics/vessels.js), each { prop, shape (config/vessels.js), litres, heat (0 cold .. 1 boiling), color and strength (of coffee or tea in it: physics/liquids.js), powder ({ coffee, tea }, scoops not yet dissolved), shut (nothing gets in or out), brim (l, no longer fits), slop (l, a knock still throws out), knock (m/s, this step, 0 if slight), wasGoing (its velocity last step), spilling (water leaves over its rim), spill (the stream it makes, not on while it runs into the mouth), sips (it is at the mouth, leaning), dipped (its rim is under the water of a wider one, or the sea), under (the share of its hollow that is), onRing and onFire (what has a `foot`), boiling, steam and whistle (0..1, eased), noise (of the water, 0..1), rattleIn (s) (what `boils`: physics/heat.js), rim (from its middle to where what it spills starts to fall, world axes), runs (the part of its outline the water runs down first), dry (its mass empty), dryPart (that of its first collider), pockets (goes in one, empty), slosh (its water swinging, only for the sound: physics/slosh.js) }
 * @property {any} kettle - The vessel that also has { lid (0..1, lifted), lidOff (null until the first step puts it on), lidProp (the loose lid), lidBack (1..0 on its way back on), lidFrom (where from: at, turn), pour ({ filling, beside (the mug has it, until the hand moves off), tipping, lean (0..1, how far it has tipped), pull (how much of it the mug has, 0..1), over (the vessel it goes to), side (of that it stands on), and it is one of the streams: physics/kettlePour.js), and its parts lidPart, cap } (physics/water.js, physics/kettleLid.js)
 * @property {Array<any>} wicks - What the lighter can light: the lantern's fuse and the stove's ring (`addWick()`, physics/lighter.js)
 * @property {any} drinks - What the player has drunk: litres; brewed, those of coffee and tea; finished, how many full mugs that makes. Only counted, for the time of day later.
 * @property {Array<any>} tins - Coffee and tea (physics/scoop.js), each { prop, spec (config/tins.js), lidPart, lean (0..1, tipped), tipping, beside (the mug), over (the vessel it goes to), side (of that it is on), given (its scoop, until the hand has moved off), falling (s it still falls), mouth (world), into (vessel or null), fall (m), fellAt (where it lands, boat space) }
 * @property {Array<any>} puddles - { x, y, z (boat-local), wet (l), shown (likewise, eased), color and strength (0 is water; as a vessel's), comes (s until the first of it lands), reach, ends and shape (per spoke), mesh } (world/puddles.js)
 * @property {any} oilBottle - { prop (with `tip`: { neck, amount 0..1 }), stream, filling (until full), drawn (0..1, eases off once full), tipping, pouring, pourFor (s) }
 * @property {any} lighter - { prop (with `tip`: { quat, amount 0..1 }), lidPart, flame, open, openFor (s), burning, leaning, at (what it was last drawn to: one of the `wicks`), touching (the fuse or ring), flip (which way round it leans in), heat (s of that), lid (0..1) }
 * @property {any} compass - { prop, lidPart, needle, open, lid (0..1), heading (of the dial's N, clockwise from north), points (where the needle points, likewise), speed (rad/s) }
 * @property {any} notebook - { prop, pages (the ink of all 40, null while there is none: interaction/ink.js), inked (a count for each, up with its ink), places (where the pen is on each pair of pages) and scribbles (those on it, by pair too; both as in interaction/scribbleLines.js), drawing (in draw mode), spread (0..19, the pages lying open), reading, ready (s it has been right in), up, lid (0..1), turning: [{ k (the sheet between spreads k and k+1), t (0 right .. 1 left), v, goal, held, bend, skew }], shift (lines, where it is in the view), and its parts }
 * @property {any} pen - { prop, tip (where its point is on the open book, in dots; null at rest in the cell), stroke (the one being made: interaction/writing.js), trail (the lines on the writing pad), scribble (its dots on the open book, until it is done), due (ms: then it is), rev (up with anything seen of it), spread (it was last on), drawn (px, this frame), up (0..1, on the page), point (lines from the middle of the book), side (its hand), noise (0..1) }
 * @property {Array<any>} ropes - Each { spec (its row of config/rope.js), segments (its props, from end to end), half (of one's length, m), hinges (between them), skin (what is seen: render/ropeSkin.js), coil (the prop it is when coiled up, or null), coiled (that is the one in play now), roll (while it runs into the hand or out of it: render/ropeRoll.js) } (physics/rope.js, physics/coil.js)
 * @property {Array<any>} tyingPlaces - Each { spec (its row of config/knots.js), at (boat space, or that of `prop`), prop (the loose thing it is on, or null: the boat), mesh (its knot), tied (the rope segment tied there, or null), end (which tip of it: 1 or -1), joint, (physics/knots.js); pulled (m, of a pull that is to untie it), by (that gesture), pulledAt (ms), turn (the gesture it was tied in) } (interaction/tying.js)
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
  ropes: [],
  tyingPlaces: [],
  lantern: null,
  lighter: null,
  stove: null,
  tap: null,
  kettle: null,
  puddles: [],
  vessels: [],
  streams: [],
  wicks: [],
  drinks: { litres: 0, brewed: 0, finished: 0 },
  tins: [],
  oilBottle: null,
  compass: null,
  notebook: null,
  pen: null,
  grabOccluders: [],
  HULL_STATIONS: []
};
