/**
 * @module world/coil
 * A rope coiled up, as the floppy prop it then is (docs/rope-design.md, The coil): a ring of its turns, flat in x and z, in three pieces along x like the pillow.
 * Held by its rim at either end of those, so that it hangs. `physics/coil.js` puts that or the loose rope in play, `render/ropeRoll.js` shows the one becoming the other.
 */

import { THREE } from "../lib/three.js";
import { DECK_WORLD_Y } from "../config/boat.js";
import { attachSkin, leadingPiece } from "../physics/floppy.js";
import { canLoosen, loosen, ropeComesBack } from "../physics/coil.js";
import { flatGeo } from "../render/ps1Material.js";
import { part } from "./buildHelpers.js";
import { registerProp } from "./props.js";

/** Where the rope runs in it, `u` 0..1 from the end that the hand has: turn after turn, each beside the last, two by two in the bundle. */
function wound(R, u) {
  var C = R.coil, off = C.thick / 2 - R.seenR, turn = u * C.turns, k = Math.min(C.turns - 1, Math.floor(turn)), a = turn * Math.PI * 2;
  function place(n) { n = Math.min(C.turns - 1, n); return [n % 4 === 0 || n % 4 === 3 ? 1 : -1, n % 4 < 2 ? -1 : 1]; }
  // Over to its next place in the last quarter of each turn.
  var on = Math.max(0, (turn - k - 0.75) * 4), now = place(k), then = place(k + 1);
  var r = C.r + off * (now[0] + (then[0] - now[0]) * on) + 0.006 * Math.sin(3 * a + k), y = off * (now[1] + (then[1] - now[1]) * on);
  return new THREE.Vector3(-r * Math.cos(a), y, r * Math.sin(a));
}
/** Row after row of facets along the rope, so that the first of them are the first of the rope. */
function ringGeometry(R) {
  var C = R.coil, n = C.turns * C.sides, k = R.sides, points = [], rings = [], pos = [], uv = [], long = R.length / n / (2 * Math.PI * R.seenR);
  for (var i = 0; i <= n; i++) points.push(wound(R, i / n));
  for (i = 0; i <= n; i++) {
    var along = points[Math.min(n, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize(), up = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize(), out = new THREE.Vector3().crossVectors(along, up);
    rings.push(Array.from({ length: k }, function (_, s) {
      var a = s / k * Math.PI * 2;
      return points[i].clone().addScaledVector(out, Math.cos(a) * R.seenR).addScaledVector(up, Math.sin(a) * R.seenR);
    }));
  }
  function put(p, u, v) { pos.push(p.x, p.y, p.z); uv.push(u, v); }
  for (i = 0; i < n; i++) for (var s = 0; s < k; s++) {
    var t = (s + 1) % k, u0 = s / k, u1 = (s + 1) / k, v0 = i * long, v1 = v0 + long;
    put(rings[i][s], u0, v0); put(rings[i + 1][s], u0, v1); put(rings[i + 1][t], u1, v1);
    put(rings[i][s], u0, v0); put(rings[i + 1][t], u1, v1); put(rings[i][t], u1, v0);
  }
  for (s = 0; s < k; s++) { put(points[0], 0.5, 0.5); put(rings[0][s], 0, 0); put(rings[0][(s + 1) % k], 1, 0); }
  for (s = 0; s < k; s++) { put(points[n], 0.5, 0.5); put(rings[n][(s + 1) % k], 1, 0); put(rings[n][s], 0, 0); }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return flatGeo(geo);
}

export function buildCoil(rope, mat) {
  var R = rope.spec, C = R.coil, g = new THREE.Group(), out = C.r + C.thick / 2, rim = C.r - C.piece;
  var skin = part(g, ringGeometry(R), mat, 0, 0, 0), side = { x: C.piece / 2, y: C.thick / 2, z: C.thick / 2 }, far = out - C.piece * 1.5;
  function bar(piece, half, x, z, share) { return { piece: piece, half: half, at: { x: x, y: 0, z: z }, massFrac: share }; }
  var prop = registerProp("coiled " + R.name, g, new THREE.Vector3(R.lies.x, DECK_WORLD_Y + C.thick / 2, R.lies.z), 0.6, R.mass, [mat], {
    material: R.made, sound: R.sound, noDragSound: true,
    use: { ready: function () { return canLoosen(rope); }, run: function (hold) { loosen(rope, hold); } },
    castOff: function (hold, v) { loosen(rope, hold, v); },
    comesBack: function (p) { return ropeComesBack(rope, p); }, startsClose: true, lostAfter: Infinity, staysInHand: true,
    heldByEnd: function (p) { return new THREE.Vector3(Math.sign(leadingPiece(p).x) * rim, 0, 0); },
    hangs: true, handForceMul: 1, torqueMul: 0.05, throwMul: C.cast.thrown, walkLoad: 0.03, heldAngDamp: 8, restAngDamp: 1,
    boundRadius: out + 0.03, releaseLinCap: C.cast.most, releaseAngCap: 9,
    floppy: { at: [-C.piece, 0, C.piece], stiffness: C.stiffness, damping: C.damping, maxBend: C.maxBend, blend: 0.06 },
    // Open in the middle, as it is seen.
    colliders: [
      bar(0, { x: far / 2, y: side.y, z: out * 0.72 }, -C.piece / 2 - far / 2, 0, 1 / 3), bar(1, side, 0, C.r, 1 / 6), bar(1, side, 0, -C.r, 1 / 6),
      bar(2, { x: far / 2, y: side.y, z: out * 0.72 }, C.piece / 2 + far / 2, 0, 1 / 3)
    ],
    colliderFriction: 0.7, colliderRestitution: 0,
    pushHalf: { x: out - 0.02, y: C.thick / 2, z: out - 0.02 }, pushMu: 0.7, pushGain: 8, pushMaxForce: 60, pushSpeedFactor: 0.75, pushHeight: 0.05
  });
  attachSkin(prop, skin);
  prop.skin.flat = prop.skin.rest.slice();
  return prop;
}
