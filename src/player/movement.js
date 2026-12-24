/**
 * @module player/movement
 * Substepped player movement, bulwark clamping, circle-vs-box wall sliding,
 * weight-tiered prop blocking with heavy slow-cargo yielding, knockback decay,
 * carried-item walk speed scaling, deck/companionway/cabin standing level, and head bob.
 */

import { BOB_DIP, BOB_GAIT, BOB_HZ, BOB_RISE, BOAT_SCALE, EYE, RADIUS, WALK } from "../config/boat.js";
import { standingLevelY } from "../config/cabin.js";
import { FIGURE_WALK_LOAD } from "../config/figure.js";
import { heldAsWhole } from "../physics/figure.js";
import { PLAYER_KNOCKBACK_DECAY, PROP_HEAVY_YIELD_MASS } from "../config/interaction.js";
import {
  FOOTING_DEADZONE_G,
  FOOTING_DRIFT_GAIN,
  FOOTING_DRIFT_MAX,
  PLAYER_WEIGHT_KG,
  WALK_LATERAL_SLIP,
  WALK_SLOPE_GAIN,
  WALK_SLOPE_MAX
} from "../config/sea.js";
import { runtimeState } from "../state/runtime.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { boatState } from "../state/boat.js";
import { deckHalfWidthWorld } from "../world/hull.js";
import { holdForProp, holdList } from "../interaction/handHelpers.js";
import { boatWorldToLocalDir } from "../physics/boatPhysics.js";
import { doorSegmentEnds, playerPropContact, propPushTier, propPushWeight } from "../physics/bodyPush.js";
import { keyAxis } from "../input/keyboard.js";
import { syncCameraAndShadow } from "./silhouette.js";

