/**
 * @module physics/water
 * The tap and the kettle, once per physics step. The lever turns the tap on; the stream falls on whatever is under it, and a
 * kettle standing upright there lifts its lid and fills, and grows heavier. With its lid off (`kettleLid.js`) it spills over its rim
 * when tilted or knocked, into puddles (`world/puddles.js`); its spout pours nothing. On the ring, over the
 * fire, its water warms, boils, steams and whistles, and off it cools. In the hand it is drawn a little to the middle of the ring.
 * Settings: `config/water.js`. Drawn by `render/water.js`, heard by `audio/continuous.js`.
 */

import { THREE } from "../lib/three.js";
import { PHYS_DT } from "../config/interaction.js";
import {
  BOIL_S,
  COOL_S,
  KETTLE,
  KETTLE_EMPTY_S,
  KETTLE_FILL_S,
  KETTLE_LEAST,
  LEVER,
  LID,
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
import { physicsState } from "../state/physics.js";
import { runtimeState } from "../state/runtime.js";
import { worldState } from "../state/world.js";
import { holdForProp } from "../interaction/handHelpers.js";
import { handPlace } from "../interaction/handPlace.js";
import { notifyLidRattle, notifyTapLever } from "../audio/index.js";
import { spillOnto } from "../world/puddles.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "./boatPhysics.js";
import { drawTo, middleWith, quatOf } from "./drawing.js";
import { jointAngle } from "./jointForces.js";
import { stepLid } from "./kettleLid.js";

var ray = null;
/** How far straight down from a point the first solid thing is, but for `not`, up to `reach`; and which loose thing, if one. */
function below(from, reach, not) {
  ray = ray || new globalThis.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  ray.origin = { x: from.x, y: from.y, z: from.z };
  var hit = physicsState.world.castRay(ray, reach, true, undefined, undefined, undefined, not);
  var meta = hit && physicsState.colliderMeta.get(hit.collider.handle);
  return { fall: hit ? hit.timeOfImpact : reach, prop: meta && meta.kind === "prop" ? meta.prop : null };
}
function ease(now, goal, up, down) { return now + (goal - now) * (1 - Math.exp(-PHYS_DT / (goal > now ? up : down))); }
function toward(now, goal, up, down) {
  return goal > now ? Math.min(goal, now + PHYS_DT / up) : Math.max(goal, now - PHYS_DT / down);
}

function stepTap(tap, kettle, stands) {
  var on = jointAngle(tap.lever) > LEVER.turn / 2;
  if (on !== tap.on) {
    tap.on = on;
    tap.runFor = 0;
    notifyTapLever(on, LEVER.x, LEVER.z, LEVER.y);
  }
  tap.into = false;
  if (!on) return;
  tap.runFor += PHYS_DT;
  var mouth = boatLocalToWorldPoint({ x: TAP.mouth.x, y: TAP.mouth.y - 0.005, z: TAP.z }), hit = below(mouth, TAP.reach);
  tap.fall = hit.fall;
  if (hit.prop !== kettle.prop || !stands) return;
  // Its handle may be in the way; the hole under the lid is what counts.
  var hole = new THREE.Vector3(0, KETTLE.h / 2, 0).applyQuaternion(quatOf(kettle.prop.body)).add(kettle.prop.body.translation());
  if (Math.hypot(mouth.x - hole.x, mouth.z - hole.z) > KETTLE.neck || hole.y > mouth.y) return;
  tap.into = true;
  tap.fall = mouth.y - hole.y + KETTLE.h * (0.8 - 0.7 * kettle.water);
}

function setWater(kettle, water) {
  if (water === kettle.water) return;
  kettle.water = water;
  var prop = kettle.prop, spec = prop.colliderSpecs[0];
  prop.colliders[0].setMass(KETTLE.mass * spec.massFrac + KETTLE.water * water);
  // The hand pulls by this: the rest of the weight hangs on it, and is felt.
  prop.mass = KETTLE.mass + KETTLE.water * KETTLE.shown * water;
}

/** Over the lowest part of its open rim: what it is too tilted to keep, and what a knock threw up. */
function spill(kettle, up) {
  var slant = Math.sqrt(Math.max(0, 1 - up.y * up.y));
  var keeps = up.y <= 0.01 ? 0 : Math.max(0, 1 - KETTLE.neck * slant / up.y / KETTLE.h);
  kettle.slop = kettle.lidOff ? Math.min(kettle.slop, kettle.water) : 0;
  var spilling = kettle.lidOff && kettle.water > 0 && (kettle.water > keeps || kettle.slop > 0);
  kettle.spillFor = spilling ? kettle.spillFor + PHYS_DT : 0;
  kettle.spilling = spilling;
  if (!spilling) return;
  var least = Math.max(0, Math.min(keeps, kettle.water - kettle.slop)), was = kettle.water;
  setWater(kettle, Math.max(least, was - PHYS_DT / KETTLE_EMPTY_S));
  if (kettle.water < 0.004) setWater(kettle, 0);
  var gone = was - kettle.water;
  kettle.slop = Math.max(0, kettle.slop - gone);
  // Down the slope; standing straight, where the lid went.
  var out = new THREE.Vector3(0, -1, 0).addScaledVector(up, up.y);
  if (slant < 0.05) out.copy(kettle.lidProp.body.translation()).sub(kettle.prop.body.translation()).projectOnPlane(up);
  if (out.lengthSq() < 1e-6) out.set(1, 0, 0).projectOnPlane(up);
  out.setLength(slant < 0.6 ? KETTLE.r + 0.01 : KETTLE.neck).addScaledVector(up, KETTLE.h / 2);
  kettle.rim.copy(out);
  kettle.spillFall = below(out.add(kettle.prop.body.translation()), 3, kettle.prop.body).fall;
  spillOnto(out, gone);
}

function isOnRing(at, up) {
  var foot = new THREE.Vector3().copy(at).addScaledVector(up, -KETTLE.h / 2);
  foot = boatWorldToLocalPoint(foot);
  return Math.hypot(foot.x - ON_RING.x, foot.z - ON_RING.z) < RING_NEAR && Math.abs(foot.y - ON_RING.y - RING.up) < RING_HIGH;
}

function stepHeat(kettle, glow) {
  var wet = kettle.water > KETTLE_LEAST, over = kettle.onRing && wet ? glow : 0;
  if (!wet) kettle.heat = 0;
  else if (over) kettle.heat = Math.min(1, kettle.heat + PHYS_DT * over / (BOIL_S.dry + BOIL_S.water * kettle.water));
  else kettle.heat *= Math.exp(-PHYS_DT / COOL_S);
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
function drawToRing(prop, hold) {
  var want = boatWorldToLocalPoint(middleWith(handPlace(hold), prop, hold)), D = RING_DRAW;
  var high = want.y - KETTLE.h / 2 - ON_RING.y;
  if (high > D.above || high < -D.above) return;
  var t = Math.max(0, Math.min(1, (Math.hypot(want.x - ON_RING.x, want.z - ON_RING.z) - D.full) / (D.gone - D.full)));
  drawTo(prop, physicsState.boatBody, hold, boatLocalToWorldPoint({ x: ON_RING.x, y: want.y, z: ON_RING.z }), D.share * (1 - t * t * (3 - 2 * t)));
}

/** Once per substep, after the hands' forces and before the step. */
export function stepWater() {
  var tap = worldState.tap, kettle = worldState.kettle, prop = kettle.prop, hold = holdForProp(prop);
  var at = prop.body.translation(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(quatOf(prop.body));
  if (hold) drawToRing(prop, hold);
  if (prop.inWater) { setWater(kettle, 0); kettle.heat = 0; }
  stepTap(tap, kettle, up.y > 0.8);
  kettle.lid = ease(kettle.lid, tap.into ? 1 : 0, LID.s, LID.s);
  if (tap.into && (kettle.lidOff || kettle.lid > 0.5) && kettle.water < 1) {
    var more = Math.min(1, kettle.water + PHYS_DT / KETTLE_FILL_S);
    kettle.heat *= kettle.water / more;   // cold water in it
    setWater(kettle, more);
  }
  stepLid(kettle, hold, up);
  spill(kettle, up);
  kettle.onRing = isOnRing(at, up);
  if (runtimeState.started) stepHeat(kettle, worldState.stove.glow);
}
