/**
 * @module player/figure/capHand
 * An empty hand of the player's figure on the rail's cap in a peek (docs/peek-design.md): where it rests, how it steps
 * along, when its arm goes over the outer edge, and where its elbow lies then. `s` is a place along the rail.
 */

import { THREE } from "../../lib/three.js";
import { PLAYER_FIGURE as P } from "../../config/figure.js";
import { PEEK as C } from "../../config/peek.js";
import { boatState } from "../../state/boat.js";
import { player } from "../../state/player.js";
import { bulwarkAt, bulwarkRound, CAP_HALF, insideBulwark, railTopNear } from "../../world/hull.js";
import { boatLocalToWorldPoint, boatWorldToLocalPoint } from "../../physics/boatPhysics.js";
import { changed } from "./hands.js";
import { outOfTrunk, possibleElbow } from "./joints.js";
import { bend, FOREARM, UPPER_ARM } from "./limbs.js";
import { smooth } from "./steps.js";
import { keepOutOfWalls } from "./walls.js";

var V = THREE.Vector3;
var UP = new V(0, 1, 0);
var _p = new V(), _v = new V();

/** How far aside it looks along the rail: -1 left .. 1 right. */
function lookAside() {
  var yaw = player.yaw - boatState.yaw, rail = player.peek.rail;
  return Math.sin(yaw) * rail.z - Math.cos(yaw) * rail.x;
}
/** Whether the arm on this side hangs over the outer edge: leaning right out and looking the other way. `was`: it does already. */
function capOver(side, was) {
  var k = player.peek;
  return k.by > (was ? 0.7 : 0.85) && k.rail.high < 0.5 && -side * lookAside() > (was ? C.overFrom / 2 : C.overFrom);
}
/** Where along the rail (its `s`) an empty hand of the figure belongs on the cap, or null when it does not rest.
 * Of the same place counted once more round, the one nearest `near`. `over`: see capOver. */
function capRest(side, near, over) {
  var k = player.peek, round = bulwarkRound();
  if (k.by < C.restFrom) return null;
  // Clear of the middle of the body, to that side of the way it faces the sea; wider, further out. Looking
  // aside, the one on that side reaches along on the cap, and the other, over the edge, grabs along that way too.
  var s = k.rail.s + side * (over ? C.overAlong
    : C.restAside + C.restWider * k.by * (1 - k.rail.high) + C.restAlong * Math.max(0, side * lookAside()));
  return s + Math.round((near - s) / round) * round;
}
/** That place on the cap in the world: the further out the body leans, the nearer its outer edge. `over` 0..1: round
 * that edge, against the outside of it. */
function capPoint(s, over) {
  var k = player.peek, at = bulwarkAt(s), out = (CAP_HALF - C.restEdge) * k.by * (1 - k.rail.high), u = over || 0, h = smooth(u);
  out += (CAP_HALF + C.overOut - out) * h + C.overRound * Math.sin(Math.PI * u);
  return boatLocalToWorldPoint({ x: at.x + at.nx * out, y: at.top + 0.03 - C.overDown * h + C.overRound / 2 * Math.sin(Math.PI * u), z: at.z + at.nz * out });
}
/** How high the elbow of a hand on the cap must be, from the feet: over the cap, and past its outer edge ever lower. */
function capUnder(at) {
  var feet = boatLocalToWorldPoint({ x: player.x, y: player.feetY, z: player.z }), p = boatWorldToLocalPoint(at.clone().add(feet));
  var past = -CAP_HALF - insideBulwark(p.x, p.z);
  return at.y + railTopNear(p.x, p.z) + C.elbowOver - p.y - 2 * Math.max(0, past);
}
/** Which way that elbow would rather point, seen facing the rail: inboard, a little outwards, and down onto the cap. */
function capElbow(out, side) { return out.set(C.elbow.aside * side, C.elbow.up, C.elbow.back); }
/** Where the player is along the way the rail runs, m. */
function alongRail() { return player.z * player.peek.rail.x - player.x * player.peek.rail.z; }
/** A hand's place `s` on the cap, brought back towards the body until `far(s)` says it is near enough. */
function capWithin(s, far) {
  if (!far(s)) return s;
  var round = bulwarkRound(), near = player.peek.rail.s;
  near += Math.round((s - near) / round) * round;
  if (far(near)) return s;   // still on its way there
  for (var n = 0; n < 6; n++) { var mid = (s + near) / 2; if (far(mid)) s = mid; else near = mid; }
  return near;
}

/** Peeking, an empty hand rests on the rail's cap; a full one never does. Along the rail the hands
 * go one after the other, each staying where it is in between. */
