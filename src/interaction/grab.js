/**
 * @module interaction/grab
 * Line-of-sight picking, boat-mesh occlusion, floor reach exception, oblong
 * touch-assist picking, things before the drawer they lie in, one-handed & two-handed grab/release lifecycle.
 */

import { tiedAt } from "../physics/chain.js";
import { THREE } from "../lib/three.js";
import { activeHeld, anyHeld, clampDepth, freeHandSide, holdForProp, holdList, holdMinDepth, holdsForProp, syncPairFrom } from "./holds.js";
import { quatOf } from "../lib/pose.js";
import { LAYER_NO_SHADOW } from "../config/boat.js";
import {
  CLUTCH_MODES,
  FLOOR_POINT_MAX_H,
  FLOOR_POINT_MIN_H,
  FLOOR_PROP_TOP_MAX_H,
  FLOOR_REACH,
  FLOOR_REACH_HORIZ,
  GRAB_REACH,
  ITEM_FIRST,
  OBLONG_RX,
  OBLONG_RY
} from "../config/interaction.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { handState } from "../state/hands.js";
import { physicsState } from "../state/physics.js";
import { inputState } from "../state/input.js";
import { allInteractables } from "../world/interactables.js";
import { awayTurn } from "../player/drawerPeek.js";
import { eyePos, eyesMark } from "../player/eyes.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { sittingOn } from "../player/sit.js";
import { heldCollisionGroups, restCollisionGroups } from "../physics/world.js";
import { boatWorldToLocalPoint } from "../physics/boatPhysics.js";
import { DRAWER, DRAWER_DEPTH } from "../config/drawers.js";
import { jointAngle, openBand, slides } from "../physics/jointForces.js";
import {
  handSideForTapX,
  interactableCenter,
  setActiveHand
} from "./handHelpers.js";
import { aimAtPoint } from "./handPlace.js";
import { backInHand } from "./pocket.js";
import { leadWithMiddle, leadWithNearest, partsOf } from "../physics/floppy.js";
import { dropPairTapCandidate } from "../input/touchGestures.js";

export var raycaster = null;

export function buildGrabOccluders() {
  raycaster = new THREE.Raycaster();
  raycaster.layers.enable(LAYER_NO_SHADOW);   // porthole walls still block a grab
  worldState.grabOccluders.length = 0;
  sceneState.boatRoot.traverse(function (o) {
    if (o.isMesh && o.parent !== sceneState.flagGroup && !o.userData.intangible) worldState.grabOccluders.push(o);
  });
}

// Floor reach eligibility for one tapped point (see the
// constants by GRAB_REACH). Heights are measured from
// the standing level under the player's feet in world space.
export function floorReachAllowed(prop, point, horizOverride) {
  var drawer = !!prop && prop.kind === "constrained" && slides(prop);   // the bottom one is low down
  if (!prop || (prop.kind !== "free" && !drawer)) return false;
  var feet = playerFeetWorld();
  var pointH = point.y - feet.y;
  if (pointH > FLOOR_POINT_MAX_H ||
      pointH < FLOOR_POINT_MIN_H) return false;
  var centre = interactableCenter(prop);
  var topH = centre.y - feet.y +
    (prop.pushHalf ? prop.pushHalf.y : 0.3);
  if (topH > FLOOR_PROP_TOP_MAX_H && !drawer) return false;
  var horiz = horizOverride != null ? horizOverride :
    Math.hypot(point.x - feet.x, point.z - feet.z);
  return horiz <= FLOOR_REACH_HORIZ;
}
// Solid boat geometry the grab ray must not pass
// through: hull, deck, bulwarks, deckhouse, wheelhouse
// and roofs — so no grabbing through a floor, a roof
// edge or a cabin wall, elevated or not. Collected
// once (the boat's static geometry is all built by
// now); the flag cloth is excluded, a hand slips past
// cloth. Interactables need no entry here: pickProp
// already takes their nearest hit, so none can hide
// behind another.

