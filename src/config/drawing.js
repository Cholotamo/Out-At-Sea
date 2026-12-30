/**
 * @module config/drawing
 * How any tool in the hand is drawn to its place (`physics/drawing.js`). Metres; `deep`: how much too near or too far counts beside to the side.
 */

/** By how far off the hand is, in m: all the
    place's within `full`, all the hand's beyond `gone`. It lets go some 12 degrees off aim. */
export var DRAW = { full: 0.15, gone: 0.22, deep: 0.5, damp: 8, lean: 0.5 };
