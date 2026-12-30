/**
 * @module audio/splashes
 * Water that slaps about in the bucket, water that lands where it is spilled, and a scoop of powder landing. The water's follow the water itself (`slosh`, `fell`
 * of a vessel, `physics/vessels.js`): a slap each time it swings from one side to the other hard enough, louder the harder and
 * the fuller; a splash as what was spilled comes down, and again while more follows, louder, lower and longer
 * the more it is. The steady running of a
 * spill is a voice of `continuous.js`. Settings: `SLOSH`, `SPILL_SPLASH` in `config/audio.js`.
 */

import { SLOSH, SPILL_SPLASH } from "../config/audio.js";
import { fullness } from "../physics/vessels.js";
import { worldState } from "../state/world.js";
import { fallTime } from "../world/puddles.js";
import { notifyPowder, notifySlosh, notifySpillSplash } from "./impacts.js";

function slosh(v, dt) {
  var s = v.slosh, am = v.prop.audioMotion;
  s.quiet = Math.max(0, s.quiet - dt);
  var swung = s.swung;
  s.swung = 0;
  if (swung < SLOSH.least || s.quiet > 0 || !am) return;
  var full = fullness(v), hard = Math.min(1, (swung - SLOSH.least) / (SLOSH.most - SLOSH.least));
  if (notifySlosh(hard, SLOSH.rate[0] + (SLOSH.rate[1] - SLOSH.rate[0]) * full, SLOSH.share + (1 - SLOSH.share) * Math.sqrt(full),
    am.localX, am.localZ, am.localY)) s.quiet = SLOSH.gapS;
}

function splash(v, dt) {
  var S = SPILL_SPLASH;
  // Nothing on its way down: the next to fall takes its time.
  if (!v.fell) { v.splashIn = Math.max(0, v.splashIn - dt); return; }
  if (!v.falling) { v.falling = true; v.splashIn = Math.max(v.splashIn, fallTime(v.fellBy)); }
  v.splashIn -= dt;
  if (v.splashIn > 0) return;
  var litres = v.fell;
  v.fell = 0;
  v.falling = false;
  if (litres < S.least) return;
  v.splashIn = S.gapS[0] + Math.random() * (S.gapS[1] - S.gapS[0]);
  var much = Math.min(1, Math.sqrt(litres / S.litres));
  function by(range) { return range[0] + (range[1] - range[0]) * much; }
  notifySpillSplash(much, { rate: by(S.rate), length: by(S.length), fadeOut: S.fadeOut }, v.fellAt.x, v.fellAt.z, v.fellAt.y);
}

/** Once a scoop, as the first of it lands; the same clips for a dry mug, a wet one, and beside it. */
function powder(tin, dt) {
  if (tin.falling > tin.heard) tin.landsIn = fallTime(tin.fall);
  tin.heard = tin.falling;
  if (tin.landsIn == null) return;
  tin.landsIn -= dt;
  if (tin.landsIn > 0) return;
  tin.landsIn = null;
  notifyPowder(tin.fellAt.x, tin.fellAt.z, tin.fellAt.y);
}

export function updateSplashes(dt) {
  worldState.tins.forEach(function (tin) { powder(tin, dt); });
  worldState.vessels.forEach(function (v) {
    if (v.shape.sloshes) slosh(v, dt);
    splash(v, dt);
  });
}