// Is solid boat geometry in the way of the current
// raycaster ray before hitDist? A 3cm grace keeps a
// prop resting against a wall or on the deck grabbable
// at its tapped face. The deck mesh gets one exception:
// its fore-hatch opening is shader-cut, so a ray
// through that rectangle (world x -1.02..1.02,
// z -8.28..-6.57, the discardRect) is passing through
// a real hole, not through floor.
export function grabOccluded(hitDist) {
  if (hitDist <= 0.03) return false;
  raycaster.far = hitDist - 0.03;
  var hits = raycaster.intersectObjects(worldState.grabOccluders, false);
  for (var i = 0; i < hits.length; i++) {
    var h = hits[i];
    if (h.object === sceneState.deckMesh) {
      var lp = boatWorldToLocalPoint(h.point);
      if (lp.x > -1.02 && lp.x < 1.02 &&
          lp.z > -8.28 && lp.z < -6.57) continue;
    }
    return true;
  }
  return false;
}
export function pickProp(ndcX, ndcY) {
  if (!physicsState.ready) return null;
  raycaster.setFromCamera({ x: ndcX, y: ndcY }, sceneState.camera);
  raycaster.far = FLOOR_REACH + 0.3;
  var seat = sittingOn();   // the chair you sit on is not to be taken
  var groups = allInteractables().filter(function (p) { return p !== seat; }).map(function (p) { return p.group; });
  // A knot on the boat is the rope end that is tied there.
  worldState.tyingPlaces.forEach(function (place) { if (place.tied && !place.prop) { place.mesh.userData.prop = place.tied; groups.push(place.mesh); } });
  var hits = raycaster.intersectObjects(groups, true);
  if (!hits.length) return null;
  var hit = hits[0];
  var prop = hit.object.userData.prop;
  if (!prop || !prop.body || prop.pocketedSide) return null;
  var dist = eyePos().distanceTo(hit.point);
  // Normal reach for everything; the stretched floor
  // reach only for a low point on a low-lying prop at
  // the player's own standing level.
  var reach = floorReachAllowed(prop, hit.point) ?
    FLOOR_REACH : GRAB_REACH;
  if (dist > reach) return null;
  // No reaching through solid boat: a floor, roof edge
  // or wall between eye and tapped point kills the
  // grab whatever the reach says.
  if (grabOccluded(dist)) return null;
  return { prop: prop, point: hit.point.clone(), dist: dist,
           floor: dist > GRAB_REACH };
}
// One hold object per hand. A two-handed item gets
// two of these, linked as a pair (pairPartner):
// the primary (pairPrimary) is the hand at the
// exact tapped point, and
// pairCentreLocal is the point between the grips
// that rides the centre ray — the crate's centre
// at grip height, the midpoint of the two hatch
// grips. Each hand's target is that centre target
// plus its own grip offset (handAim),
// so the pair is carried centred with no hip
// drift, and pinch/window/table/rotate move both
// hands together (syncPairFrom at the funnels).
export function makeHold(prop, local, mode, side, depth, quat, depthTarget) {
  var now = performance.now();
  var targetD = depthTarget != null ? depthTarget : depth;
  return {
    prop: prop, local: local, mode: mode, breakTimer: 0,
    depth: depth, depthTarget: targetD,
    // Drawers: how far away and at what depth it was taken hold of (handAim).
    reach: depth, tookDepth: targetD,
    depthSamples: [{ t: now, d: targetD, src: "grab" }],
    // Rotate clutch state. targetQuat starts at the prop's
    // current orientation and is re-synced every time a
    // rotate begins, so rotation never snaps; the torque
    // spring only acts while rotating (plus a short settle
    // tail), never for the whole carry.
    targetQuat: quat.clone(),
    rotating: false, rotateSettleUntil: 0,
    // Carry-yaw stabilization state (shared across a two-handed pair):
    // stores the grab orientation in player-yaw space (relQuat) plus
    // a slip offset (yawOffset) so world-Y tracking is global and free
    // of SO(3) holonomy drift or Euler gimbal lock.
    carryYaw: {
      relQuat: new THREE.Quaternion()
        .setFromAxisAngle(new THREE.Vector3(0, 1, 0), -player.yaw)
        .multiply(quat).normalize(),
      yawOffset: 0,
      err: 0,
      lastPlayerYaw: player.yaw,
      stallTimer: 0
    },
    // Every new grab starts in window-wipe with the hand target
    // back on the centre ray, whatever the last hold did.
    clutchMode: CLUTCH_MODES[0], clutchEngaged: false,
    offsetLat: 0, offsetVert: 0,
    // "dragged" class only (physics/dragHold.js): off the floor yet, upright
    // servo ramp, being hoisted over a step, and recent hand heights.
    lifted: false, uprightBlend: 0, climbing: false,
    handHeights: [], liftBlend: 1,
    // This hand until released or passed across by a
    // switch gesture. handBlend eases 0 -> side so a
    // close grab drifts to that hip instead of
    // snapping sideways; a mid-carry pass leaves
    // handBlend put and it swings across from there.
    // A pair never drifts (handDrift), so its blend
    // is inert while paired.
    handSide: side, handBlend: 0,
    pairPartner: null, pairPrimary: true,
    pairCentreLocal: null,
    modeCueWakeUntil: 0,
    // Hand-target velocity (per frame, see
    // updateHeldTargetVelocity) feeding the joint
    // velocity-servo, plus its smoothed desired speed.
    prevTarget: null,
    targetVel: new THREE.Vector3(),
    pull: 0,   // how hard the hand pulls, 0..1, smoothed
    servoOmega: 0, servoHold: 0,
    // Gripped-tool state: servo strength ramps in
    // over the first beat so a head grab settles
    // into the fist instead of snapping; clutch
    // rotations accumulate here so the servo target
    // follows where the player turned the tool.
    gripBlend: 0,
    gripClutchQuat: new THREE.Quaternion(),
    // For the pocket (pocket.js): since when it is at
    // the hip, the last pull on it there, and until
    // when the pinch that brought it out does nothing.
    pocketClampSince: 0,
    pocketLastSpreadT: 0, pocketGuardUntil: 0,
    pocketDepthGuardUntil: 0,
    beyond: false,     // near enough to hang down outside the rail in a peek, not only above it (player/peek.js)
    eyesThen: eyesMark(), awayTurn: awayTurn(),   // as it was taken: only a door, hatch or drawer goes by them
    // Whoever brings things along the hand in a way of its own says so here (handOverHand.js, physics/handLead.js):
    led: null,         // the hand leads it, and it bends after the hand; what there is to it, the one that leads says
    atHip: 0,          // 0..1, how far to the hip it has been brought, in the hand
    reachTime: 0,      // s the figure's arm takes to get to it; 0: as for anything taken
    exact: false,      // the figure's hand is right on it, not before its own face
    outboard: false,   // carried out over the rail in a peek, and not back yet (player/peek.js)
    // { dir, strength } once this hand has thrown it: only for its shadow (player/figure/hands.js).
    thrown: null
  };
}
// Link two holds into a pair sharing one carry:
// depth/mode/offsets from the primary, samples
// and quaternions as shared references.
export function linkPair(primary, secondary, centreLocal) {
  primary.pairPartner = secondary;
  secondary.pairPartner = primary;
  primary.pairPrimary = true;
  secondary.pairPrimary = false;
  primary.pairCentreLocal = centreLocal.clone();
  secondary.pairCentreLocal = centreLocal.clone();
  syncPairFrom(primary);
}
export function grabProp(pick, mode, preferredSide) {
  var prop = pick.prop;
  // Already held stays held — no stealing, no
  // re-grip, no joining a second hand later.
  if (holdsForProp(prop).length) return null;
  if (prop.pocketedSide || prop === sittingOn()) return null;
  // Two-handed class (crate and fore hatch): both
  // hands or nothing. One hand busy — bucket,
  // wrench, anything — and the grab simply does
  // not happen; nothing is stolen or dropped.
  if (prop.twoHanded && anyHeld()) return null;
  var side = freeHandSide(preferredSide);
  if (side === null) return null;
  leadWithNearest(prop, pick.point);   // a floppy object is held by one of its pieces
  var body = prop.body;
  partsOf(prop).forEach(function (part) {
    part.body.wakeUp();
    part.body.setAngularDamping(prop.heldAngDamp || 0.9);
    part.body.setLinearDamping(prop.kind === "constrained" ? 0.05 : 0.1);
  });
  // A held free prop stops colliding with the player
  // capsule. A constrained lid never meets the capsule
  // in the solver, held or not (see the collision
  // groups), and its soft body push pauses while held —
  // the hand is the contact then. It still meets props
  // and the boat, so a crate on the hatch lid genuinely
  // holds it shut against both hands.
  if (prop.kind !== "constrained") {
    prop.colliders.forEach(function (c) { c.setCollisionGroups(heldCollisionGroups(prop)); });
    if (prop.rimCollider) {
      prop.rimCollider.setEnabled(false);
      prop.rimEnabled = false;
    }
  } else {
    // Explicit latch release on grab — for the hatch
    // that is the one two-handed grab — so the hand
    // pull that follows never fights the closed latch
    // or the sticky open detent. They re-engage only
    // when the item is left unheld near their limits.
    prop.latchEngaged = false;
    prop.openDetent = false;
    prop.latchGraceUntil = 0;
  }
  prop.releaseGrace = false;
  var t = body.translation();
  var quat = quatOf(body);
  var invQ = quat.clone().invert();
  var local = pick.point.clone()
    .sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(invQ);
  var by = prop.tuning.grabAt || prop.carryAt || tiedAt(prop);
  if (by) {
    local.copy(by);   // the lantern, or a bucket with water in it or a rope on it: by the handle, wherever it was tapped
  } else if (prop.tuning.rim) {
    // A wheel: by its rim, whichever part of it was tapped.
    var fromHub = Math.hypot(local.y, local.z);
    if (fromHub < 0.005) local.set(0, prop.tuning.rim, 0);
    else local.set(0, local.y * prop.tuning.rim / fromHub, local.z * prop.tuning.rim / fromHub);
  } else if (prop.grip) {
    // Gripped tool: the hand takes the handle, not
    // wherever the tap landed. A tap along the
    // handle keeps its spot; a tap on the jaw head
    // or the ring tail settles to the nearest end
    // of the grip zone, centred in the thickness.
    // Free props keep the exact tapped point.
    local.x = Math.max(prop.grip.zoneMin,
      Math.min(prop.grip.zoneMax, local.x));
    local.y = 0;
    local.z = Math.max(-prop.grip.across,
      Math.min(prop.grip.across, local.z));
  }
  // Natural grab distance: free props picked beyond max depth
  // start at their real grab distance and glide smoothly inward
  // to depthTarget (<= maxDepth), while throw samples anchor at
  // depthTarget so reel-in never counts as a pull-in windup.
  // Hinged fixtures clamp both straight to [0.55, 1.50].
  // A drawer's says how far out it is, not how far away (see config/drawers.js).
  var targetDepth = clampDepth(prop.kind === "constrained" && slides(prop) ?
    DRAWER_DEPTH.shut - jointAngle(prop) : pick.dist, prop);
  var initDepth = (prop.kind === "free" && isFinite(pick.dist)) ?
    Math.max(holdMinDepth(prop), pick.dist) : targetDepth;
  var hold = makeHold(prop, local, mode, side, initDepth, quat, targetDepth);
  hold.reach = pick.dist;
  if (prop.tuning.takenInPlace) {
    aimAtPoint(hold, local.clone().applyQuaternion(quat).add(new THREE.Vector3(t.x, t.y, t.z)));
  }
  handState.hands[side] = hold;
  handState.activeHand = side;   // the hand that just grabbed is active
  prop.sleepTimer = 0;
  if (prop.twoHanded) {
    // The other hand takes the mirrored grip, by
    // the item's pairGrip spec. Crate ("point"):
    // opposite across its centre at the same
    // height, widened to a real two-hand span when
    // the tap landed near the middle; pair centre
    // is the crate's centre at grip height. Hatch
    // ("centreline"): mirrored across the lid's
    // centreline at the same height and hinge
    // distance — tap the handle and the second
    // hand lands on the handle's other side —
    // widened to minHalfSpan when the tap lands
    // near the middle, so a centre tap still gets
    // two distinct grips; pair centre is the
    // midpoint of the two grips.
    var mirror, centreLocal;
    if (prop.pairGrip && prop.pairGrip.mirror === "centreline") {
      var minHalf = prop.pairGrip.minHalfSpan || 0.26;
      mirror = new THREE.Vector3(-local.x, local.y, local.z);
      if (Math.abs(mirror.x) < minHalf) {
        mirror.x = local.x > 0 ? -minHalf : minHalf;
      }
      centreLocal = local.clone().add(mirror)
        .multiplyScalar(0.5);
    } else {
      mirror = new THREE.Vector3(-local.x, local.y, -local.z);
      var span = Math.hypot(local.x, local.z);
      if (span < 0.16) {
        if (span > 0.02) {
          var widen = 0.16 / span;
          mirror.x = Math.max(-0.29, Math.min(0.29, mirror.x * widen));
          mirror.z = Math.max(-0.29, Math.min(0.29, mirror.z * widen));
        } else {
          mirror.set(-0.26, local.y, 0);
        }
      }
      centreLocal = new THREE.Vector3(0, local.y, 0);
    }
    var centreWorld = centreLocal.clone().applyQuaternion(quat)
      .add(new THREE.Vector3(t.x, t.y, t.z));
    var centreDist = eyePos().distanceTo(centreWorld);
    var pairTarget = clampDepth(centreDist, prop);
    hold.depth = prop.kind === "free" ?
      Math.max(holdMinDepth(prop), centreDist) : pairTarget;
    hold.depthTarget = pairTarget;
    hold.depthSamples = [{ t: performance.now(),
      d: pairTarget, src: "grab" }];
    var second = makeHold(prop, mirror, mode, -side,
      hold.depth, quat, hold.depthTarget);
    handState.hands[-side] = second;
    linkPair(hold, second, centreLocal);
  }
  return hold;
}
// Release one hold — or, with releasePair, both
// holds of a two-handed item together. Explicit
// releases (double-tap the item, throw) always
// take the pair, and so does a grip-break:
// double-tapping the crate or hatch drops it from
// both hands, throwing throws with both, and
// either hand slipping lets go outright — neither
// can be carried one-handed.
export function releaseGrab(throwing, hold, releasePair) {
  hold = hold || activeHeld();
  if (!hold || handState.hands[hold.handSide] !== hold) return;
  // Still sliding out of the pocket: physics has
  // not resumed yet, so there is nothing to drop.
  // (respawnProp clears the animation first.)
  if (!backInHand(hold, true)) return;
  var prop = hold.prop;
  var releasing = [hold];
  if (hold.pairPartner &&
      (releasePair || prop.twoHanded)) {
    releasing.push(hold.pairPartner);
  }
  // Velocity is kept as-is, subject only to per-object
  // sanity caps: a plain release drops or throws with
  // whatever motion the prop already has, never a
  // solver-breaking fling from a snagged swing. Only the
  // gesture throw below shapes it further, after release.
  var tuning = prop.tuning || {};
  var linCap = tuning.releaseLinCap || 11.5;
  var angCap = tuning.releaseAngCap || 12;
  partsOf(prop).forEach(function (part) {
    var body = part.body;
    var lv = body.linvel(), linSpeed = Math.hypot(lv.x, lv.y, lv.z);
    if (linSpeed > linCap) {
      body.setLinvel({ x: lv.x * linCap / linSpeed,
        y: lv.y * linCap / linSpeed,
        z: lv.z * linCap / linSpeed }, true);
    }
    var av = body.angvel(), angSpeed = Math.hypot(av.x, av.y, av.z);
    if (angSpeed > angCap) {
      body.setAngvel({ x: av.x * angCap / angSpeed,
        y: av.y * angCap / angSpeed,
        z: av.z * angCap / angSpeed }, true);
    }
    body.resetForces(false);
    body.resetTorques(false);
    body.setAngularDamping(prop.restAngDamp);
    body.setLinearDamping(prop.restLinDamp);
  });
  leadWithMiddle(prop);
  if (prop.kind === "constrained") {
    prop.colliders.forEach(function (c) {
      c.setCollisionGroups(restCollisionGroups(prop));
    });
    // A throw keeps the brief latch grace so the
    // impulse is not taxed by the detent it just
    // escaped.
    if (throwing) {
      prop.latchGraceUntil = performance.now() + 700;
    } else if (prop.latch) {
      // Left near a limit, it clicks in immediately;
      // left mid-swing, the state machine decides as
      // it arrives. No auto-close from wide open.
      var theta = jointAngle(prop);
      if (theta < prop.latch.autoAngle) prop.latchEngaged = true;
      if (theta > prop.joint.limits[1] - openBand(prop)) {
        prop.openDetent = true;
      }
    }
  } else {
    // Collision grace: a released free prop does not
    // collide with the player capsule until it is fully
    // outside it (stepPhysics checks every frame), so
    // dropping or throwing at your own chest never pops
    // it out of the capsule. It still meets the boat
    // and other props throughout.
    prop.colliders.forEach(function (c) {
      c.setCollisionGroups(heldCollisionGroups(prop));
    });
    if (prop.rimCollider) {
      prop.rimCollider.setEnabled(true);
      prop.rimEnabled = true;
    }
    prop.releaseGrace = true;
    prop.noPlayerUntil = 0;
  }
  releasing.forEach(function (rel) {
    if (handState.hands[rel.handSide] === rel) handState.hands[rel.handSide] = null;
    rel.pairPartner = null;
    rel.pairCentreLocal = null;
    // A pair-tap sequence built around a released
    // hold is void.
    if (inputState.pairTapCandidate && inputState.pairTapCandidate.heldRef === rel) {
      dropPairTapCandidate();
    }
    if (inputState.pairTapSeq && inputState.pairTapSeq.heldRef === rel) {
      inputState.pairTapSeq = null;
    }
  });
  if (!handState.hands[handState.activeHand] && anyHeld()) {
    // Controls pass to the hand still holding, so
    // pinch/clutch keep working on what remains.
    handState.activeHand = handState.hands[-1] ? -1 : 1;
  }
}


