/**
 * @module physics/liquids
 * What colours water, how high it stands and how long it falls, wherever it is: in a vessel (`physics/vessels.js`) or on the boat (`world/puddles.js`). Both have a `color` and a
 * `strength`, how much coffee or tea there is to a litre, 1 for a scoop in a full mug. Litres are the owner's to count. What comes in
 * mixes by amount, and none of it is lost. Settings: `LIQUIDS` in `config/water.js`.
 */

import { STREAM } from "../config/vessels.js";

/** So much more of a colour into what is `litres` of water: strength times litres. */
export function colour(p, litres, amount, color) {
  var had = litres * p.strength;
  if (amount <= 0 || litres <= 0) return;
  p.color = p.color.map(function (c, i) { return (c * had + color[i] * amount) / (had + amount); });
  p.strength = (had + amount) / litres;
}
/** `litres` of a liquid, { color, strength }, into the `had` litres that are there. */
export function mixInto(p, had, litres, liquid) {
  if (had + litres <= 0) return;
  p.strength *= had / (had + litres);
  colour(p, had + litres, litres * liquid.strength, liquid.color);
}
/** How little of the water is still to be seen, 0..1. */
export function depthOf(strength) { return 1 - Math.exp(-1.7 * strength); }
/** The colour `water`, [r, g, b], has with that in it; into `out`. */
export function tint(out, water, p) {
  var by = depthOf(p.strength);
  return out.setRGB(water[0] + (p.color[0] - water[0]) * by, water[1] + (p.color[1] - water[1]) * by, water[2] + (p.color[2] - water[2]) * by);
}
/** How full a vessel is, 0..1. */
export function fullness(v) { return v.litres / v.shape.litres; }
/** How much powder is still in it, in scoops, of whatever kind. */
export function scoopsIn(v) { return Object.keys(v.powder).reduce(function (all, k) { return all + v.powder[k]; }, 0); }
/** How high the water stands in it, upright. */
export function levelIn(v) { return v.shape.floor + (v.shape.full - v.shape.floor) * fullness(v); }
/** How long water takes to fall so far, s. */
export function fallTime(fall) { return (Math.sqrt(STREAM.leaves * STREAM.leaves + 2 * 9.81 * Math.max(0.01, fall)) - STREAM.leaves) / 9.81; }
