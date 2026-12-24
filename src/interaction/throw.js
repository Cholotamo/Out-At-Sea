/**
 * @module interaction/throw
 * Pull-close / flick-push-far throw gesture detector, impulse launcher for
 * free props and hinged fixtures, and scroll/pinch depth target controller.
 */

import { THREE } from "../lib/three.js";
import { isDragged } from "../physics/dragHold.js";
import {
  DEPTH_MAX,
  DEPTH_MIN,
  POCKET_DWELL_MS,
  POCKET_GAP_MS,
  POCKET_OVERSHOOT,
  THROW_PUSH_MIN_SPEED,
  THROW_PUSH_RANGE_FRAC,
  THROW_SPEED_WINDOW_MS,
  THROW_WINDUP_MAX_GAP_MS
} from "../config/interaction.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { physicsState } from "../state/physics.js";
import { cameraTiltQuat } from "../player/silhouette.js";
import {
  boatLocalToWorldDir,
  boatLocalToWorldPoint,
  boatPointVelocityWorld
} from "../physics/boatPhysics.js";
import { computeHandTarget } from "../physics/handPhysics.js";
import {
  activeHeld,
  clampDepth,
  heldGrabWorld,
  holdList,
  holdMaxDepth,
  holdMinDepth,
  holdsForProp,
  pocketAnimatingHold,
  pocketAnimForProp,
  pocketReadyAtHip,
  syncPairFrom
} from "./handHelpers.js";
import { eyePos, lookDir, releaseGrab } from "./grab.js";
import {
  abortPocketScrubForHold,
  drivePocketScrub,
  handoffPocketInNow,
  resumePocketScrubFromAbort,
  startPocketInScrub
} from "./pocket.js";