export function inOblong(ndcX, ndcY) {
  var ex = ndcX / OBLONG_RX, ey = ndcY / OBLONG_RY;
  return ex * ex + ey * ey <= 1;
}
export function oblongPick(ndcX, ndcY, excludeHeld) {
  if (!inOblong(ndcX, ndcY)) return null;
  var best = null, bestScore = Infinity;
  for (var gx = -OBLONG_RX; gx <= OBLONG_RX; gx += 0.055) {
    for (var gy = -OBLONG_RY; gy <= OBLONG_RY; gy += 0.07) {
      if (!inOblong(gx, gy)) continue;
      var pick = pickProp(gx, gy);
      if (!pick) continue;
      // The oblong reaches for a NEW grab: an item
      // already in a hand is never its target, so
      // tapping empty space beside a held bucket
      // reaches past it instead of re-gripping it.
      if (excludeHeld && holdForProp(pick.prop)) continue;
      // A two-handed crate/hatch is never an
      // oblong target while a hand is busy:
      // reaching past it for something else is
      // fine, grabbing it one-handed is not.
      if (pick.prop.twoHanded && anyHeld()) continue;
      // Nearest point on the thing to the tap, in
      // oblong-normalised screen distance.
      var sx = (gx - ndcX) / OBLONG_RX;
      var sy = (gy - ndcY) / OBLONG_RY;
      var score = sx * sx + sy * sy;
      if (score < bestScore) { bestScore = score; best = pick; }
    }
  }
  return best;
}
// Shared tap picking: exact ray first, then the small
// forgiving ring (nearest ring hit to the tap wins, so
// a fingertip off an edge still reads as that edge).
// Returns {pick, exact} or null. The oblong is NOT
// part of this: it is a grab-only reach (below), never
// a way to release or cycle an item you did not tap.
export function pickAtTap(ndcX, ndcY, ringPx) {
  var pick = pickProp(ndcX, ndcY);
  if (pick) return { pick: pick, exact: true };
  ringPx = ringPx || 24;
  var dx = ringPx / (window.innerWidth / 2),
      dy = ringPx / (window.innerHeight / 2);
  var offsets = [[dx, 0], [-dx, 0], [0, dy], [0, -dy],
                 [dx * 0.7, dy * 0.7], [-dx * 0.7, dy * 0.7],
                 [dx * 0.7, -dy * 0.7], [-dx * 0.7, -dy * 0.7]];
  var best = null, bestScore = Infinity;
  for (var i = 0; i < offsets.length; i++) {
    var near = pickProp(ndcX + offsets[i][0], ndcY + offsets[i][1]);
    if (!near) continue;
    var score = offsets[i][0] * offsets[i][0] +
                offsets[i][1] * offsets[i][1];
    if (score < bestScore) { bestScore = score; best = near; }
  }
  return best ? { pick: best, exact: false } : null;
}
var _ray = new THREE.Ray(), _into = new THREE.Matrix4(), _near = new THREE.Vector3(), _spot = new THREE.Vector3();
/** Where on `prop` is nearest to the tap, seen on the screen: { px, x, y } in screen px and NDC. */
function nearestSeen(prop, ndcX, ndcY) {
  var half = prop.tuning.pushHalf || { x: 0.05, y: 0.05, z: 0.05 };
  raycaster.setFromCamera({ x: ndcX, y: ndcY }, sceneState.camera);
  prop.group.updateMatrixWorld();
  _ray.copy(raycaster.ray).applyMatrix4(_into.copy(prop.group.matrixWorld).invert());
  _near.set(0, 0, 0);
  for (var i = 0; i < 6; i++) {   // to and fro between the ray and its box, ever closer
    _ray.closestPointToPoint(_near, _spot);
    _near.set(Math.max(-half.x, Math.min(half.x, _spot.x)), Math.max(-half.y, Math.min(half.y, _spot.y)),
      Math.max(-half.z, Math.min(half.z, _spot.z)));
  }
  _near.multiplyScalar(0.9).applyMatrix4(prop.group.matrixWorld).project(sceneState.camera);
  return { x: _near.x, y: _near.y,
    px: Math.hypot((_near.x - ndcX) * window.innerWidth / 2, (_near.y - ndcY) * window.innerHeight / 2) };
}
/** Picking things up comes before taking the drawer they lie in: given a pick of an open drawer, the
 * thing in it nearest the tap, if a finger could have meant it; else the pick itself. Its front, and
 * a drawer that is held already, stay the drawer's unless the tap all but touches the thing. */