export function clampToBulwarks() {
  // Stay inside the hull outline at this point along
  // the boat, so the deck edge slides you along instead
  // of letting you step into the water.
  var bulwarkMargin = 0.175 * BOAT_SCALE + RADIUS;
  player.z = Math.max(-6.15 * BOAT_SCALE,
    Math.min(6.45 * BOAT_SCALE, player.z));
  var limX = Math.max(0.2,
    deckHalfWidthWorld(player.z) - bulwarkMargin);
  player.x = Math.max(-limX, Math.min(limX, player.x));
}
export function resolvePlayerCollision(stepX, stepZ, allowSlowYield) {
  stepX = stepX || 0;
  stepZ = stepZ || 0;
  var prevX = player.x - stepX;
  var prevZ = player.z - stepZ;
  // Two passes: resolving one blocker (or the bulwark
  // clamp) can nudge the circle into another where
  // they meet; the second pass settles it, ending on
  // the AABBs so the footprint clearance always holds.
  for (var pass = 0; pass < 2; pass++) {
    clampToBulwarks();
    // Swinging segment blockers (the cabin door): the
    // player circle is kept a radius clear of the slab's
    // hinge-to-free-edge segment wherever it currently
    // stands, so a shut door keeps you out, an open one
    // lets you step through, and a door swinging into
    // you shoves you aside instead of clipping through.
    // The soft body push turns the contact into torque;
    // this only keeps the bodies from interpenetrating.
    worldState.constrainedInteractables.forEach(function (item) {
      if (!item.playerBlocker) return;
      var seg = doorSegmentEnds(item);
      var abx = seg.bx - seg.ax, abz = seg.bz - seg.az;
      var len2 = abx * abx + abz * abz || 1;
      var u = Math.max(0, Math.min(1,
        ((player.x - seg.ax) * abx +
         (player.z - seg.az) * abz) / len2));
      var cx = seg.ax + abx * u, cz = seg.az + abz * u;
      var dx = player.x - cx, dz = player.z - cz;
      var minDist = RADIUS + item.playerBlocker.radius;
      var d2 = dx * dx + dz * dz;
      if (d2 >= minDist * minDist) return;
      if (d2 > 1e-12) {
        var d = Math.sqrt(d2), push = (minDist - d) / d;
        player.x += dx * push;
        player.z += dz * push;
      } else {
        // Centre exactly on the slab: leave by its normal.
        var nl = Math.sqrt(len2);
        player.x += (-abz / nl) * minDist;
        player.z += (abx / nl) * minDist;
      }
    });
    // Free props (weight-tiered):
    // - "tiny": walked right over (subtle boot scoot in applyPropBodyPush).
    // - "light" / "heavy" (< PROP_HEAVY_YIELD_MASS): only cancel the player's
    //   own inward walking step, so an incoming rolling/sliding prop cannot
    //   push a standing player backward.
    // - Very heavy cargo (>= PROP_HEAVY_YIELD_MASS): also yields a standing
    //   player by mass ratio so heavy cargo does not clip through.
    // Held and release-grace props are exempt. Runs before static AABBs so
    // the boat always has the final word in a crush.
    worldState.props.forEach(function (prop) {
      if (!prop.body || prop.releaseGrace ||
          prop.pocketedSide || heldAsWhole(prop) ||
          propPushTier(prop) === "tiny") return;
      var contact = playerPropContact(prop, player.x, player.z);
      if (!contact || contact.dist >= RADIUS) return;
      var pen = RADIUS - contact.dist;
      var prevContact = playerPropContact(prop, prevX, prevZ);
      var prevDist = prevContact ? prevContact.dist : RADIUS;
      var inward = Math.max(0, Math.min(RADIUS, prevDist) - contact.dist);
      var push = Math.min(pen, inward);
      if (pass === 0 && allowSlowYield) {
        var weight = propPushWeight(prop);
        if (weight >= PROP_HEAVY_YIELD_MASS) {
          var prePen = Math.max(0, pen - push);
          if (prePen > 0) {
            push += prePen * (weight / (weight + PLAYER_WEIGHT_KG));
          }
        }
      }
      if (push > 1e-6) {
        player.x += contact.nx * push;
        player.z += contact.nz * push;
      }
    });
    for (var i = 0; i < worldState.colliders.length; i++) {
      var c = worldState.colliders[i];
      var closestX = Math.max(c.minX, Math.min(c.maxX, player.x));
      var closestZ = Math.max(c.minZ, Math.min(c.maxZ, player.z));
      var dx = player.x - closestX, dz = player.z - closestZ;
      var d2 = dx * dx + dz * dz;
      if (d2 >= RADIUS * RADIUS) continue;
      if (d2 > 1e-12) {
        var d = Math.sqrt(d2), push = (RADIUS - d) / d;
        player.x += dx * push;
        player.z += dz * push;
      } else {
        // Centre inside the box (unreachable by walking
        // now, but never leave it there): leave by the
        // nearest face, a full radius clear of it.
        var left = player.x - c.minX, right = c.maxX - player.x;
        var fore = player.z - c.minZ, aft = c.maxZ - player.z;
        var m = Math.min(left, right, fore, aft);
        if (m === left) player.x = c.minX - RADIUS;
        else if (m === right) player.x = c.maxX + RADIUS;
        else if (m === fore) player.z = c.minZ - RADIUS;
        else player.z = c.maxZ + RADIUS;
      }
    }
  }
}
export function movePlayerBy(dx, dz) {
  var steps = Math.max(1,
    Math.ceil(Math.hypot(dx, dz) / 0.025));
  var sx = dx / steps, sz = dz / steps;
  for (var i = 0; i < steps; i++) {
    player.x += sx;
    player.z += sz;
    resolvePlayerCollision(sx, sz, i === 0);
  }
}