export function evaluateThrowGesture(samples, minDepth, maxDepth) {
  if (!samples || samples.length < 3) return null;
  var minD = minDepth != null ? minDepth : DEPTH_MIN;
  var maxD = maxDepth != null ? maxDepth : DEPTH_MAX;
  var span = Math.max(0.2, maxD - minD);
  var minPushTravel = span * THROW_PUSH_RANGE_FRAC;
  var cur = samples[samples.length - 1];
  var prev = samples[samples.length - 2];
  if (cur.d <= prev.d) return null;   // only while pushing out
  // Trough: the closest point of this push, scanning back
  // until the earlier pull-in peak shows up.
  var troughD = cur.d, troughIdx = samples.length - 1;
  for (var i = samples.length - 2; i >= 0; i--) {
    if (cur.t - samples[i].t > 1800) break;
    if (samples[i].d < troughD - 0.004) {
      troughD = samples[i].d; troughIdx = i;
    } else if (samples[i].d > troughD + 0.09 && troughD < cur.d - 0.04) {
      break;
    }
  }
  if (troughIdx === samples.length - 1 || troughIdx === 0) return null;
  var pushTravel = cur.d - troughD;
  if (pushTravel < minPushTravel) return null;
  /* Windup expiry. A pause shows up as a gap between
     depth samples: fingers held still (or no scrolling)
     produce no samples, so more than
     THROW_WINDUP_MAX_GAP_MS with no sample means the
     player stopped mid-gesture. If that pause began at
     or near the close point (within 0.06m of the trough)
     the pull had effectively finished, so only what
     happens after the pause can arm a throw: the sample
     just before it anchors the depth a fresh pull starts
     from, and pull travel from before it no longer
     counts. Pull close, pause 800ms, push fast — the
     anchor sits at the trough, there is no fresh pull,
     no throw; a token extra creep inward after the
     pause does not revive it either. Push back out and
     pull in substantially again and the fresh pull
     re-arms. A pause after the trough (mid-push) kills
     this push outright. But a pause well before the
     close point — waiting before the pull starts, or
     stopping mid-pull and then completing it — does not
     expire anything: the pull still ends right before
     the push, so its full travel counts. */
  var windupAnchorIdx = -1;
  for (i = 1; i < samples.length; i++) {
    if (samples[i].t - samples[i - 1].t > THROW_WINDUP_MAX_GAP_MS) {
      windupAnchorIdx = i - 1;
    }
  }
  if (windupAnchorIdx >= troughIdx) return null;
  var peakFloorIdx = (windupAnchorIdx >= 0 &&
      samples[windupAnchorIdx].d <= troughD + 0.06)
    ? windupAnchorIdx : 0;
  // Peak: where the pull-in started, stopping at any earlier
  // cycle so a previous gesture cannot lend its windup, and
  // never reaching back past an expired windup's anchor.
  var peakD = -Infinity, peakIdx = -1;
  for (i = troughIdx - 1; i >= peakFloorIdx; i--) {
    if (peakIdx >= 0 && samples[i].d < peakD - 0.12) break;
    if (samples[i].d > peakD) { peakD = samples[i].d; peakIdx = i; }
  }
  if (peakIdx < 0) return null;
  var pullTravel = peakD - troughD;
  var minPullFull = Math.max(0.14, span * 0.30);
  var minPullClose = Math.max(0.10, span * 0.20);
  var closeBand = minD + span * 0.25;
  if (!(pullTravel >= minPullFull ||
        (pullTravel >= minPullClose && troughD <= closeBand))) return null;
  // No speed gate on the pull: winding in slowly and then
  // thrusting out is still a throw. The pull leg is travel
  // (above) plus the short gap below; the speed gate sits
  // entirely on the push, which is the deliberate part.
  // Push leg: the push must begin within
  // THROW_WINDUP_MAX_GAP_MS of reaching the close point.
  // A brief natural reversal is fine; a long aim-and-place
  // pause is not a throw. Push beginning is the first
  // sample clearly leaving the trough, so the measured
  // pause is the real one, not inflated by the time the
  // push takes to build travel. (The sample-gap expiry
  // above catches the same pause when it produces no
  // samples at all; this catches a sampled dwell just
  // above the trough.)
  var pushStartIdx = -1, pushBeginIdx = -1;
  for (i = troughIdx + 1; i < samples.length; i++) {
    if (pushBeginIdx < 0 && samples[i].d > troughD + 0.008) {
      pushBeginIdx = i;
    }
    if (samples[i].d > troughD + 0.025) { pushStartIdx = i; break; }
  }
  if (pushStartIdx < 0 || pushBeginIdx < 0) return null;
  if (samples[pushBeginIdx].t - samples[troughIdx].t >
      THROW_WINDUP_MAX_GAP_MS) return null;
  /* Sampled dwell: a pause with finger jitter still
     produces samples, so no sample gap appears. A run of
     samples spanning more than the windup gap while depth
     stays within a 0.025m band is a pause all the same —
     but only once the pull has effectively finished
     (near the trough) or the push has begun (at/after
     the trough). A stationary spell mid-pull, well short
     of the close point, expires nothing, and a fresh
     pull after a dwell moves the peak past it, so the
     scan starting at the peak never sees that dwell. A
     genuinely slow pull or push keeps leaving the band
     and is not a dwell. */
  for (i = peakIdx; i < samples.length; i++) {
    var dwellLo = samples[i].d, dwellHi = samples[i].d;
    for (var j = i + 1; j < samples.length; j++) {
      dwellLo = Math.min(dwellLo, samples[j].d);
      dwellHi = Math.max(dwellHi, samples[j].d);
      if (dwellHi - dwellLo > 0.025) break;
      if (samples[j].t - samples[i].t > THROW_WINDUP_MAX_GAP_MS &&
          (i >= troughIdx || dwellHi <= troughD + 0.06)) {
        return null;
      }
    }
  }
  /* Pinch-speed threshold. The push must be increasing
     depth at THROW_PUSH_MIN_SPEED or better across
     ~THROW_PUSH_RANGE_FRAC of the item's depth range,
     measured as the slope from an anchor sample about
     THROW_SPEED_WINDOW_MS back to now — a sustained rate
     over a short window, never one sample's jump. */
  var pushSamples = samples.length - pushStartIdx;
  if (pushSamples < (cur.src === "wheel" ? 2 : 3)) return null;
  // No single step may account for most of the push travel:
  // one glitchy jump (or one coalesced lurch) is not a
  // sustained thrust. Two wheel notches split the travel
  // evenly and pass; a lone pinch jump does not.
  var maxStep = samples[pushStartIdx].d - troughD;
  for (i = pushStartIdx + 1; i < samples.length; i++) {
    maxStep = Math.max(maxStep, samples[i].d - samples[i - 1].d);
  }
  if (maxStep > 0.62 * pushTravel) return null;
  var anchorIdx = -1, anchorErr = Infinity;
  for (i = pushStartIdx; i < samples.length - 1; i++) {
    var spanMs = cur.t - samples[i].t;
    if (spanMs < 30) continue;   // too short to read a rate from
    var err = Math.abs(spanMs - THROW_SPEED_WINDOW_MS);
    if (err < anchorErr) { anchorErr = err; anchorIdx = i; }
  }
  if (anchorIdx < 0 && cur.t - samples[pushBeginIdx].t >= 25) {
    anchorIdx = pushBeginIdx;
  }
  if (anchorIdx < 0) return null;
  var velocity = (cur.d - samples[anchorIdx].d) /
    ((cur.t - samples[anchorIdx].t) / 1000);
  if (velocity < THROW_PUSH_MIN_SPEED) return null;
  // Strength scales from the threshold: just over it is a
  // soft throw, a fast thrust is a strong one, and extra
  // push travel adds a little on top.
  var velScore = Math.max(0, Math.min(1,
    (velocity - THROW_PUSH_MIN_SPEED) / 2.0));
  var travelScore = Math.max(0, Math.min(1,
    (pushTravel - minPushTravel) / Math.max(0.05, span - minPushTravel)));
  return {
    strength: Math.min(1, 0.06 + 0.94 * (0.72 * velScore + 0.28 * travelScore)),
    pushVelocity: velocity,
    pushTravel: pushTravel,
    pullTravel: pullTravel
  };
}