export function itemFirst(pick, ndcX, ndcY, mode) {
  if (!pick || pick.prop.kind !== "constrained" || !slides(pick.prop) || !freeHandSide(handState.activeHand)) return pick;
  var drawer = pick.prop.group, reach = ITEM_FIRST[mode], best = null;
  drawer.updateMatrixWorld();
  var onFront = drawer.worldToLocal(_spot.copy(pick.point)).x < DRAWER.front / 2 + 0.001;
  var most = onFront || holdForProp(pick.prop) ? reach.front : reach.inside;
  if (!most) return pick;
  worldState.props.forEach(function (prop) {
    if (!prop.body || prop.pocketedSide || holdForProp(prop) || prop.twoHanded) return;
    var at = drawer.worldToLocal(_spot.copy(prop.group.position));
    if (at.x < 0 || at.x > DRAWER.depth + DRAWER.front || Math.abs(at.y) > DRAWER.height || Math.abs(at.z) > DRAWER.width / 2) return;
    var near = nearestSeen(prop, ndcX, ndcY);
    if (near.px > most) return;
    var seen = pickProp(near.x, near.y);   // not what the front hides
    if (seen && seen.prop === prop) { most = near.px; best = seen; }
  });
  return best || pick;
}
export function tryGrabAt(ndcX, ndcY, mode, forgiving, tapClientX) {
  if (performance.now() < handState.grabCooldownUntil) return false;
  if (!freeHandSide(handState.activeHand)) return false;   // both full
  var found = forgiving ? pickAtTap(ndcX, ndcY) : null;
  var pick = found ? found.pick : pickProp(ndcX, ndcY);
  // A held item is never a grab target: no steal, no
  // re-grip. (Double-tapping it releases it instead —
  // that path reads the tap itself, in handleDoubleTap.)
  pick = itemFirst(pick, ndcX, ndcY, forgiving ? "touch" : "desktop");
  if (pick && holdForProp(pick.prop)) pick = null;
  if (!pick && forgiving) pick = oblongPick(ndcX, ndcY, true);
  if (!pick) return false;
  // Hand choice: with both hands free the tap side
  // chooses and centre keeps the previous hand; with
  // one hand free that hand takes it whatever side
  // was tapped (freeHandSide inside grabProp). Desktop
  // centre grabs pass no tap x and prefer whatever
  // Q/E last selected.
  var preferred = handState.activeHand;
  if (tapClientX != null) {
    var side = handSideForTapX(tapClientX);
    if (side !== 0) preferred = side;
  }
  return !!grabProp(pick, mode, preferred);
}