// Held mass slows the walk (slice 3 mass coupling): the
// bucket barely registers, the crate in both hands
// is a real load (counted per hand, so slower than
// the old one-hand carry), a grabbed door or hatch
// loads you not at all — you are pulling it, not
// carrying it. With two items the loads sum.
// Restores the instant a hold ends, by release,
// throw or grip-break alike, because it reads straight
// from the current holds.
export function heldWalkFactor() {
  // Loads sum over both hands: bucket + wrench slows
  // you more than either alone; a grabbed door or
  // hatch in either hand still loads you not at all.
  var total = 0;
  holdList().forEach(function (hold) {
    if (hold.prop.kind !== "free") return;
    // The figure slows you by how hard you are pulling, not by what you hold.
    if (hold.prop.figure) { total += FIGURE_WALK_LOAD * hold.pull; return; }
    var load = (hold.prop.tuning &&
      hold.prop.tuning.walkLoad) || 0;
    total += hold.prop.mass * load;
  });
  // Pocketed weight still slows you a touch, at
  // the same load as carrying it in the hand.
  [-1, 1].forEach(function (side) {
    var prop = handState.pockets[side];
    if (!prop) return;
    var load = (prop.tuning && prop.tuning.walkLoad) || 0;
    total += prop.mass * load;
  });
  return 1 / (1 + total);
}
export function updatePlayer(dt) {
  var ka = keyAxis();
  var ix = ka.x + inputState.joyVec.x;
  var iz = ka.z + inputState.joyVec.z;
  var mag = Math.min(1, Math.hypot(ix, iz));
  var speed = WALK * mag * heldWalkFactor();

  var localYaw = player.yaw - boatState.yaw;
  var sin = Math.sin(localYaw), cos = Math.cos(localYaw);
  // forward = (-sin, -cos), right = (cos, -sin) in boat-local XZ
  var tx = 0, tz = 0;
  var gSlope = 0, gx = 0, gz = 0;
  if (!boatState.seaCalm) {
    var gLocal = boatWorldToLocalDir({ x: 0, y: -9.81, z: 0 });
    gx = gLocal.x;
    gz = gLocal.z;
    gSlope = Math.hypot(gx, gz);
  }
  player.walking = mag > 0.001;
  if (player.walking) {
    var inputLen = Math.hypot(ix, iz);
    var nx = ix / inputLen, nz = iz / inputLen;
    var baseDirX = cos * nx - sin * nz;
    var baseDirZ = -sin * nx - cos * nz;
    if (!boatState.seaCalm && gSlope > 1e-4) {
      var downDot = (baseDirX * gx + baseDirZ * gz) / 9.81;
      var slopeBias = Math.max(-WALK_SLOPE_MAX,
        Math.min(WALK_SLOPE_MAX, downDot * WALK_SLOPE_GAIN));
      var slopeMul = 1 + slopeBias;
      tx = baseDirX * speed * slopeMul + gx * WALK_LATERAL_SLIP;
      tz = baseDirZ * speed * slopeMul + gz * WALK_LATERAL_SLIP;
    } else {
      tx = baseDirX * speed;
      tz = baseDirZ * speed;
    }
  } else if (!boatState.seaCalm && gSlope > FOOTING_DEADZONE_G) {
    var driftSpeed = Math.min(FOOTING_DRIFT_MAX,
      (gSlope - FOOTING_DEADZONE_G) * FOOTING_DRIFT_GAIN);
    tx = (gx / gSlope) * driftSpeed;
    tz = (gz / gSlope) * driftSpeed;
  }
  // Smooth acceleration / deceleration
  var k = 1 - Math.exp(-11 * dt);
  player.vx += (tx - player.vx) * k;
  player.vz += (tz - player.vz) * k;
  if (Math.abs(player.vx) < 0.001) player.vx = 0;
  if (Math.abs(player.vz) < 0.001) player.vz = 0;

  var startX = player.x, startZ = player.z;
  movePlayerBy((player.vx + player.knockVx) * dt, (player.vz + player.knockVz) * dt);
  var kDecay = Math.exp(-PLAYER_KNOCKBACK_DECAY * dt);
  player.knockVx *= kDecay;
  player.knockVz *= kDecay;
  if (Math.hypot(player.knockVx, player.knockVz) < 0.005) {
    player.knockVx = 0;
    player.knockVz = 0;
  }

  // Stride phase from ground actually covered, post-collision: blocked by a
  // bulwark or cabin, the feet stop too. Footstep sounds follow it as well,
  // so it advances even when reduced motion hides the bob.
  var travelled = Math.hypot(player.x - startX, player.z - startZ);
  player.bobPhase += (travelled / BOB_GAIT) * Math.PI * 2;

  if (runtimeState.reducedMotion) {
    player.bobAmp = 0;
    player.bobY = 0;
  } else {
    var actualSpeed = dt > 0 ? travelled / dt : 0;
    // Amplitude follows real speed; it eases in as you set off
    // and settles back to centre when you stop, never snapping.
    var targetAmp = actualSpeed < 0.04 ? 0
      : Math.min(1, actualSpeed / (WALK * 0.9));
    var ampRate = targetAmp > player.bobAmp ? 7 : 4.2;
    player.bobAmp += (targetAmp - player.bobAmp) * (1 - Math.exp(-ampRate * dt));
    if (targetAmp === 0 && player.bobAmp < 0.002) player.bobAmp = 0;
    // Sample-and-hold the offset at BOB_HZ for the steppy,
    // low-update-rate feel; look and translation are untouched.
    player.bobTimer += dt;
    if (player.bobTimer >= 1 / BOB_HZ) {
      player.bobTimer %= 1 / BOB_HZ;
      var amp = player.bobAmp;
      // Two dips per gait cycle, sharpened so the eye drops
      // into each footfall instead of gliding through it.
      var dip = Math.pow(0.5 + 0.5 * Math.cos(player.bobPhase * 2), 1.3);
      player.bobY = (BOB_RISE - (BOB_RISE + BOB_DIP) * dip) * amp;
    }
  }

  player.feetY = standingLevelY(player.x, player.z);
  syncCameraAndShadow();
}

