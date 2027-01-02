/**
 * @module config/propSounds
 * How loose things sound, by the `sound` in their tuning (`registerProp()`). Adding an object: give it one of these, with `pitch` and
 * `loudness` in its tuning for a smaller or bigger one of the kind; only what sounds like nothing here needs a row. The game does not
 * start without one. Played by `audio/impacts.js` (hits, splashes) and `audio/continuous.js` (dragging, rolling), which name no object.
 *
 * A row:
 * - `surface`: what it is to whatever hits it: "wood", "metal", "metal_big", "metal_small", "glass", "soft" or "bedding".
 * - `knock`: the layers of a hit, each { clip (`GROUPS` in impacts.js), label, rate, mul }. `light`: another clip for a hit weaker than
 *   `below`, or also on any metal (`onMetal`). `ring`: metal hit with it rings along, from strength `from`. `open`: not dulled by a
 *   soft surface. Cloth has none: it thumps by its weight.
 * - `splash`: { clip, label, rate, mul } falling in the sea.
 * - `rub`: a voice, of a rope: one for all of it, and its pieces have none of their own.
 * - `drag`, `roll`: voices (below), and `label`, how it is called in `?audioDebug=1` instead of by its name. Only what has a
 *   `rollRadius` rolls.
 *
 * A voice, louder and higher with speed (`swell()` in continuous.js): `from`..`to` its speeds; `gain` at the top, `least` of it at the
 * bottom, bending by `bend`; `rate`: pitch at either end, times `rateMul`.
 */

import {
  DRAG_CHAIR_MUL, DRAG_CHAIR_RATE_MUL, DRAG_FABRIC_GAIN, DRAG_FABRIC_RATE_MAX, DRAG_FABRIC_RATE_MIN, DRAG_GLASS_MUL, DRAG_MAX_SPEED,
  DRAG_METAL_GAIN, DRAG_METAL_RATE_MAX, DRAG_METAL_RATE_MIN, DRAG_MIN_SPEED, DRAG_SMALL_GAIN, DRAG_SMALL_RATE_MAX, DRAG_SMALL_RATE_MIN,
  DRAG_WOOD_GAIN, DRAG_WOOD_RATE_MAX, DRAG_WOOD_RATE_MIN, GLASS_ROLL_TICK_RAD, IMPACT_BOOK_KNOCK_MUL, IMPACT_BOOK_KNOCK_RATE,
  IMPACT_BOOK_MUL, IMPACT_BOOK_RATE, IMPACT_CHAIR_MUL, IMPACT_CHAIR_RATE, IMPACT_TIN_MUL, IMPACT_TIN_RATE, ROLL_GLASS_GAIN,
  ROLL_GLASS_RATE_MAX, ROLL_GLASS_RATE_MIN, ROLL_MAX_SPIN, ROLL_METAL_GAIN, ROLL_METAL_RATE_MAX, ROLL_METAL_RATE_MIN, ROLL_MIN_SPIN,
  ROLL_TIN_MUL, ROLL_TIN_RATE_MUL, ROPE_RUB, SPLASH_BUCKET_GAIN_MUL, SPLASH_BUCKET_RATE
} from "./audio.js";

function drag(clip, gain, rate, least, more) {
  return Object.assign({ clip: clip, from: DRAG_MIN_SPEED, to: DRAG_MAX_SPEED, gain: gain, least: least, bend: 0.78, rate: rate }, more);
}
function roll(clip, gain, rate, least, bend, more) {
  return Object.assign({ clip: clip, from: ROLL_MIN_SPIN, to: ROLL_MAX_SPIN, gain: gain, least: least, bend: bend, rate: rate }, more);
}
var WOOD = [DRAG_WOOD_RATE_MIN, DRAG_WOOD_RATE_MAX], SMALL = [DRAG_SMALL_RATE_MIN, DRAG_SMALL_RATE_MAX], METAL = [ROLL_METAL_RATE_MIN, ROLL_METAL_RATE_MAX];
var BIG_SPLASH = { clip: "splashBig", label: "splashBig" }, SMALL_SPLASH = { clip: "splashSmall", label: "splashSm" };

