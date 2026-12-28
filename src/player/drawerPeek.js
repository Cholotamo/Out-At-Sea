/**
 * @module player/drawerPeek
 * Peeking into an open drawer (docs/peek-design.md): looking into one that is pulled right out, from close by,
 * the eyes go over it and down, so that nothing lies hidden behind its front. The torso bends, the feet stay.
 *
 * `player.peek.drawer` holds where the eyes are from upright (boat-local `x`, `y`, `z`), `by` (0..1) how much of a full
 * peek that is, `tip` how far the figure bends, `rail` which way (named as in a peek over the rail), `into` the drawer
 * looked into, or null, and `full` where the eyes would go for it.
 */

import { EYE } from "../config/boat.js";
import { CABIN_FLOOR_Y } from "../config/cabin.js";
import { DRAWER, DRAWER_NAMES, DRAWER_TRAVEL, drawerAt } from "../config/drawers.js";
import { DRAWERS } from "../config/furniture.js";
import { DRAWER_PEEK as P } from "../config/peek.js";
import { boatState } from "../state/boat.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { jointAngle } from "../physics/jointForces.js";
import { sittingOn } from "./sit.js";
import { neckAboard, neckNow, neckSwing } from "./neck.js";
import { isDragged } from "../physics/dragHold.js";
import { holdList } from "../interaction/handHelpers.js";

/** Holding a door or drawer, dragging the chair or carrying something in both hands, it stays upright. */
function handsForbid() {
  return !!sittingOn() || holdList().some(function (hold) { return hold.prop.kind === "constrained" || hold.pairPartner || isDragged(hold); });
}

/** The drawer whose mouth the middle of the view goes through, from eyes at `eye`: its row, or -1. An upper one hides those below. */
function rowSeen(eye, slack) {
  var yaw = player.yaw - boatState.yaw, cp = Math.cos(player.pitch), dy = Math.sin(player.pitch);
  if (dy > -0.05) return -1;
  for (var row = DRAWER_NAMES.length - 1; row >= 0; row--) {
    var at = drawerAt(row), out = openBy(row);
    if (out < 0.03) continue;
    var t = (at.y + DRAWER.height / 2 - eye.y) / dy;
    var x = eye.x - Math.sin(yaw) * cp * t, z = eye.z - Math.cos(yaw) * cp * t;
    if (t > 0 && x > at.x - out - slack && x < DRAWERS.x0 + 0.02 + slack && Math.abs(z - at.z) < DRAWER.width / 2 + slack) return row;
  }
  return -1;
}
function openBy(row) {
  var item = worldState.constrainedInteractables.find(function (c) { return c.name === DRAWER_NAMES[row]; });
  return item && item.body ? jointAngle(item) : 0;
}

/** The row to peek into now, or -1. Once in it, looking about in it from where the eyes are keeps it. */
function rowWanted(k) {
  if (Math.abs(player.feetY - CABIN_FLOOR_Y) > 0.1 || handsForbid()) return -1;
  var n = neckAboard(neckSwing()), eye = { x: player.x + n.x, y: player.feetY + EYE + n.y, z: player.z + n.z }, was = k.into;
  var row = rowSeen(eye, 0);
  if (was !== null) {
    var now = neckAboard(neckNow());
    var there = rowSeen({ x: player.x + now.x + k.x, y: player.feetY + EYE + now.y + k.y, z: player.z + now.z + k.z }, P.slack);
    var yaw = player.yaw - boatState.yaw, facing = -Math.sin(yaw) * k.rail.x - Math.cos(yaw) * k.rail.z;
    if (facing > P.facing && (there === was || row < 0 && rowSeen(eye, P.slack) === was)) row = was;
  }
  if (row < 0 || openBy(row) < DRAWER_TRAVEL * (row === was ? P.shut : P.open)) return -1;
  var to = mouth(row), far = Math.hypot(to.x - player.x, to.z - player.z);
  return far < P.near + (row === was ? 0.1 : 0) ? row : -1;
}
/** Over which place the eyes go: just inside the front, straight across from the player if they can. */
function mouth(row) {
  var at = drawerAt(row), side = DRAWER.width / 2 - 0.15;
  return { x: at.x - openBy(row) + P.inside, y: at.y + DRAWER.height / 2, z: Math.max(at.z - side, Math.min(at.z + side, player.z)) };
}

/** Eases one axis of the eyes: `spring(k, axis, to)`, shared with the rail (player/peek.js). */
export function updateDrawerPeek(spring) {
  var k = player.peek.drawer, row = rowWanted(k);
  k.into = row < 0 ? null : row;
  if (row >= 0) {
    var to = mouth(row), dx = to.x - player.x, dz = to.z - player.z, far = Math.hypot(dx, dz) || 1;
    var out = Math.min(far, P.out), drop = Math.max(0, Math.min(P.dropMost, EYE + player.feetY - to.y - P.over));
    k.full = { x: dx / far * out, y: -drop, z: dz / far * out };
    k.rail = { x: dx / far, y: 0, z: dz / far };
  }
  ["x", "y", "z"].forEach(function (axis) { spring(k, axis, row >= 0 ? k.full[axis] : 0); });
  var f = k.full;
  k.by = f ? Math.max(0, Math.min(1, (k.x * f.x + k.y * f.y + k.z * f.z) / (f.x * f.x + f.y * f.y + f.z * f.z))) : 0;
  // As far as a back of this length must bend to bring the eyes down there.
  k.tip = k.by ? Math.acos(Math.max(0, 1 - Math.max(0, -k.y) / P.back)) : 0;
}

/** For a hand taking something now: where the eyes are, also from the neck, and how far from the view (rad) the way from the player to the
 * drawer is. Right over it the view is nearly straight down, and says little about which way is away. */
export function leanNow() {
  var k = player.peek.drawer, turn = 0;
  if (k.by) {
    turn = Math.atan2(-k.rail.x, -k.rail.z) + boatState.yaw - player.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)) * k.by;
  }
  return { x: k.x, y: k.y, z: k.z, turn: turn, neck: neckNow() };
}
