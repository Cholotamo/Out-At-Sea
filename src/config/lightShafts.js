/**
 * @module config/lightShafts
 * Look of the light shafts and their dust in the cabin (see
 * `world/lightShafts.js` and docs/cabin-design.md).
 */

export var SHAFT_STRENGTH = 0.18;        // brightness looking straight across the middle
export var SHAFT_STEPS = 2;              // flat bands from the soft edge to the middle
export var SHAFT_FLOOR_FADE = 0.45;      // share of that left where the shaft meets the floor
export var SHAFT_NEAR_FADE = [0.15, 0.9]; // m from the eye: gone at the first, full at the second
export var DUST_PER_SHAFT = 9;
export var DUST_BRIGHTNESS = 0.4;
export var DUST_FALL_S = 70;             // seconds for a speck to sink the length of a shaft