export function restOnCap(hands, hand, feet, dt) {
  var cap = hand.cap, was = !!cap && cap.over;
  // Over the edge and back it goes in one move with a step along, without waiting for the other hand.
  var over = cap && cap.t >= 0 ? was : capOver(hand.side, was);
  var want = hand.hold ? null : capRest(hand.side, cap ? cap.s : 0, over);
  if (want === null) {
    if (cap) { if (!hand.hold) changed(hand); hand.cap = null; }
    return;
  }
  // Where the arm really reaches.
  want = capWithin(want, function (s) { return capPoint(s, over ? 1 : 0).sub(feet).distanceTo(hand.shoulder) > C.restReach; });
  if (!cap) { changed(hand); cap = hand.cap = { s: want, want: want, walked: alongRail(), over: false, hang: 0, speed: 0, from: 0, t: -1, time: C.handTime }; }
  // How fast the body goes along the rail; a hand lands ahead by that. A turn of the head is no reason to.
  var walked = alongRail();
  if (dt > 0) cap.speed += (Math.max(-3, Math.min(3, (walked - cap.walked) / dt)) - cap.speed) * (1 - Math.exp(-dt * 12));
  cap.walked = walked;
  cap.want = want; cap.over = over;
  cap.hang = Math.max(0, Math.min(1, cap.hang + (over ? dt : -dt) / C.overTime));
  var up = 0;
  if (cap.t < 0) {
    var off = Math.abs(want - cap.s), other = hands.all[hand.side > 0 ? 1 : 0].cap;
    // The one further off goes first.
    if (over !== was || off > C.handOff && !(other && (other.t >= 0 || Math.abs(other.want - other.s) > off + 0.02))) {
      cap.t = 0; cap.from = cap.s;
      cap.time = C.handTime * (1 + C.handLong * Math.max(0, off - 0.2));
    }
  }
  if (cap.t >= 0) {
    cap.t += dt / cap.time;
    var ahead = Math.max(-C.handOff, Math.min(C.handOff, cap.speed * C.handTime * 0.6)), u = Math.min(1, cap.t);
    cap.s = cap.from + (want + ahead - cap.from) * smooth(u);
    up = C.handLift * Math.sin(Math.PI * u);
    if (u >= 1) cap.t = -1;
  }
  hand.grip = (hand.grip || new V()).copy(capPoint(cap.s, cap.hang)).sub(feet);
  hand.grip.y += up;
}

/**
 * The elbow of an arm whose hand holds the cap. Its angles come first and the bones stretch to fit. Planted on
 * top, it bends towards `ease`, over the cap and inboard of the hand (`sea`: the way out). With the arm over the
 * edge, `hang` 0..1, it is down outside, under its own shoulder, the inner arm against the ship; on its way there
 * it swings round to its side (`aside`) and up, not through the body.
 */
function settleElbow(e, shoulder, hand, ease, sea, aside, hang, onto, dt) {
  var line = hand.clone().sub(shoulder), d = line.length(), firm = smooth(d / C.elbowFirm);
  var bend = ease.clone().addScaledVector(line, -firm * ease.dot(line) / Math.max(1e-4, d * d)).normalize();
  var to = shoulder.clone().addScaledVector(line, 0.5).addScaledVector(bend, Math.sqrt(Math.max(0.004, UPPER_ARM * FOREARM - d * d / 4)));
  to.addScaledVector(sea, Math.min(0, _p.copy(hand).sub(to).dot(sea) - C.elbowInside));
  if (hang) {
    var down = shoulder.clone().addScaledVector(aside, C.overAside);
    down.addScaledVector(sea, player.peek.rail.outer + C.overElbow - down.dot(sea)).y = player.peek.rail.top - C.overHang;
    to.lerp(down, hang).addScaledVector(aside, C.overRound * Math.sin(Math.PI * hang)).y += 0.12 * Math.sin(Math.PI * hang);
  }
  e.lerp(to, 1 - Math.exp(-dt * C.elbowEase));
  keepOutOfWalls(e);
  // Up onto the cap no sooner than the hand is.
  e.y += Math.max(0, capUnder(e) - e.y) * onto * smooth(1 - (capUnder(hand) - C.elbowOver - hand.y) / 0.15);
}

/** That arm, once its hand is placed (`hand.at`), from `socket` (joints.js). `square`: the way the chest faces the rail. */
export function poseCapArm(hand, upper, fore, socket, square, dt) {
  var shoulder = socket.at, chestTurn = socket.chest.turn, sea = new V(0, 0, -1).applyAxisAngle(UP, square), aside = new V(hand.side, 0, 0).applyAxisAngle(UP, square);
  var wish = capElbow(new V(), hand.side).applyAxisAngle(UP, square).normalize(), hang = smooth(hand.cap.hang);
  hand.pole.applyQuaternion(chestTurn).lerp(wish, 1 - Math.exp(-dt * P.elbowRate * 4)).applyQuaternion(chestTurn.clone().invert());
  settleElbow(hand.elbow, shoulder, hand.at, wish, sea, aside, hang, smooth(hand.t / P.ontoCap), dt);
  // On top, palm down whichever way the arm lies: the thumb towards the other hand, ahead on an arm out to its
  // side. Over the edge, palm against the ship: the thumb up.
  var thumb = new V().crossVectors(UP, _v.copy(hand.at).sub(hand.elbow).normalize()).multiplyScalar(hand.side)
    .addScaledVector(aside, -0.3).lerp(UP, hang);
  possibleElbow(hand.elbow, P.elbowSpin * dt, socket, hand.at, P.rollPlanted * smooth(player.peek.by * 2 - 1));
  outOfTrunk(hand.elbow, socket);
  bend(upper, fore, shoulder, hand.elbow, hand.at, UPPER_ARM, FOREARM, wish.negate(), thumb);
  hand.capped = true;
}
