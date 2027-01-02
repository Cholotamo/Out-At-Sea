/**
 * @module interaction/handOverHand
 * Hauling and paying out, hand over hand, for anything in pieces with `tuning.hauled` (docs/rope-design.md). One rule for both: a gesture takes the rope all
 * the way, to the hip or to a straight arm; the free hand takes the next piece and waits; the next gesture is that hand's, and the other lets go. Sent
 * back, what was taken by itself is let go. It takes both hands. Nothing else in the game knows of it: it hears `sent`, `updateHandOverHand()` runs
 * once per frame, and the rest goes by what is on the hold.
 *
 * Where the two differ is in `haul.js` and `payout.js`, a job each: `sign`, which way the hand's depth goes; `way()`, to which end, 1, -1 or 0: neither;
 * `mind()`, once per frame, whether they turned to the other side; `arrived()`, all the way there; `keeps()`, sent there what the other hand
 * took stays; `waitsAt()`, the depth at which a free hand that took the next piece would wait; `begin()` and `leave()`, the player goes that way, or back from there; `notYet()`, why the hands do not change, or ""; `ask()`, there was no other
 * hand to change to; `wants()`, time for the free hand to take the next piece; `along()`, where on it, and `none()`, why there is none; `took()`, it has; `own()`, the player
 * uses that hand now; `lost()`, it has to let go; `wait()`, where it is meanwhile.
 *
 * On the hold: `taken`, null or { by: the job, at: ms }, that hand took it by itself and the player has not used it yet; `offered`, for which job the other
 * hand has had its chance at the next piece; `sent`, { sign, at: ms }, which way the player last sent it; `arrivedIn`, for each job the gesture in which it last was not there yet. For the rest of the game, which knows them from
 * `grab.js`: `atHip`, `reachTime`, `exact`. `handState.overHand` is described in `state/hands.js`.
 */

import { GRAB_REACH } from "../config/interaction.js";
import { OVER_HAND } from "../config/handOverHand.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import { listen } from "../state/events.js";
import { endLeads, hipShare } from "../physics/handLead.js";
import { pointOn } from "../physics/pieces.js";
import { eyePos } from "../player/eyes.js";
import { clampDepth } from "./holds.js";
import { gestureOf } from "./gestures.js";
import { grabProp, releaseGrab } from "./grab.js";
import { HAULING } from "./haul.js";
import { PAYING_OUT } from "./payout.js";
import { easeOff, goesTo, hasRoom, letTakenGo, note, otherOn, pieceOn, ropeHolds, settleWay } from "./ropeInHands.js";

var JOBS = [HAULING, PAYING_OUT];

/* ----- The player sends the hand to another depth ----- */

