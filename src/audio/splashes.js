/**
 * @module audio/splashes
 * Water that slaps about in the bucket, and water that lands where it is spilled. Both follow the water itself (`slosh`, `fell`
 * of a vessel, `physics/vessels.js`): a slap each time it swings from one side to the other hard enough, louder the harder and
 * the fuller; a splash as what was spilled comes down, and again while more follows, by how much it is. The steady running of a
 * spill is a voice of `continuous.js`. Settings: `SLOSH`, `SPILL_SPLASH` in `config/audio.js`.
 */

import { SLOSH, SPILL_SPLASH } from "../config/audio.js";
import { fullness } from "../physics/vessels.js";
import { worldState } from "../state/world.js";
import { notifySlosh, notifySpillSplash } from "./impacts.js";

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
  if (!v.falling) { v.falling = true; v.splashIn = Math.max(v.splashIn, Math.sqrt(2 * v.fellBy / 9.81)); }
  v.splashIn -= dt;
  if (v.splashIn > 0) return;
  var litres = v.fell;
  v.fell = 0;
  v.falling = false;
  if (litres < S.least) return;
  v.splashIn = S.gapS[0] + Math.random() * (S.gapS[1] - S.gapS[0]);
  notifySpillSplash(Math.min(1, Math.sqrt(litres / S.litres)), litres > S.big, v.fellAt.x, v.fellAt.z, v.fellAt.y);
}

export function updateSplashes(dt) {
  worldState.vessels.forEach(function (v) {
    if (v.shape.sloshes) slosh(v, dt);
    splash(v, dt);
  });
}
