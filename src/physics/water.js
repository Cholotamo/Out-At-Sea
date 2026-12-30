/**
 * @module physics/water
 * The tap and the kettle, once per physics step. The lever turns the tap on; its stream falls into whatever stands under it
 * (`vessels.js`), and the kettle there lifts its lid (`kettleLid.js`). On the ring, over the fire, the kettle's water warms, boils,
 * steams and whistles, and off it cools. A mug standing there warms just the same. In the hand it is drawn a little to the middle of the ring.
 * Settings: `config/water.js`. Drawn by `render/water.js`, heard by `audio/continuous.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  BOIL_S,
  KETTLE,
  KETTLE_LEAST,
  LEVER,
  LID,
  LIQUIDS,
  ON_RING,
  RING_DRAW,
  RING_HIGH,
  RING_NEAR,
  STEAM_FROM,
  STEAM_S,
  TAP,
  WHISTLE_S
} from "../config/water.js";
import { RING } from "../config/stove.js";
import { VESSELS } from "../config/vessels.js";
import { physicsState } from "../state/physics.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { handPlace } from "../interaction/handPlace.js";
import { notifyLidRattle, notifyTapLever } from "../audio/index.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { drawTo, middleWith, quatOf } from "./drawing.js";
import { jointAngle } from "./jointForces.js";
import { stepKettlePour } from "./kettlePour.js";
import { stepLid } from "./kettleLid.js";
import { fullness, noteKnocks, pourInto, stepVessels } from "./vessels.js";

/** What the tap gives. */
var COLD = { heat: 0, color: LIQUIDS.water.color, strength: 0, powder: null };

function ease(now, goal, up, down) { return now + (goal - now) * (1 - Math.exp(-PHYS_DT / (goal > now ? up : down))); }
function toward(now, goal, up, down) {
  return goal > now ? Math.min(goal, now + PHYS_DT / up) : Math.max(goal, now - PHYS_DT / down);
}

function stepTap(tap) {
  var on = jointAngle(tap.lever) > LEVER.turn / 2;
  if (on !== tap.on) {
    tap.on = on;
    notifyTapLever(on, LEVER.x, LEVER.z, LEVER.y);
  }
  tap.into = null;
  if (!on) return;
  var mouth = boatLocalToWorldPoint({ x: TAP.mouth.x, y: TAP.mouth.y - 0.005, z: TAP.z });
  var to = pourInto(mouth, TAP.flow * PHYS_DT, COLD, null);
  tap.fall = to.fall;
  tap.into = to.vessel;
}

function isOnRing(v) {
  var up = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(v.prop.body));
  var foot = new THREE.Vector3().copy(v.prop.body.translation()).addScaledVector(up, -v.shape.foot);
  foot = boatWorldToLocalPoint(foot);
  return Math.hypot(foot.x - ON_RING.x, foot.z - ON_RING.z) < RING_NEAR && Math.abs(foot.y - ON_RING.y - RING.up) < RING_HIGH;
}

/** Kettle or mug on the ring: the more water, the longer. Returns how hot the fire under it is, 0 if it does nothing. */
function warm(v, glow) {
  var share = v.litres / VESSELS.kettle.litres, over = v.onRing && share > KETTLE_LEAST ? glow : 0;
  v.onFire = !!over;
  if (over) v.heat = Math.min(1, v.heat + PHYS_DT * over / (BOIL_S.dry + BOIL_S.water * share));
  return over;
}

function stepHeat(kettle, glow) {
  var over = warm(kettle, glow);
  if (fullness(kettle) <= KETTLE_LEAST) kettle.heat = 0;
  kettle.boiling = over > 0 && kettle.heat >= 1;
  var hot = Math.max(0, (kettle.heat - STEAM_FROM) / (1 - STEAM_FROM));
  kettle.steam = ease(kettle.steam, kettle.boiling ? 1 : 0.42 * hot, STEAM_S.up, STEAM_S.down);
  kettle.noise = ease(kettle.noise, kettle.boiling ? 1 : over ? 0.35 * hot : 0, 1.5, 0.6);
  // The steam must go through the spout: without its lid it cannot whistle.
  kettle.whistle = toward(kettle.whistle, kettle.boiling && kettle.steam > 0.6 && !kettle.lidOff ? 1 : 0, WHISTLE_S.up, WHISTLE_S.down);
  if (!kettle.boiling || kettle.lidOff) return;
  kettle.rattleIn -= PHYS_DT;
  if (kettle.rattleIn > 0) return;
  kettle.rattleIn = LID.gap[0] + (LID.gap[1] - LID.gap[0]) * Math.random();
  var at = boatWorldToLocalPoint(kettle.prop.body.translation());
  notifyLidRattle(at.x, at.z, at.y);
}

/** Over the ring, the hand's own pull is moved part of the way to the middle of it, never up or down. */
function drawToRing(prop, hold, share) {
  var want = boatWorldToLocalPoint(middleWith(handPlace(hold), prop, hold)), D = RING_DRAW;
  var high = want.y - KETTLE.h / 2 - ON_RING.y;
  if (high > D.above || high < -D.above) return;
  var t = Math.max(0, Math.min(1, (Math.hypot(want.x - ON_RING.x, want.z - ON_RING.z) - D.full) / (D.gone - D.full)));
  drawTo(prop, physicsState.boatBody, hold, boatLocalToWorldPoint({ x: ON_RING.x, y: want.y, z: ON_RING.z }), share * D.share * (1 - t * t * (3 - 2 * t)));
}

/** Once per substep, after the hands' forces and before the step. */
export function stepWater() {
  var tap = worldState.tap, kettle = worldState.kettle, prop = kettle.prop, hold = holdForProp(prop);
  var up = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(prop.body));
  var toMug = stepKettlePour();
  if (hold) drawToRing(prop, hold, 1 - toMug);
  stepTap(tap);
  kettle.lid = ease(kettle.lid, tap.into === kettle ? 1 : 0, LID.s, LID.s);
  noteKnocks();
  stepLid(kettle, hold, up);
  stepVessels();
  worldState.vessels.forEach(function (v) {
    if (!v.shape.foot) return;
    v.onRing = isOnRing(v);
    if (runtimeState.started && v !== kettle) warm(v, worldState.stove.glow);
  });
  if (runtimeState.started) stepHeat(kettle, worldState.stove.glow);
}
