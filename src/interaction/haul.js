/**
 * @module interaction/haul
 * Hauling, as far as it differs from paying out (docs/rope-design.md): a full pull brings the rope to the hip, and the free hand takes the next piece and
 * holds it up as anything else, until the player pulls with it. The rest is in `handOverHand.js`, which also says what each of these is asked.
 *
 * On the hold: `seen`, `chosen` (ms), taken by hand in the middle of a haul.
 */

import { GRAB_REACH } from "../config/interaction.js";
import { HAUL, OVER_HAND } from "../config/handOverHand.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { eyePos } from "../player/eyes.js";
import { clampDepth, holdMinDepth } from "./holds.js";
import { releaseGrab } from "./grab.js";
import { arriving, hasTurned, letTakenGo, otherOn, pieceOn, piecesFrom, settleWay, wayAhead } from "./ropeInHands.js";

function atHip(hold) { return hold.depthTarget <= holdMinDepth(hold.prop) + 0.001; }
/** Out in front. From there a full pull of its own brings it in. */
function sendOut(hold) {
  hold.reachTime = OVER_HAND.reach;
  hold.depthTarget = clampDepth(HAUL.out, hold.prop);
  hold.depthSamples = [{ t: performance.now(), d: hold.depthTarget, src: "grab" }];
}
/** While it goes on, the player may turn round to what lies there, or take hold on the other side by hand. */
function mindWay(hold, now) {
  var haul = handState.overHand, other = otherOn(hold), fresh = !hold.seen;
  hold.seen = true;
  if (haul.faced === null) return;
  if (fresh && !hold.reachTime && other) {
    settleWay(Math.sign(piecesFrom(other, hold)) || haul.way);
    hold.chosen = now;
  } else if (handState.activeHand === hold.handSide) {
    // A walk is as good as a turn: it may lead to where the rope lies ahead without one. At the end of the rope it only matters where that lies.
    var turned = hasTurned(), walked = Math.hypot(player.x - haul.stood.x, player.z - haul.stood.z) > OVER_HAND.walked;
    var way = turned || walked || !pieceOn(hold, haul.way) ? wayAhead(hold, turned ? OVER_HAND.before : OVER_HAND.ahead, turned ? 0 : OVER_HAND.lead) : 0;
    if (way && way !== haul.way) { settleWay(way); letTakenGo(hold, "haul"); }   // and it takes the one on that side
  }
  // Pulling with what was taken by hand is the next pull: the hand at the hip has done its part.
  if (hold.chosen && hold.pulled && other && other.led && other.led.full && now > hold.chosen + OVER_HAND.reach * 1000) {
    hold.chosen = 0;
    releaseGrab(false, other);
  }
}

export var HAULING = {
  name: "haul", sign: -1,
  way: function (hold) { return wayAhead(hold, OVER_HAND.ahead, 0); },
  mind: mindWay,
  arrived: atHip,
  keeps: function (hold, to) { return to <= holdMinDepth(hold.prop) + OVER_HAND.away; },
  begin: function (hold) { hold.pulled = true; },
  leave: function () {},
  // A hand that is not at the hip yet, rope and all, goes on with its own pull.
  notYet: function (hold, other) { return !hold.led || !hold.led.full ? "small" : arriving(other, performance.now()) ? "arriving" : ""; },
  ask: function () {},
  wants: function (hold) { return hold.pulled && hold.led && hold.led.in > HAUL.nearly && atHip(hold); },
  none: function () { return "end"; },
  along: function () { return 0; },
  waitsAt: function (then) { return clampDepth(HAUL.out, then.prop); },
  took: sendOut,
  own: function (hold) { sendOut(hold); hold.leads = true; },
  lost: function (hold) { return eyePos().distanceTo(hold.prop.body.translation()) > GRAB_REACH + HAUL.slack; },
  wait: function () {}
};