export function throwHeld(gesture, hold) {
  // One throw for whichever hand is thrown (the active
  // hand, unless a caller names the hold). The other
  // hand keeps holding through it — unless the item
  // is two-handed, when both hands throw and release
  // together. A free prop launches
  // with a shaped velocity; a jointed body (the hatch, a
  // future door or valve) cannot leave, so the same throw
  // becomes an impulse at the exact grab point along the
  // same launch direction — the joint turns it into
  // rotation or sliding, the lever you grabbed decides
  // how hard, and the limits take the slam. Aim up while
  // holding the handle and it flings open past the latch;
  // aim down or into the closed stop and it slams shut.
  // The lid never detaches: nothing here touches the joint.
  hold = hold || activeHeld();
  if (!hold || pocketAnimatingHold(hold) || isDragged(hold)) return false;
  var prop = hold.prop, body = prop.body;
  prop.pocketRestoreGuardUntil = 0;
  var grabWorld = heldGrabWorld(hold);
  var lv = body.linvel(), av = body.angvel();
  // Camera forward with a slight upward arc. Pitch is
  // floored so aiming down at the prop still lobs it
  // forward instead of slamming it into the deck.
  var launchPitch = Math.max(-0.12, Math.min(1.05, player.pitch + 0.24));
  var tiltQ = cameraTiltQuat();
  var cp = Math.cos(launchPitch);
  var dir = new THREE.Vector3(
    -Math.sin(player.yaw) * cp, Math.sin(launchPitch),
    -Math.cos(player.yaw) * cp).applyQuaternion(tiltQ);
  // Heavier things leave slower; push speed/travel (folded
  // into gesture.strength) decides how hard the throw is.
  // Per-object throw multiplier rides on top.
  var tuning = prop.tuning || {};
  var massScale = Math.max(0.62, Math.min(1.12, Math.sqrt(1.5 / prop.mass)));
  var speed = (4.7 + 3.6 * gesture.strength) * massScale *
    (tuning.throwMul || 1);
  if (prop.kind === "constrained") {
    // Impulse signed along the joint tangent by the
    // camera-forward launch direction: the throw only
    // ever pushes along the motion the joint allows,
    // in whichever sense you are aiming. Aim up at the
    // hatch handle and it flings open; aim down and it
    // slams. Stand in the cabin and throw and the
    // door flings open; throw from the aft deck and it
    // slams shut. Impulse scaled by mass, with a quarter
    // extra because a free prop keeps its whole launch
    // velocity while a jointed body only keeps the
    // tangential part. At the handle a committed throw
    // carries enough angular impulse to beat gravity
    // and joint damping; grabbed near the hinge the
    // same gesture barely stirs it, as it should.
    var axis = boatLocalToWorldDir(prop.joint.axis);
    var anchor = boatLocalToWorldPoint(prop.joint.anchor);
    var rvx = grabWorld.x - anchor.x,
        rvy = grabWorld.y - anchor.y,
        rvz = grabWorld.z - anchor.z;
    var tx = axis.y * rvz - axis.z * rvy;
    var ty = axis.z * rvx - axis.x * rvz;
    var tz = axis.x * rvy - axis.y * rvx;
    var lever = Math.hypot(tx, ty, tz);
    var signedProj = 0;
    if (lever > 0.001) {
      tx /= lever; ty /= lever; tz /= lever;
      signedProj = dir.x * tx + dir.y * ty + dir.z * tz;
    }
    var impulse = prop.mass * speed * 1.25 * signedProj;
    releaseGrab(true, hold, true);
    body.wakeUp();
    body.applyImpulseAtPoint(
      { x: tx * impulse, y: ty * impulse, z: tz * impulse },
      { x: grabWorld.x, y: grabWorld.y, z: grabWorld.z }, true);
    // Per-object caps, same spirit as the free throw's:
    // the fling is violent, never solver-breaking.
    // Collision groups stay the resting ones — raw
    // capsule contact with a jointed body stays excluded.
    var avAfter = body.angvel();
    var spinAfter = Math.hypot(avAfter.x, avAfter.y, avAfter.z);
    var SPIN_CAP = tuning.releaseAngCap || 6.5;
    if (spinAfter > SPIN_CAP) {
      body.setAngvel({ x: avAfter.x * SPIN_CAP / spinAfter,
                       y: avAfter.y * SPIN_CAP / spinAfter,
                       z: avAfter.z * SPIN_CAP / spinAfter }, true);
    }
    var lvAfter = body.linvel();
    var speedAfter = Math.hypot(lvAfter.x, lvAfter.y, lvAfter.z);
    var LIN_CAP = tuning.releaseLinCap || 11.5;
    if (speedAfter > LIN_CAP) {
      body.setLinvel({ x: lvAfter.x * LIN_CAP / speedAfter,
                       y: lvAfter.y * LIN_CAP / speedAfter,
                       z: lvAfter.z * LIN_CAP / speedAfter }, true);
    }
    prop.sleepTimer = 0;
    // The same pinch/scroll motion must not instantly re-grab.
    handState.grabCooldownUntil = performance.now() + 650;
    handState.wheelDepthGuardUntil = performance.now() + 500;
    return true;
  }
  var vBoat = boatPointVelocityWorld(grabWorld);
  var vx = (lv.x - vBoat.x) * 0.32 + dir.x * speed;
  var vy = (lv.y - vBoat.y) * 0.25 + dir.y * speed;
  var vz = (lv.z - vBoat.z) * 0.32 + dir.z * speed;
  var total = Math.hypot(vx, vy, vz);
  var throwLinCap = tuning.releaseLinCap || 11.5;
  if (total > throwLinCap) {
    vx *= throwLinCap / total;
    vy *= throwLinCap / total;
    vz *= throwLinCap / total;
  }
  vx += vBoat.x;
  vy += vBoat.y;
  vz += vBoat.z;
  var worldTotal = Math.hypot(vx, vy, vz);
  if (worldTotal > 16) {
    vx *= 16 / worldTotal;
    vy *= 16 / worldTotal;
    vz *= 16 / worldTotal;
  }
  // Keep some existing spin, add a modest forward tumble.
  var right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw))
    .applyQuaternion(tiltQ);
  var spin = (0.7 + 1.5 * gesture.strength) * (prop.mass > 2 ? 0.55 : 1);
  var ax = av.x * 0.55 - right.x * spin;
  var ay = av.y * 0.55;
  var az = av.z * 0.55 - right.z * spin;
  var spinTotal = Math.hypot(ax, ay, az);
  var throwAngCap = tuning.releaseAngCap || 14;
  if (spinTotal > throwAngCap) {
    ax *= throwAngCap / spinTotal;
    ay *= throwAngCap / spinTotal;
    az *= throwAngCap / spinTotal;
  }
  // releaseGrab arms the collision grace: no player
  // collision until the prop is fully outside the
  // capsule it was just held in front of, however long
  // that takes — no fixed beat, no pop on expiry.
  // A two-handed crate is thrown by, and released
  // from, both hands at once.
  releaseGrab(true, hold, true);
  body.wakeUp();
  body.setLinvel({ x: vx, y: vy, z: vz }, true);
  body.setAngvel({ x: ax, y: ay, z: az }, true);
  body.enableCcd(true);
  prop.ccdEnabled = true;
  prop.sleepTimer = 0;
  // The same pinch/scroll motion must not instantly re-grab.
  handState.grabCooldownUntil = performance.now() + 650;
    handState.wheelDepthGuardUntil = performance.now() + 500;
  return true;
}

