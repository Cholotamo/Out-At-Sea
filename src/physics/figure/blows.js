/**
 * @module physics/figure/blows
 * A blow on the figure: how hard it pushes, how much it hurts, and what comes of the two
 * together: shrugged off, felt, knocked over or out cold.
 */

import { FIGURE_BRACE, FIGURE_PAIN, FIGURE_RISE } from "../../config/figure.js";
import { goLimp } from "./state.js";
import { startFall } from "./fall.js";
import { feelHit, struck } from "./hits.js";
import { hurt, landed, numb } from "./pain.js";

var BOUNCE = 1.5;   // stopping it dead is 1, throwing it straight back 2

/**
 * A blow on one of its limbs, in N·s. One hit lands over several steps and limbs,
 * so they add up and fade. Its feet are meant to be hit by the floor. `by` is the
 * loose object that hit it, if one did: contact forces overshoot when thin walls
 * dig in, so it counts for no more than its own weight and speed can deliver.
 */
export function takeBlow(prop, blow, by, part) {
  var figure = prop.figure, B = FIGURE_BRACE, up = figure.braced || figure.rise;
  if (!by) landed(figure, prop);
  if (!by && (!figure.braced || prop.limb.kind === "foot")) return;   // lying on the deck is no blow
  var vx = by ? part.preRelVx - prop.preRelVx : 0, vy = by ? part.preRelVy - prop.preRelVy : 0, vz = by ? part.preRelVz - prop.preRelVz : 0;
  var brings = by ? by.mass * Math.hypot(vx, vy, vz) : Infinity;
  var foot = prop.limb.kind === "foot";   // it kicks things all the time: that may hurt, but never knocks it over
  if (up && !foot) figure.blow = Math.min(figure.blow + blow, Math.max(figure.blow, brings * BOUNCE));
  var much = 0, at = by && part.body.translation(), spot = by && struck(figure, prop, at);
  // What it bumps into itself does not hurt.
  if (by && Math.hypot(part.preRelVx, part.preRelVy, part.preRelVz) > FIGURE_PAIN.moving) {
    much = hurt(figure, prop, by, at, spot[0], spot[1], Math.min(brings, 2 * (up && !foot ? figure.blow : blow)), flat(vx, vz));
  }
  if (!up) { if (figure.wriggle && much) goLimp(figure); return; }
  if (figure.blow > (figure.rise ? FIGURE_RISE.knock : B.floor) || much > FIGURE_PAIN.outcold) {
    if (figure.braced) numb(figure);   // out cold
    goLimp(figure, B.daze);
  } else if (figure.rise) { if (much > FIGURE_PAIN.recoils) goLimp(figure); } else if (figure.blow > B.knock || much > FIGURE_PAIN.fells ||
    spot && spot[0] === "leg" && much > FIGURE_PAIN.fellsLeg) startFall(figure, vx, vz);
  else if (by && !foot) feelHit(figure, spot, Math.max(figure.blow, much), vx, vz, at);
}

export function flat(x, z) {
  var far = Math.hypot(x, z);
  return far < 0.5 ? { x: 0, z: 0 } : { x: x / far, z: z / far };
}
