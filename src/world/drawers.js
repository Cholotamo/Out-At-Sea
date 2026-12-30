/**
 * @module world/drawers
 * The drawer unit's three drawers: each an open box on a sliding joint, with a
 * group (and so a shadow) of its own. Its origin is the middle of the front.
 * Sizes and feel are in `config/drawers.js`, the sliding in `physics/drawers.js`.
 */

import { THREE } from "../lib/three.js";
import {
  DRAWER,
  DRAWER_DEPTH,
  DRAWER_FRICTION,
  DRAWER_HAND,
  DRAWER_LATCH,
  DRAWER_NAMES,
  DRAWER_THROW_FORCE,
  DRAWER_THROW_SPEED,
  DRAWER_TRAVEL,
  drawerAt
} from "../config/drawers.js";
import { std } from "../render/ps1Material.js";
import { mergeGeos, part } from "./buildHelpers.js";
import { defineConstrained } from "./interactables.js";

/** Boxes of one drawer in its own space: x runs in, away from the room. */
function drawerBoxes() {
  var D = DRAWER, x0 = D.front / 2, x1 = x0 + D.depth, w = D.width / 2 - 0.01, low = -D.height / 2 + 0.004;
  function span(ax, bx, ay, by, az, bz) {
    return { half: { x: (bx - ax) / 2, y: (by - ay) / 2, z: (bz - az) / 2 },
      at: { x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2 } };
  }
  return {
    front: span(-x0, x0, -D.height / 2, D.height / 2, -D.width / 2, D.width / 2),
    box: [
      span(x0, x1 - D.wall, low, low + D.wall, -w, w),                         // floor
      span(x0, x1, low + D.wall, low + D.side, -w, -w + D.wall),               // sides
      span(x0, x1, low + D.wall, low + D.side, w - D.wall, w),
      // Back: down behind the floor too. From on top of it, the shortest way out for a thin thing flung into it was
      // down, not back in: it went through, and held the drawer open.
      span(x1 - D.wall, x1, low, low + D.back, -w + D.wall, w - D.wall)
    ]
  };
}
/** Top of a drawer's floor, in its own space. */
export var DRAWER_FLOOR = -DRAWER.height / 2 + 0.004 + DRAWER.wall;

export function buildDrawers() {
  var boxes = drawerBoxes(), solids = [boxes.front].concat(boxes.box);
  function geo(b) {
    return [new THREE.BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2),
      new THREE.Matrix4().makeTranslation(b.at.x, b.at.y, b.at.z)];
  }
  function brass(w, h, d, x, y, z) {
    return geo({ half: { x: w / 2, y: h / 2, z: d / 2 }, at: { x: x, y: y, z: z } });
  }
  DRAWER_NAMES.forEach(function (name, row) {
    // Materials of its own, so the white mode-cue glow lights this drawer alone.
    var frontMat = std(0xb98d55), boxMat = std(0x9c7647), pullMat = std(0xb08a45);
    var g = new THREE.Group(), at = drawerAt(row), face = -DRAWER.front / 2;
    part(g, mergeGeos([geo(boxes.front)]), frontMat, 0, 0, 0);
    part(g, mergeGeos(boxes.box.map(geo)), boxMat, 0, 0, 0);
    part(g, mergeGeos([brass(0.036, 0.028, 0.1, face - 0.016, 0, 0)]), pullMat, 0, 0, 0);
    defineConstrained(name, "drawer", g, {
      mass: DRAWER.mass,
      axis: new THREE.Vector3(-1, 0, 0),
      anchor: new THREE.Vector3(at.x, at.y, at.z),
      limits: [0, DRAWER_TRAVEL],
      latch: DRAWER_LATCH,
      jointFriction: DRAWER_FRICTION, jointDamping: 3,
      hand: DRAWER_HAND,
      tuning: { handForceMul: 1, throwMul: 1.5, gravityComp: 0, walkLoad: 0,
        handSpots: [new THREE.Vector3(face - 0.03, 0, 0)],
        minDepth: DRAWER_DEPTH.min, maxDepth: DRAWER_DEPTH.max,
        releaseLinCap: 11.5, releaseAngCap: DRAWER_THROW_SPEED,
        throwForce: DRAWER_THROW_FORCE, throwEdge: 1 },
      colliderSpecs: solids.map(function (b) {
        return { half: b.half, at: b.at, massFrac: 1 / solids.length };
      }),
      cueMats: [frontMat, boxMat, pullMat],
      restAngDamp: 0.1, heldAngDamp: 0.1
    });
  });
}

/** Where something lies in its drawer to begin with. `S`: { drawer (its name), x, z from the middle of its floor }; `up`: from the floor to its middle. */
export function lyingIn(S, up) {
  var at = drawerAt(DRAWER_NAMES.indexOf(S.drawer));
  return new THREE.Vector3(at.x + DRAWER.front / 2 + DRAWER.depth / 2 + S.x, at.y + DRAWER_FLOOR + up + 0.001, at.z + S.z);
}