// Single funnel for pinch and scroll depth changes, so both
// feed the throw detector identically. nowOverride lets the
// two-touch classifier replay the pinch samples it buffered
// while deciding pinch-vs-rotate, with their real times, so
// the throw detector sees the gesture as it actually happened.
export function setHeldDepthTarget(rawNext, source, nowOverride, hold) {
  hold = hold || activeHeld();
  if (!hold) return false;
  var now = nowOverride != null ? nowOverride : performance.now();
  var minD = holdMinDepth(hold.prop);
  var maxD = holdMaxDepth(hold.prop);
  var next = clampDepth(rawNext, hold.prop);
  var prev = hold.depthTarget;
  // Mid pocket scrub, depth input IS the scrub:
  // depthTarget stays at the hip clamp and the
  // signed travel past it drives the slide —
  // spread/scroll-in pockets, pinch/scroll-out
  // retraces, either direction. Reversing a
  // pocket-in scrub past the hip cancels it and
  // hands the leftover push travel back here, so
  // the same motion carries on below as an
  // ordinary push (throw detector included).
  // During the short commit/abort settle, input
  // waits — the tail of the deciding gesture
  // must not depth, throw or re-pocket anything.
  var scrubAnim = handState.pocketAnims[hold.handSide];
  if (scrubAnim && scrubAnim.hold === hold) {
    if (scrubAnim.phase === "settle") {
      if (scrubAnim.outcome === "commit") return false;
      if (scrubAnim.outcome === "abort") {
        if (scrubAnim.dir === "in") {
          if (rawNext < prev) {
            resumePocketScrubFromAbort(scrubAnim, prev - rawNext, source, now);
            if (hold.depthSamples.length) {
              var lastAbortSample =
                hold.depthSamples[hold.depthSamples.length - 1];
              if (Math.abs(lastAbortSample.d - prev) < 0.001 &&
                  now - lastAbortSample.t <= THROW_WINDUP_MAX_GAP_MS) {
                lastAbortSample.t = now;
              }
            }
            return true;
          }
          if (rawNext > prev) {
            handoffPocketInNow(scrubAnim, now, true);
          } else {
            return false;
          }
        } else {
          if (rawNext > prev) {
            resumePocketScrubFromAbort(scrubAnim, prev - rawNext, source, now);
          }
          return true;
        }
      } else {
        return false;
      }
    } else {
      var leftoverPush = drivePocketScrub(scrubAnim,
        prev - rawNext, source, now);
      if (leftoverPush <= 0) {
        // Spreading into the pocket counts as
        // holding the throw windup, not a pause —
        // the same clamp-spread refresh as below.
        // (Unwinding does not refresh it: a slow
        // undo then a push is no throw.)
        if (rawNext < prev && hold.depthSamples.length) {
          var lastScrubSample =
            hold.depthSamples[hold.depthSamples.length - 1];
          if (Math.abs(lastScrubSample.d - prev) < 0.001 &&
              now - lastScrubSample.t <=
                THROW_WINDUP_MAX_GAP_MS) {
            lastScrubSample.t = now;
          }
        }
        return true;
      }
      rawNext = minD + leftoverPush;
      next = clampDepth(rawNext, hold.prop);
      prev = hold.depthTarget;
    }
  }
  // Tail of the retrieving pinch/scroll, just
  // after it lands: no depth yet.
  if (now < (hold.pocketDepthGuardUntil || 0)) return false;
  // Pocket overshoot: spreading/scrolling further
  // once the thing has ACTUALLY arrived at the hip
  // starts the pocket-in scrub, this motion's extra
  // travel its first slice of progress. The target
  // sitting at the clamp is not enough — the lagged
  // hand depth and the prop itself must be there
  // too (pocketReadyAtHip), so overspread while the
  // thing is still travelling in only pulls it in
  // and banks no pocket progress at all. A long
  // pause at the hip restarts the dwell the commit
  // must satisfy — close inspection never pockets
  // by surprise, it only dips the thing toward the
  // pocket and back. A full pocket (or an
  // unpocketable thing, or the retrieval guard)
  // just stops at the hip; nothing lies in wait.
  if (rawNext < prev) {
    if (prev <= minD + 0.001 &&
        pocketReadyAtHip(hold)) {
      if (!hold.pocketClampSince ||
          now - hold.pocketLastSpreadT > POCKET_GAP_MS) {
        hold.pocketClampSince = now;
      }
      hold.pocketLastSpreadT = now;
      if (now >= (hold.pocketGuardUntil || 0) &&
          startPocketInScrub(hold, prev - rawNext,
            source, now, hold.pocketClampSince)) {
        return true;
      }
      hold.pocketOvershoot = 0;
    } else if (next <= minD + 0.001) {
      // Heading for (or overspreading toward) the
      // hip, but the thing has not actually arrived:
      // this motion's excess past the clamp does not
      // count toward pocketing, and the dwell does
      // not start until updateHandDepth sees the
      // real depth reach the clamp.
      hold.pocketLastSpreadT = now;
      hold.pocketOvershoot = 0;
    }
  } else if (rawNext > prev) {
    hold.pocketOvershoot = 0;
    hold.pocketClampSince = 0;
  }
  if (Math.abs(next - prev) < 0.000001) {
    // Still spreading against the close clamp counts as
    // holding the windup, not as a long pause — but only
    // while the spreading is continuous. Resuming the
    // spread after a pause longer than the windup gap
    // must not refresh the trough's timestamp and revive
    // an expired windup, so that case records a fresh
    // sample and lets the detector see the pause.
    if (rawNext < prev && prev <= minD + 0.001 &&
        hold.depthSamples.length) {
      var last = hold.depthSamples[hold.depthSamples.length - 1];
      if (Math.abs(last.d - prev) < 0.001 &&
          now - last.t <= THROW_WINDUP_MAX_GAP_MS) last.t = now;
      else hold.depthSamples.push({ t: now, d: prev, src: source });
    }
    return false;
  }
  hold.depthTarget = next;
  syncPairFrom(hold);   // pinch moves the pair as one
  hold.depthSamples.push({ t: now, d: next, src: source });
  // Prune old history but keep one anchor sample from
  // before the window, so a pull that starts after a long
  // still carry still knows where it started from.
  while (hold.depthSamples.length > 2 &&
         now - hold.depthSamples[1].t > 3000) {
    hold.depthSamples.shift();
  }
  if (hold.depthSamples.length > 320) {
    hold.depthSamples.splice(0, hold.depthSamples.length - 320);
  }
  var gesture = evaluateThrowGesture(hold.depthSamples, minD, maxD);
  if (gesture) return throwHeld(gesture, hold);
  return false;
}

// Exact ray first — double-tapping a specific part of an
// object grabs THAT point, never snapped to centre.
// Forgiving mode (double-tap) then tries a small ring of
// rays around the tap so near-misses on a rim still take
// hold near where the finger landed. Finally the
// horizontal oblong: a tap inside the wide ellipse that
// missed everything still grabs the interactable in
// front, at the point on it nearest the tap — so tapping
// the oblong's left or right portion reaches with that
// hand even when the thing itself sits near centre.
