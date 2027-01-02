/**
 * @module render/ropeRoll
 * What is seen while a rope runs into the hand and becomes a coil there, or out of it again (`rope.roll`, made in `physics/coil.js`; docs/rope-design.md, The coil); and how the coil hangs out longer in the
 * hand than it lies. `roll`: { into, since (ms), time (s it takes), ends (where the loose rope lay, boat space; running out it is where it is), from (m along it, where the hand has it), hand (where that was then) }.
 */

import { THREE } from "../lib/three.js";
import { heldGrabWorld } from "../interaction/handHelpers.js";
import { holdForProp, holdList } from "../interaction/holds.js";
import { boatLocalToWorldPoint } from "../physics/boatPhysics.js";
import { leadingPiece, syncSkin } from "../physics/floppy.js";
import { physicsState } from "../state/physics.js";
import { PHYS_DT } from "../config/interaction.js";

var LEFT = 0.01;      // of its length it never loses, or its skin would not know which way it goes; the hand hides that
var ALONG = 0.5;      // m: so near to the hand the rope goes along with it

/** How much of it is in the hand, 0..1. */
function inHand(rope) {
  var t = Math.min(1, (performance.now() - rope.roll.since) / 1000 / rope.roll.time);
  return rope.roll.into ? t * t * (3 - 2 * t) : (1 - t) * (1 - t);
}
function handOn(rope) {
  var hold = rope.roll.into ? holdForProp(rope.coil) : holdList().find(function (h) { return h.prop.whole === rope.segments; });
  return hold ? heldGrabWorld(hold) : null;
}

/** Brings `ends`, of its segments in the world, in along the rope itself, to the hand. */
export function rollUp(rope, ends) {
  var roll = rope.roll, step = 2 * rope.half, all = step * rope.segments.length, in_ = inHand(rope), most = Math.max(roll.from, all - roll.from) * in_, moved = null;
  if (roll.into) {
    ends.forEach(function (p, i) { p.copy(boatLocalToWorldPoint(roll.ends[i])); });
    var now = handOn(rope) || new THREE.Vector3().copy(rope.coil.group.position);
    moved = now.clone().sub(boatLocalToWorldPoint(roll.hand));
  }
  var path = ends.map(function (p) { return p.clone(); });
  ends.forEach(function (p, i) {
    var far = i * step - roll.from, left = Math.max(Math.abs(far) - most, Math.abs(far) * LEFT), at = Math.max(0, Math.min(all, roll.from + Math.sign(far) * left)) / step, k = Math.min(path.length - 2, Math.floor(at));
    p.lerpVectors(path[k], path[k + 1], at - k);
    if (moved) p.addScaledVector(moved, Math.exp(-left / ALONG));
  });
}

/** Each frame, before the rope's own skin: so many of its turns are there, and it sags. Ends the roll when its time is up. */
export function sagCoil(rope) {
  var coil = rope.coil, C = rope.spec.coil, skin = coil.skin, geo = skin.mesh.geometry, hold = holdForProp(coil), count = skin.flat.length / 3;
  if (rope.roll) {
    var full = inHand(rope), row = 6 * rope.spec.sides;
    geo.setDrawRange(0, Math.round(full * count / row) * row);
    if (!rope.roll.into) {   // out of the world already, what is left of it stays in the hand
      var at = handOn(rope);
      if (at) coil.group.position.add(at.sub(heldRim(coil, C)));
    }
    if (performance.now() - rope.roll.since >= rope.roll.time * 1000) {
      rope.roll = null;
      geo.setDrawRange(0, Infinity);
      coil.group.visible = rope.coiled;
    }
  }
  if (!rope.coiled) return;
  var end = hold ? Math.sign(leadingPiece(coil).x) : skin.end || 1, was = skin.sag || 0, sag = Math.max(0, Math.min(1, was + (hold ? 1 : -1) * PHYS_DT / C.sags));
  skin.end = end;
  if (sag === was && skin.shaped === end) return;
  skin.sag = sag; skin.shaped = end;
  var held = end * (C.r + C.thick / 2), long = 1 + (C.long - 1) * sag, slim = 1 + (C.slim - 1) * sag;
  for (var i = 0; i < skin.flat.length; i += 3) {
    skin.rest[i] = held + (skin.flat[i] - held) * long;
    skin.rest[i + 2] = skin.flat[i + 2] * slim;
  }
  syncSkin(coil, Math.max(0, Math.min(1, physicsState.acc / PHYS_DT)));
}
/** Where the hand had it, as it is drawn. */
function heldRim(coil, C) { return new THREE.Vector3((coil.skin.end || 1) * (C.r - C.piece), 0, 0).applyQuaternion(coil.group.quaternion).add(coil.group.position); }
