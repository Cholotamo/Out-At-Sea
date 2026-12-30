/**
 * @module audio/splashes
 * Water that slaps about in the bucket, water that lands where it is spilled, and a scoop of powder landing: told by the water and the tins
 * (`swung`, `spilled`, `scoop` of `state/events.js`), kept here until it is time to be heard. A slap each time it swings from one side to the
 * other hard enough, louder the harder and the fuller; a splash as what was spilled comes down, and again while more follows, louder, lower
 * and longer the more it is. The steady running of a spill is a voice of `continuous.js`. Settings: `SLOSH`, `SPILL_SPLASH` in `config/audio.js`.
 */

import { fallTime, fullness } from "../physics/liquids.js";
import { SLOSH, SPILL_SPLASH } from "../config/audio.js";
import { listen } from "../state/events.js";
import { worldState } from "../state/world.js";
import { playSound } from "./impacts.js";

/** What was told and not yet heard. Of a vessel: { swung (how hard), quiet (s until the next slap may be heard) }; what fell out of one: { litres, fall (m), at, falling,
    wait (s until it is heard) }; of a tin: { begun, wait (s, null when nothing falls) }. */
var swings = new Map(), spills = new Map(), scoops = new Map();
function of(all, key, fresh) {
  if (!all.has(key)) all.set(key, fresh);
  return all.get(key);
}
listen("swung", function (e) {
  if (!e.vessel.shape.sloshes) return;
  var s = of(swings, e.vessel, { swung: 0, quiet: 0 });
  s.swung = Math.max(s.swung, e.hard);
});
listen("spilled", function (e) {
  var s = of(spills, e.vessel, { litres: 0, fall: 0, at: null, falling: false, wait: 0 });
  s.litres += e.litres;
  s.fall = e.fall;
  s.at = e.at;
});
listen("scoop", function (e) { of(scoops, e.tin, { begun: false, wait: null }).begun = true; });

function slosh(s, v, dt) {
  var am = v.prop.audioMotion, swung = s.swung;
  s.quiet = Math.max(0, s.quiet - dt);
  s.swung = 0;
  if (swung < SLOSH.least || s.quiet > 0 || !am) return;
  var full = fullness(v), hard = Math.min(1, (swung - SLOSH.least) / (SLOSH.most - SLOSH.least));
  if (playSound("slosh", { strength: hard, rate: SLOSH.rate[0] + (SLOSH.rate[1] - SLOSH.rate[0]) * full, mul: SLOSH.share + (1 - SLOSH.share) * Math.sqrt(full),
    at: { x: am.localX, y: am.localY, z: am.localZ } })) s.quiet = SLOSH.gapS;
}

function splash(s, dt) {
  var S = SPILL_SPLASH;
  // Nothing on its way down: the next to fall takes its time.
  if (!s.litres) { s.wait = Math.max(0, s.wait - dt); return; }
  if (!s.falling) { s.falling = true; s.wait = Math.max(s.wait, fallTime(s.fall)); }
  s.wait -= dt;
  if (s.wait > 0) return;
  var litres = s.litres;
  s.litres = 0;
  s.falling = false;
  if (litres < S.least) return;
  s.wait = S.gapS[0] + Math.random() * (S.gapS[1] - S.gapS[0]);
  var much = Math.min(1, Math.sqrt(litres / S.litres));
  function by(range) { return range[0] + (range[1] - range[0]) * much; }
  playSound("spill", { strength: much, rate: by(S.rate), length: by(S.length), fadeOut: S.fadeOut, at: s.at });
}

/** Once a scoop, as the first of it lands; the same clips for a dry mug, a wet one, and beside it. */
function powder(s, tin, dt) {
  if (s.begun) s.wait = fallTime(tin.fall);
  s.begun = false;
  if (s.wait == null) return;
  s.wait -= dt;
  if (s.wait > 0) return;
  s.wait = null;
  playSound("powder", { at: tin.fellAt });
}

export function updateSplashes(dt) {
  worldState.tins.forEach(function (tin) { if (scoops.has(tin)) powder(scoops.get(tin), tin, dt); });
  worldState.vessels.forEach(function (v) {
    if (swings.has(v)) slosh(swings.get(v), v, dt);
    if (spills.has(v)) splash(spills.get(v), dt);
  });
}
