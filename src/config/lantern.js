/**
 * @module config/lantern
 * The cabin lantern: size, roof hook, light, and the dithered edge every shadow
 * shares (see docs/cabin-design.md). Metres, boat-local where it is a place.
 */

import { CABIN_CEILING_Y } from "./cabin.js";
import { TABLE } from "./furniture.js";

/* ================= Object =================
   Its middle is the middle of the flame. */
export var LANTERN = { mass: 1.2, baseR: 0.085, bodyR: 0.066, bottom: -0.115, capTop: 0.105,
  baseH: 0.06, tankH: 0.05, handleTop: 0.18 };     // underside of the hoop's top, where hook and hand hold it
/** Its two fittings, on the tank's shoulder: the filler, where oil goes in, and the fuse,
    where it is lit. `angle` is round its own y, from +x towards +z. On its hook the filler
    faces the cabin door, a little to port, and the fuse the port side, so both are in reach from the open floor,
    and neither thing used on them hides the other. */
export var FILLER = { angle: 138 * Math.PI / 180, r: 0.075, tube: 0.011, top: 0.013 };
export var FUSE = { angle: 228 * Math.PI / 180, r: 0.07, tube: 0.007, top: 0.02 };
/** Drawing a held lighter or bottle to its fitting, by how far off the hand is, in m: all the
    lantern's within `full`, all the hand's beyond `gone`. It lets go some 12 degrees off aim. */
export var DRAW = { full: 0.15, gone: 0.22, deep: 0.5, damp: 8, lean: 0.5 };
/** Where the handle rests on the roof hook: over the middle of the table. */
export var LANTERN_HOOK = {
  x: (TABLE.x0 + TABLE.x1) / 2, y: CABIN_CEILING_Y - 0.1, z: (TABLE.z0 + TABLE.z1) / 2
};

/* ================= Light ================= */
export var LAMP_COLOR = [0.65, 0.403, 0.156];   // strength times warm colour
export var LAMP_RANGE = 3.2;             // m to nothing
export var LAMP_STEPS = 4;               // flat bands of light
export var LAMP_BAND_DITHER = 0.35;      // share of a band that is dotted where two meet
export var LAMP_BASE_TAN = 0.16;         // half-width of the base's dark spot per metre below: far
                                         // narrower than a real one, which would darken the whole table
export var LAMP_FLICKER = 0.045;         // share of the brightness that comes and goes
export var LAMP_FAR_AWAY = 6;            // m from the eye: shadows then redrawn a side at a time

/* ================= Oil ================= */
export var LAMP_BURN_S = 60;             // a full lantern; 420 once accepted (docs/cabin-design.md)
export var LAMP_LOW_OIL = 0.25;          // share of the oil below which it burns low
export var LAMP_LOW = 0.42;              // brightness burning low; there is only that and full
export var LAMP_CATCH_LOW_S = 1.2;       // burns low this long after catching

/* ================= Shadows ================= */
export var SHADOW_EDGE = 0.05;           // m either side of a shadow's edge that is dotted
/** Cheaper and cheaper, stepped through only while the game runs slowly. */
export var SHADOW_QUALITY = [
  { taps: 8, size: 512, sides: 6 },
  { taps: 4, size: 512, sides: 6 },
  { taps: 4, size: 256, sides: 6 },
  { taps: 4, size: 256, sides: 3 },
  { taps: 4, size: 256, sides: 1 }
];
export var SLOW_FRAME_MS = 22;           // average that counts as slow
export var SLOW_CHECK_S = 2;             // averaged over this long