/** Anything dragged over bedding, or bedding over anything. */
export var FABRIC = drag("dragFabric", DRAG_FABRIC_GAIN, [DRAG_FABRIC_RATE_MIN, DRAG_FABRIC_RATE_MAX], 0.16);

export var PROP_SOUNDS = {
  crate: {
    surface: "wood",
    knock: [{ clip: "crate", label: "crate", ring: { clip: "metalSmall", label: "crate+metal", from: 0.45, strength: 0.7, mul: 0.38 } }],
    splash: BIG_SPLASH,
    drag: drag("dragWood", DRAG_WOOD_GAIN, WOOD, 0.16)
  },
  // The crate's knock, a touch drier.
  chair: {
    surface: "wood",
    knock: [{ clip: "crate", label: "chair", rate: IMPACT_CHAIR_RATE, mul: IMPACT_CHAIR_MUL }],
    splash: BIG_SPLASH,
    drag: drag("dragWood", DRAG_WOOD_GAIN * DRAG_CHAIR_MUL, WOOD, 0.16, { rateMul: DRAG_CHAIR_RATE_MUL })
  },
  bucket: {
    surface: "metal_big",
    knock: [{ clip: "metalBig", label: "bucket", light: { clip: "metalSmall", label: "bucketTap", below: 0.35 } }],
    splash: { clip: "splashBig", label: "splashBkt", rate: SPLASH_BUCKET_RATE, mul: SPLASH_BUCKET_GAIN_MUL },
    drag: drag("dragMetal", DRAG_METAL_GAIN, [DRAG_METAL_RATE_MIN, DRAG_METAL_RATE_MAX], 0.16, { label: "bktDrag" }),
    roll: roll("rollMetal", ROLL_METAL_GAIN, METAL, 0.16, 0.75, { label: "bktRoll" })
  },
  wrench: {
    surface: "metal_small",
    knock: [{ clip: "wrench", label: "wrench", light: { clip: "metalSmall", label: "wrenchClank", below: 0.28, onMetal: true } }],
    splash: SMALL_SPLASH,
    drag: drag("dragSmall", DRAG_SMALL_GAIN, SMALL, 0.18, { label: "wrDrag" })
  },
  tin: {
    surface: "metal_small",
    knock: [{ clip: "metalSmall", label: "tin", rate: IMPACT_TIN_RATE, mul: IMPACT_TIN_MUL }],
    splash: SMALL_SPLASH,
    drag: drag("dragSmall", DRAG_SMALL_GAIN, SMALL, 0.18),
    // The bucket's roll, small and high.
    roll: roll("rollMetal", ROLL_METAL_GAIN * ROLL_TIN_MUL, METAL, 0.16, 0.75, { rateMul: ROLL_TIN_RATE_MUL })
  },
  glass: {
    surface: "glass",
    knock: [{ clip: "glass", label: "glass" }],
    splash: BIG_SPLASH,
    drag: drag("dragSmall", DRAG_SMALL_GAIN * DRAG_GLASS_MUL, SMALL, 0.18, { label: "glassDrag" }),
    // `tinks`: a soft tink every so many radians.
    roll: roll("rollGlass", ROLL_GLASS_GAIN, [ROLL_GLASS_RATE_MIN, ROLL_GLASS_RATE_MAX], 0.25, 0.6, { label: "glassRoll", tinks: GLASS_ROLL_TICK_RAD })
  },
  // A small thump with a little wood in it.
  book: {
    surface: "soft",
    knock: [{ clip: "crate", label: "bookKnock", rate: IMPACT_BOOK_KNOCK_RATE, mul: IMPACT_BOOK_KNOCK_MUL, open: true },
      { clip: "thump", label: "book", rate: IMPACT_BOOK_RATE, mul: IMPACT_BOOK_MUL, open: true }],
    splash: SMALL_SPLASH,
    drag: drag("dragSmall", DRAG_SMALL_GAIN, SMALL, 0.18)
  },
  bedding: { surface: "bedding", splash: SMALL_SPLASH },
  // Thumps by its weight, like cloth. It creaks, too: `audio/ropeSounds.js`.
  rope: { surface: "bedding", splash: SMALL_SPLASH, rub: drag("dragFabric", DRAG_FABRIC_GAIN * ROPE_RUB.gain, ROPE_RUB.rate, 0.16) }
};
