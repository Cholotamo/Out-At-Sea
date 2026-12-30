/**
 * @module physics/heat
 * On the stove's ring, over the fire: every vessel with a `foot` warms there, the more water the longer. One that `boils` also hisses,
 * steams and, if it `whistles`, rattles its lid and whistles; in the hand it is drawn a little to the middle of the ring. Off the fire all cool
 * (`stepVessels()`). Settings: `config/water.js`, and what a vessel does by its shape in `config/vessels.js`. The fire: `physics/fire.js`.
 */

import { THREE } from "../lib/three.js";
import { easeTo } from "../lib/maths.js";
import { PHYS_DT } from "../config/interaction.js";
import { RING } from "../config/stove.js";
import { BOIL, LID, ON_RING, RING_DRAW, RING_HIGH, RING_NEAR, STEAM_FROM, STEAM_S, WHISTLE_S } from "../config/water.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { handPlace } from "../interaction/handPlace.js";
import { tell } from "../state/events.js";
import { physicsState } from "../state/physics.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { drawAt, drawTo, middleWith } from "./drawing.js";
import { upOf } from "./hollow.js";

function toward(now, goal, up, down) {
  return goal > now ? Math.min(goal, now + PHYS_DT / up) : Math.max(goal, now - PHYS_DT / down);
}

function isOnRing(v) {
  var foot = new THREE.Vector3().copy(v.prop.body.translation()).addScaledVector(upOf(v), -v.shape.foot);
  foot = boatWorldToLocalPoint(foot);
  return Math.hypot(foot.x - ON_RING.x, foot.z - ON_RING.z) < RING_NEAR && Math.abs(foot.y - ON_RING.y - RING.up) < RING_HIGH;
}

/** How much of what boils in the time of `BOIL` is in it. */
function share(v) { return v.litres / BOIL.litres; }
/** Returns how hot the fire under it is, 0 if it does nothing. */
function warm(v, glow) {
  var over = v.onRing && share(v) > BOIL.least ? glow : 0;
  v.onFire = !!over;
  if (over) v.heat = Math.min(1, v.heat + PHYS_DT * over / (BOIL.dry + BOIL.water * share(v)));
  return over;
}

function boil(v, over) {
  if (share(v) <= BOIL.least) v.heat = 0;
  v.boiling = over > 0 && v.heat >= 1;
  var hot = Math.max(0, (v.heat - STEAM_FROM) / (1 - STEAM_FROM)), steam = v.boiling ? 1 : 0.42 * hot, noise = v.boiling ? 1 : over ? 0.35 * hot : 0;
  v.steam = easeTo(v.steam, steam, steam > v.steam ? STEAM_S.up : STEAM_S.down, PHYS_DT);
  v.noise = easeTo(v.noise, noise, noise > v.noise ? 1.5 : 0.6, PHYS_DT);
  // The steam must go through the spout: without its lid it cannot whistle.
  var shut = v.shape.whistles && !v.lidOff;
  v.whistle = toward(v.whistle, v.boiling && v.steam > 0.6 && shut ? 1 : 0, WHISTLE_S.up, WHISTLE_S.down);
  if (!v.boiling || !shut) return;
  v.rattleIn -= PHYS_DT;
  if (v.rattleIn > 0) return;
  v.rattleIn = LID.gap[0] + (LID.gap[1] - LID.gap[0]) * Math.random();
  tell("sound", { name: "lidRattle", at: boatWorldToLocalPoint(v.prop.body.translation()) });
}

/** Over the ring, the hand's own pull is moved part of the way to the middle of it, never up or down. What pours has it first. */
export function drawToRing(v) {
  var prop = v.prop, hold = holdForProp(prop), D = RING_DRAW;
  if (!hold || !v.shape.boils) return;
  var want = boatWorldToLocalPoint(middleWith(handPlace(hold), prop, hold)), high = want.y - v.shape.foot - ON_RING.y;
  if (high > D.above || high < -D.above) return;
  drawTo(prop, physicsState.boatBody, hold, boatLocalToWorldPoint({ x: ON_RING.x, y: want.y, z: ON_RING.z }),
    (1 - (v.pour ? v.pour.pull : 0)) * D.share * drawAt(Math.hypot(want.x - ON_RING.x, want.z - ON_RING.z), D));
}

/** Once per substep, after `stepVessels()`. */
export function stepHeat() {
  worldState.vessels.forEach(function (v) {
    if (!v.shape.foot) return;
    v.onRing = isOnRing(v);
    if (!runtimeState.started) return;
    var over = warm(v, worldState.stove.glow);
    if (v.shape.boils) boil(v, over);
  });
}