listen("sent", function (ask) {
  var hold = ask.hold, row = handState.overHand;
  if (!hold.prop.tuning.hauled || ask.used) return;
  hold.arrivedIn = hold.arrivedIn || {};
  // Taut, a tied rope has come to its end: the hand stops there, and all that would send it further does nothing.
  var can = goesTo(hold, ask.to);
  if (can !== ask.to) {
    if (can === hold.depthTarget) { ask.used = true; gestureOf(ask.source, ask.now); note(ask.to < can ? "haul" : "payout", "taut"); return; }
    ask.to = can;
  }
  hold.sent = { sign: Math.sign(ask.to - hold.depthTarget), at: ask.now };
  var turn = gestureOf(ask.source, ask.now), by = ask.to - hold.depthTarget;
  if (row.turn !== turn) { row.turn = turn; row.past = 0; }
  if (JOBS.some(function (job) { return usesUp(job, hold, ask.to, by * job.sign, turn, ask.now); })) ask.used = true;
});
/** `by`: m further that way, less than 0 back. True if it is not for that hand any more: a new gesture, with it there already, is the next hand's. */
function usesUp(job, hold, to, by, turn, now) {
  var row = handState.overHand;
  if (!job.keeps(hold, to)) { letTakenGo(hold, job.name); if (by <= 0) job.leave(hold); }
  if (by > 0) {
    job.begin(hold, now);
    if (!row.way) settleWay(job.way(hold));
    row.stood = { x: player.x, z: player.z };
  }
  if (!job.arrived(hold)) {
    hold.arrivedIn[job.name] = turn;
    if (by > 0) note(job.name, "goes");
    return false;
  }
  if (by <= 0) { row.past = 0; return false; }
  if (hold.arrivedIn[job.name] === turn) { note(job.name, "done"); return false; }
  row.past += by;
  if (row.past > OVER_HAND.away) changeHands(job, hold, turn, now); else note(job.name, "small");
  return true;
}
/** That hand lets go and the other goes on, with the rest of this gesture and what there has been of it; or the other takes hold, if it has not yet. */
function changeHands(job, hold, turn, now) {
  var other = otherOn(hold), why = job.notYet(hold, other, now) || (other && (other.prop.tiedTo || !hasRoom(other, other.depthTarget, job.sign)) ? "taut" : "");
  note(job.name, why || (other ? "changes" : "asks"));
  if (why) return;
  if (!other) { if (hold.offered === job.name) hold.offered = null; job.ask(hold, turn); return; }
  releaseGrab(false, hold);
  job.own(other);
  other.taken = null;
  handState.activeHand = other.handSide;
  other.pulled = true;
  other.arrivedIn = { haul: turn, payout: turn };
  if (turn && turn === inputState.twoTouch) turn.holdRef = other;
  other.depthTarget = clampDepth(goesTo(other, other.depthTarget + job.sign * handState.overHand.past), other.prop);
  other.sent = { sign: job.sign, at: now };
  job.begin(other, now);
}

/* ----- The other hand, once per frame ----- */

export function updateHandOverHand(now) {
  var row = handState.overHand;
  endLeads();
  if (!ropeHolds().length) { row.way = 0; row.faced = row.stood = null; }
  JOBS.forEach(function (job) {
    eachHeld(function (hold) { job.mind(hold, now); });
    eachHeld(function (hold) { secondHand(job, hold, now); });
  });
  ropeHolds().forEach(function (hold) { easeOff(hold, now, 1 / 60); hold.atHip = hipShare(hold); });
}
function eachHeld(then) { ropeHolds().forEach(function (hold) { if (handState.hands[hold.handSide] === hold) then(hold); }); }
function secondHand(job, hold, now) {
  var other = otherOn(hold), active = handState.activeHand === hold.handSide;
  if (hold.taken && hold.taken.by === job.name) {
    if (!other || active) { job.own(hold); hold.taken = null; }
    else if (job.lost(hold, other, now)) letTakenGo(other, job.name);
    else job.wait(hold, other, now);
  } else if (active && hold.offered !== job.name && job.wants(hold, now)) {
    if (!handState.hands[-hold.handSide] && !handState.pocketAnims[-hold.handSide]) takeNext(job, hold, now);
    else if (!other) note(job.name, "busy");
  }
}
/** The free hand takes the next piece where it is, if it can be reached. Never an end that is tied: that is for the player to take, as a pull on it unties it. */
function takeNext(job, hold, now) {
  var next = pieceOn(hold, -job.sign * handState.overHand.way);
  if (!next || next.tiedTo) { note(job.name, next ? "end" : job.none(hold)); return; }
  var point = pointOn(next, job.along(hold)), dist = eyePos().distanceTo(point);
  if (dist > GRAB_REACH) { note(job.name, "far"); return; }
  // Tied, and it could go no further with that piece than the hand that has the rope now.
  var then = Object.create(hold), side = -hold.handSide;
  then.prop = next; then.handSide = then.handBlend = side; then.led = null; then.taken = { by: job.name, at: now };
  if (!hasRoom(then, job.waitsAt(then, hold, now), job.sign)) { note(job.name, "taut"); return; }
  var took = grabProp({ prop: next, point: point, dist: dist }, hold.mode, -hold.handSide);
  if (!took) return;
  note(job.name, "takes");
  took.taken = { by: job.name, at: now };
  took.reachTime = OVER_HAND.reach;
  job.took(took, hold, now);
  hold.offered = job.name;
  handState.activeHand = hold.handSide;
}
