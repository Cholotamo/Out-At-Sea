/**
 * @module interaction/pocket
 * Hip-pocket spatial anchoring, gesture-scrubbed pocket-in/pocket-out
 * animations, settle commit/abort state machine, and retrieval detection.
 */

import { THREE } from "../lib/three.js";
import {
  DEPTH_MIN,
  POCKET_DWELL_MS,
  POCKET_OVERSHOOT,
  POCKET_RETRIEVE_PINCH,
  POCKET_SCRUB_WHEEL_ABORT_MS,
  POCKET_SETTLE_MS
} from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { GROUPS_PROP_HELD, physicsState } from "../state/physics.js";
import { playerFeetY } from "../player/silhouette.js";
import { restCollisionGroups, snapshotProp } from "../physics/world.js";
import { computeHandTarget } from "../physics/handPhysics.js";
import {
  anyHeld,
  clampDepth,
  pocketAnimForProp,
  pocketReadyAtHip
} from "./handHelpers.js";
import { makeHold, releaseGrab } from "./grab.js";
import { clampOffsets, endClutch } from "./clutch.js";
import { dropPairTapCandidate } from "../input/touchGestures.js";

export function pocketRight() {
  return new THREE.Vector3(
    Math.cos(player.yaw), 0, -Math.sin(player.yaw));
}
export function pocketForward() {
  return new THREE.Vector3(
    -Math.sin(player.yaw), 0, -Math.cos(player.yaw));
}
// Where the pocket mouth sits: low at that hip,
// closer to the body than the hip hand target.
export function pocketAnchorWorld(side) {
  return new THREE.Vector3(player.x,
    playerFeetY() + 1.10, player.z)
    .addScaledVector(pocketRight(), side * 0.30)
    .addScaledVector(pocketForward(), 0.36);
}
export function toPlayerLocal(point) {
  var delta = point.clone().sub(new THREE.Vector3(
    player.x, playerFeetY(), player.z));
  return {
    right: delta.dot(pocketRight()),
    fwd: delta.dot(pocketForward()),
    y: delta.y
  };
}
export function fromPlayerLocal(local) {
  return new THREE.Vector3(player.x,
    playerFeetY() + local.y, player.z)
    .addScaledVector(pocketRight(), local.right)
    .addScaledVector(pocketForward(), local.fwd);
}
export function playerYawQuat() {
  return new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0), player.yaw);
}
// The pose inside the pocket: a gripped tool tips
// head-down into it, flat face turned toward the
// player so the slide reads instead of going
// edge-on; anything else keeps the pose it has.
export function pocketPoseQuat(prop, side, fallback) {
  if (!prop.grip) return fallback.clone();
  var xAxis = pocketForward().multiplyScalar(0.38)
    .add(new THREE.Vector3(0, -0.92, 0))
    .addScaledVector(pocketRight(), side * 0.14)
    .normalize();
  var zAxis = new THREE.Vector3().crossVectors(
    xAxis, pocketForward().multiplyScalar(-1)).normalize();
  var yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
}
export function pocketSmooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
// Pose the sliding mesh for this instant. The grab
// point is what travels; the group origin follows
// from it, grip offset and shrink included.
// Pose the scrubbing/settling mesh at its shown
// pocketedness: 0 at the hip hand pose, 1 inside
// the pocket. The grab point travels the straight
// line between the two and the pose slerps with
// it, linearly in shownP, so reversing the gesture
// retraces the exact same slide backwards — the
// fingers are playing the animation, there is no
// timed slide to fight. The slight shrink near
// the pocket mouth (and growth leaving it) sells
// the mouth; scale is restored on finish.
export function posePocketAnim(anim) {
  var prop = anim.prop, side = anim.side;
  var p = Math.max(0, Math.min(1, anim.shownP));
  var hipPoint, hipQuat;
  if (anim.dir === "in") {
    hipPoint = fromPlayerLocal(anim.fromLocal);
    hipQuat = playerYawQuat().multiply(anim.fromQuatRel);
  } else {
    hipPoint = computeHandTarget(anim.hold);
    if (prop.grip) {
      hipQuat = gripPoseQuat(anim.hold);
    } else {
      hipQuat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        player.yaw - (prop.pocketYaw || 0))
        .multiply(prop.pocketQuat ||
          new THREE.Quaternion());
    }
  }
  var grabPoint = hipPoint.lerp(
    pocketAnchorWorld(side), p);
  var quat = hipQuat.slerp(
    pocketPoseQuat(prop, side, hipQuat), p);
  var scale = 1 - 0.18 *
    pocketSmooth((p - 0.55) / 0.45);
  prop.group.scale.setScalar(scale);
  prop.group.quaternion.copy(quat);
  prop.group.position.copy(grabPoint).sub(
    anim.localGrip.clone().multiplyScalar(scale)
      .applyQuaternion(quat));
  prop.group.visible = true;
  return p;
}
// The only timed motion left: a short settle once
// the gesture has decided — commit (full progress
// reached, the shown slide catches up the last
// lag) or abort (fingers lifted / scroll stopped
// before commit, the slide undoes itself back to
// the hand or back into the pocket). Duration
// scales with how far it has to travel, so a
// barely-started scrub settles almost at once.
export function beginPocketSettle(anim, toP, outcome, now) {
  anim.phase = "settle";
  anim.outcome = outcome;
  anim.settleFrom = anim.shownP;
  anim.settleTo = toP;
  anim.p = toP;
  var dist = Math.abs(toP - anim.shownP);
  anim.dur = runtimeState.reducedMotion ? 60 :
    Math.round(70 + 190 * dist);
  anim.startT = now;
  anim.lastUpdateT = now;
  if (dist < 0.01) {
    anim.shownP = toP;
    posePocketAnim(anim);
    finishPocketAnim(anim, now);
    return;
  }
  posePocketAnim(anim);
}
// Put the body back into physics in the hand, at
// the pose on screen: held collision groups, zero
// velocity, the grip servo settling it into the
// fist. freshAnchor re-anchors the throw detector
// at the hip, so no throw can fire without a new
// pull-push (a reverse-to-the-hip cancel skips it:
// that same motion continuing into a fast push is
// an honest pull-push throw).
export function restoreHeldBody(anim, now, freshAnchor) {
  var prop = anim.prop, hold = anim.hold;
  prop.pocketedSide = 0;
  var quat = prop.group.quaternion.clone();
  var bodyPos = prop.group.position.clone();
  hold.targetQuat.copy(quat);
  if (hold.carryYaw) {
    hold.carryYaw.relQuat
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), -player.yaw)
      .multiply(quat).normalize();
    hold.carryYaw.yawOffset = 0;
    hold.carryYaw.err = 0;
    hold.carryYaw.lastPlayerYaw = player.yaw;
    hold.carryYaw.stallTimer = 0;
  }
  if (freshAnchor) {
    hold.depthSamples = [{ t: now, d: DEPTH_MIN,
      src: "pocket" }];
  }
  hold.prevTarget = null;
  hold.targetVel.set(0, 0, 0);
  prop.body.setEnabled(true);
  prop.body.setTranslation(
    { x: bodyPos.x, y: bodyPos.y, z: bodyPos.z }, true);
  prop.body.setRotation(
    { x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
  prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  prop.body.setAngularDamping(prop.heldAngDamp || 0.9);
  prop.body.setLinearDamping(0.1);
  prop.colliders.forEach(function (c) {
    c.setCollisionGroups(GROUPS_PROP_HELD);
  });
  prop.releaseGrace = false;
  prop.sleepTimer = 0;
  prop.body.wakeUp();
  snapshotProp(prop, true);
}
export function finishPocketAnim(anim, now) {
  var prop = anim.prop, side = anim.side;
  handState.pocketAnims[side] = null;
  if (anim.dir === "in") {
    if (anim.outcome === "commit") {
      // Arrived: now it disappears into the pocket.
      prop.group.scale.setScalar(1);
      prop.group.visible = false;
      return;
    }
    // Aborted: back in the hand at the hip, held
    // exactly as before the scrub started.
    anim.shownP = 0;
    posePocketAnim(anim);
    prop.group.scale.setScalar(1);
    if (handState.hands[side] === anim.hold) {
      anim.hold.depth = DEPTH_MIN;
      anim.hold.depthTarget = DEPTH_MIN;
      anim.hold.pocketOvershoot = 0;
      restoreHeldBody(anim, now,
        !anim.cancelledByReverse);
    } else {
      // The hand went away mid-settle (guarded
      // paths make this near-impossible): leave
      // the thing live in the world, never a
      // disabled body stranded at the hip.
      prop.body.setEnabled(true);
      snapshotProp(prop, true);
    }
    return;
  }
  if (anim.outcome === "abort" ||
      handState.hands[side] !== anim.hold) {
    // Aborted (or the receiving hand went away):
    // back into the pocket it came from, hand
    // empty, ready for a fresh pinch.
    if (handState.hands[side] === anim.hold) handState.hands[side] = null;
    if (!handState.pockets[side]) handState.pockets[side] = prop;
    prop.pocketedSide = side;
    prop.group.scale.setScalar(1);
    prop.group.visible = false;
    return;
  }
  // Committed and arrived at the hip hand
  // position: physics and the grip resume.
  anim.hold.gripBlend = 0;
  anim.hold.pocketGuardUntil = now + 800;
  restoreHeldBody(anim, now, true);
}
// Full progress reached going in (and the dwell
// satisfied): the pocket takes the thing, the
// hand comes away empty, and the shown slide
// settles the last lag into the pocket.
// Controls pass to the other hand if it is
// holding, exactly as on a release; otherwise
// the pocket side stays the active (empty) hand,
// ready for the retrieval pinch.
export function commitPocketIn(anim, now) {
  if (!anim || anim.phase !== "scrub") return false;
  var hold = anim.hold, prop = anim.prop;
  var side = anim.side;
  if (hold && hold.clutchEngaged) endClutch(hold);
  handState.hands[side] = null;
  handState.pockets[side] = prop;
  prop.pocketedSide = side;
  prop.releaseGrace = false;
  prop.bodyPushContact = false;
  prop.sleepTimer = 0;
  if (inputState.pairTapCandidate &&
      inputState.pairTapCandidate.heldRef === hold) {
    dropPairTapCandidate();
  }
  if (inputState.pairTapSeq && inputState.pairTapSeq.heldRef === hold) {
    inputState.pairTapSeq = null;
  }
  if (!handState.hands[handState.activeHand] && anyHeld()) {
    handState.activeHand = handState.hands[-1] ? -1 : 1;
  }
  // The tail of the pocketing spread/scroll must
  // not instantly pull it straight back out: the
  // spread itself never counts toward retrieval,
  // and this guard also swallows a rebound pinch
  // or scroll reversal right after pocketing.
  handState.pocketRetrieveGuardUntil = now + 650;
  beginPocketSettle(anim, 1, "commit", now);
  return true;
}
// Full progress reached coming out: the thing is
// the hand's, the shown slide settles to the hip
// and physics resumes there (finishPocketAnim).
// The guards stop the tail of the retrieving
// pinch/scroll depth-ing or re-pocketing it.
export function commitPocketOut(anim, now) {
  if (!anim || anim.phase !== "scrub") return false;
  anim.hold.pocketGuardUntil = now + 800;
  anim.hold.pocketDepthGuardUntil = now + 320;
  beginPocketSettle(anim, 0, "commit", now);
  return true;
}
// Stopping before commit undoes the whole thing:
// the slide settles back to the hand (going in)
// or back into the pocket (coming out).
export function abortPocketScrub(anim, now) {
  if (!anim || anim.phase !== "scrub") return false;
  beginPocketSettle(anim,
    anim.dir === "in" ? 0 : 1, "abort", now);
  return true;
}
export function abortPocketScrubForHold(hold, now) {
  if (!hold) return false;
  var anim = handState.pocketAnims[hold.handSide];
  if (!anim || anim.hold !== hold) return false;
  return abortPocketScrub(anim, now);
}
// Drive a scrub with signed depth-equivalent
// travel: positive pulls in (spread / scroll in),
// negative pushes away (pinch / scroll out).
// Going in, pull travel past the hip is the
// pocketing progress and pinch travel unwinds
// it; unwinding past the hip cancels the scrub
// on the spot and returns the leftover push
// travel, so the same motion carries on pushing
// the thing away from the hip (and can still
// throw, pull-push as ever). Coming out, pinch
// travel is the retrieval progress and spread
// unwinds it back into the pocket; unwinding
// fully cancels on the spot and the leftover
// spread is discarded, as empty-hand spread
// always is. Only full progress commits.
export function drivePocketScrub(anim, pullTravel, source, now) {
  if (!anim || anim.phase !== "scrub") return 0;
  anim.source = source;
  anim.lastInputT = now;
  if (anim.dir === "in") {
    var rawP = anim.p + pullTravel / POCKET_OVERSHOOT;
    if (rawP <= 0) {
      var leftover = -rawP * POCKET_OVERSHOOT;
      anim.outcome = "abort";
      anim.cancelledByReverse = true;
      anim.shownP = 0;
      posePocketAnim(anim);
      finishPocketAnim(anim, now);
      return leftover;
    }
    anim.p = Math.min(1, rawP);
    if (anim.hold) {
      anim.hold.pocketOvershoot =
        anim.p * POCKET_OVERSHOOT;
      anim.hold.pocketLastSpreadT = now;
    }
    if (anim.p >= 1 &&
        now - anim.clampSince >= POCKET_DWELL_MS) {
      commitPocketIn(anim, now);
    } else {
      posePocketAnim(anim);
    }
    return 0;
  }
  var rawOut = anim.p +
    pullTravel / POCKET_RETRIEVE_PINCH;
  if (rawOut >= 1) {
    anim.outcome = "abort";
    anim.cancelledByReverse = true;
    anim.shownP = 1;
    posePocketAnim(anim);
    finishPocketAnim(anim, now);
    return 0;
  }
  anim.p = Math.max(0, rawOut);
  if (anim.p <= 0) {
    commitPocketOut(anim, now);
  } else {
    posePocketAnim(anim);
  }
  return 0;
}
export function updatePocketAnims(now) {
  now = now != null ? now : performance.now();
  [-1, 1].forEach(function (side) {
    var anim = handState.pocketAnims[side];
    if (!anim) return;
    var dt = Math.max(0,
      (now - (anim.lastUpdateT || now)) / 1000);
    anim.lastUpdateT = now;
    if (anim.phase === "scrub") {
      // Held at full progress, the dwell sealing
      // the pocket commit elapses on its own.
      if (anim.dir === "in" && anim.p >= 1 &&
          now - anim.clampSince >= POCKET_DWELL_MS) {
        commitPocketIn(anim, now);
        return;
      }
      // Desktop has no fingers to lift: stopping
      // the scroll before commit is the abort.
      // (Touch scrubs hold their position while
      // the fingers stay down, however long, and
      // abort on lift instead.)
      if (anim.source === "wheel" &&
          now - anim.lastInputT >
            POCKET_SCRUB_WHEEL_ABORT_MS) {
        abortPocketScrub(anim, now);
        return;
      }
      // The shown slide chases the gesture with a
      // short lag, like depth itself, so discrete
      // wheel notches glide instead of jumping —
      // but it is still the gesture's position,
      // and reversing reverses it.
      if (runtimeState.reducedMotion) {
        anim.shownP = anim.p;
      } else {
        var k = 1 - Math.exp(-dt / 0.06);
        anim.shownP += (anim.p - anim.shownP) * k;
        if (Math.abs(anim.p - anim.shownP) < 0.002) {
          anim.shownP = anim.p;
        }
      }
      posePocketAnim(anim);
      return;
    }
    var t = anim.dur > 0 ? Math.max(0, Math.min(1,
      (now - anim.startT) / anim.dur)) : 1;
    var e = 1 - Math.pow(1 - t, 3);
    anim.shownP = anim.settleFrom +
      (anim.settleTo - anim.settleFrom) * e;
    posePocketAnim(anim);
    if (t >= 1) {
      anim.shownP = anim.settleTo;
      posePocketAnim(anim);
      finishPocketAnim(anim, now);
    }
  });
}
// Begin pocketing: the first overspread past the
// hip. The hold stays in the hand and the pocket
// stays empty until commit; the body leaves
// physics for the duration (no collision, no
// falling overboard while half in a pocket) and
// the mesh scrubs down toward the pocket mouth
// with the gesture. The slide starts from the
// pose on screen, in the player's frame, so it
// never jumps and walking/turning carries it
// with the hip. Grip point and pose are
// remembered so retrieval hands it back gripped
// properly.
export function startPocketInScrub(hold, initialPull,
    source, now, clampSince) {
  if (!hold || handState.hands[hold.handSide] !== hold) return null;
  var prop = hold.prop, side = hold.handSide;
  if (!prop.pocketable || hold.pairPartner ||
      handState.pockets[side] || handState.pocketAnims[side]) return null;
  prop.pocketLocal = hold.local.clone();
  var r = prop.body.rotation();
  prop.pocketQuat = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  prop.pocketYaw = player.yaw;
  var fromGrab = hold.local.clone()
    .applyQuaternion(prop.group.quaternion)
    .add(prop.group.position);
  var anim = {
    prop: prop, side: side, dir: "in", hold: hold,
    localGrip: hold.local.clone(),
    fromLocal: toPlayerLocal(fromGrab),
    fromQuatRel: playerYawQuat().invert()
      .multiply(prop.group.quaternion),
    phase: "scrub", outcome: null,
    p: Math.max(0, Math.min(1,
      initialPull / POCKET_OVERSHOOT)),
    shownP: 0, source: source,
    lastInputT: now, lastUpdateT: now,
    clampSince: clampSince || now,
    startT: now, dur: 0, cancelledByReverse: false
  };
  prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  prop.body.resetForces(false);
  prop.body.resetTorques(false);
  prop.body.setEnabled(false);
  handState.pocketAnims[side] = anim;
  hold.pocketOvershoot = anim.p * POCKET_OVERSHOOT;
  posePocketAnim(anim);
  if (anim.p >= 1 &&
      now - anim.clampSince >= POCKET_DWELL_MS) {
    commitPocketIn(anim, now);
  }
  return anim;
}
// Direct pocket (test hook / one-shot callers):
// full progress at once, dwell already satisfied.
export function pocketHeld(hold) {
  if (!hold || handState.hands[hold.handSide] !== hold) return false;
  var now = performance.now();
  var anim = handState.pocketAnims[hold.handSide];
  if (anim && anim.hold === hold &&
      anim.dir === "in" && anim.phase === "scrub") {
    anim.p = 1;
    return commitPocketIn(anim, now);
  }
  return !!startPocketInScrub(hold, POCKET_OVERSHOOT,
    "direct", now, now - POCKET_DWELL_MS);
}
// The natural gripped pose for a tool in this hand,
// mirroring applyGripServo's target with no clutch
// offset: head forward and a little up, angled out
// toward the hand, rolled slightly to its side.
export function gripPoseQuat(hold) {
  var grip = hold.prop.grip;
  var yaw = player.yaw - hold.handBlend * grip.outward;
  var pitch = Math.max(-1.0, Math.min(1.1,
    player.pitch * grip.pitchFollow + grip.headPitch));
  var cp = Math.cos(pitch);
  var headDir = new THREE.Vector3(
    -Math.sin(yaw) * cp, Math.sin(pitch),
    -Math.cos(yaw) * cp);
  var zAxis = new THREE.Vector3()
    .crossVectors(headDir, new THREE.Vector3(0, 1, 0))
    .normalize();
  var yAxis = new THREE.Vector3().crossVectors(zAxis, headDir);
  var target = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(headDir, yAxis, zAxis));
  target.premultiply(new THREE.Quaternion().setFromAxisAngle(
    headDir, hold.handBlend * grip.roll));
  return target;
}
// Begin retrieval: the first pinch (scroll out)
// with that hand empty. A provisional hold takes
// the hand and the pocket empties for the
// duration, so nothing can pass or grab into that
// hand mid-scrub and the weight counts once, as
// held; aborting puts the pocket and the empty
// hand back exactly. pocketedSide stays set
// until commit lands, so picking, respawn and
// mesh sync leave the travelling mesh to the
// scrub. Depth starts at the hip clamp with a
// fresh detector anchor, so no throw can fire
// without a new pull-push.
export function startPocketOutScrub(side, mode, initialPinch,
    source, now) {
  var prop = handState.pockets[side];
  if (!prop || handState.hands[side] || !prop.body ||
      handState.pocketAnims[side]) return null;
  handState.pockets[side] = null;
  var local = (prop.pocketLocal ||
    new THREE.Vector3()).clone();
  var hold = makeHold(prop, local, mode, side, DEPTH_MIN,
    prop.pocketQuat || new THREE.Quaternion());
  hold.handBlend = side;   // already at that hip
  hold.depthSamples = [{ t: now, d: DEPTH_MIN,
    src: "pocket" }];
  hold.pocketGuardUntil = now + 800;
  handState.hands[side] = hold;
  handState.activeHand = side;
  prop.releaseGrace = false;
  prop.sleepTimer = 0;
  var anim = {
    prop: prop, side: side, dir: "out", hold: hold,
    localGrip: local.clone(),
    fromLocal: null, fromQuatRel: null,
    phase: "scrub", outcome: null,
    p: 1 - Math.max(0, Math.min(1,
      initialPinch / POCKET_RETRIEVE_PINCH)),
    shownP: 1, source: source,
    lastInputT: now, lastUpdateT: now,
    clampSince: now,
    startT: now, dur: 0, cancelledByReverse: false
  };
  handState.pocketAnims[side] = anim;
  posePocketAnim(anim);
  if (anim.p <= 0) commitPocketOut(anim, now);
  return hold;
}
// Direct retrieval (test hook / one-shot callers):
// full pinch at once.
export function retrievePocket(side, mode) {
  return startPocketOutScrub(side, mode,
    POCKET_RETRIEVE_PINCH,
    mode === "desktop" ? "wheel" : "pinch",
    performance.now());
}
export function resetPocketRetrieveState(state, side) {
  state.side = side;
  state.pos = 0;
  state.lastT = 0;
  state.travel = 0;
}
// Empty-hand retrieval, fed by pinch (touch) and
// scroll-out (desktop) through one funnel. travel
// is signed metres of depth-equivalent input:
// negative pushes away (pinch, scroll out) and
// begins the pull-out scrub, its size the first
// slice of progress; from there the gesture
// drives the scrub through setHeldDepthTarget on
// the provisional hold, spread/scroll-in
// unwinding it back into the pocket and lifting
// the fingers (or stopping the scroll) aborting
// it. Positive travel first earns no debt and
// starts nothing. state is the caller's
// accumulator, kept for the test hook's travel
// read-out. Follows the active hand only: if the
// active hand is holding something, pinch/scroll
// acts on that held thing and never reaches into
// a pocket; retrieval happens only when the
// active hand is empty and that side's pocket is
// full (the other hand holding something changes
// nothing — double-switch still decides which
// hand is active). The pocket-in guard resets
// the count while it runs, so the tail of the
// pocketing gesture cannot start an instant
// retrieval. Returns the provisional hold, or
// null.
export function tryPocketRetrieve(travel, mode, now, state) {
  if (!state || !isFinite(travel) || travel === 0) {
    return null;
  }
  if (handState.hands[handState.activeHand] || !handState.pockets[handState.activeHand] ||
      handState.pocketAnims[handState.activeHand] ||
      now < handState.pocketRetrieveGuardUntil) {
    resetPocketRetrieveState(state, handState.activeHand);
    return null;
  }
  if (travel > 0) {
    // Spread / scroll in first: no debt, no scrub.
    resetPocketRetrieveState(state, handState.activeHand);
    return null;
  }
  state.side = handState.activeHand;
  state.lastT = now;
  state.pos = Math.min(POCKET_RETRIEVE_PINCH, -travel);
  state.travel = state.pos;
  return startPocketOutScrub(handState.activeHand, mode, -travel,
    mode === "desktop" ? "wheel" : "pinch", now);
}

