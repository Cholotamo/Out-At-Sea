/**
 * @module physics/figure/fall
 * Past saving, the figure goes down: legs folding, hands reaching for the deck, then limp.
 */

import { THREE } from "../../lib/three.js";
import { FIGURE_BRACE, FIGURE_FALL } from "../../config/figure.js";
import { PHYS_DT } from "../../config/interaction.js";
import { goLimp } from "./state.js";
import { heldAsWhole } from "../../interaction/handHelpers.js";
import { boatPointVelocityWorld } from "../boatPhysics.js";
import { bodyTurn, floorBelow } from "./body.js";
import { pointLimb } from "./motion.js";

var UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
var _q = new THREE.Quaternion(), _body = new THREE.Quaternion(), _back = new THREE.Quaternion(), _v = new THREE.Vector3(), _dir = new THREE.Vector3();

/** Past saving: it goes down towards (x, z), and its hands go out to the deck. */
export function startFall(figure, x, z) {
  goLimp(figure);
  figure.fall = { t: 0, down: 0, way: new THREE.Vector3(x, 0, z).normalize() };
  figure.brace = 1;
}

/** It cannot save itself: down it goes. In your hands it just goes limp. */
export function topple(figure, weight) {
  if (heldAsWhole(figure.byName.pelvis)) goLimp(figure, FIGURE_BRACE.daze);
  else startFall(figure, weight.vx, weight.vz);
}

export function stepFall(figure) {
  var F = FIGURE_FALL, fall = figure.fall, chest = figure.byName.chest, pelvis = figure.byName.pelvis;
  var c = chest.body.translation(), v = chest.body.linvel(), deck = boatPointVelocityWorld(c), turns = figure.motion.turns;
  fall.t += PHYS_DT;
  if (floorBelow(c, F.low) < Infinity) fall.down += PHYS_DT;
  if (pelvis.inWater || fall.t > F.longest || fall.down > F.catching) { goLimp(figure, FIGURE_BRACE.daze); return; }
  figure.sure = Math.min(1, fall.t / F.notice);
  _v.set(v.x - deck.x, 0, v.z - deck.z);
  if (_v.length() > 0.4) fall.way.lerp(_v.normalize(), PHYS_DT / 0.1).normalize();

  bodyTurn(pelvis, turns.pelvis);
  bodyTurn(chest, _body);
  _back.copy(_body).invert();
  // Which way that is for its own body: ahead is -z.
  _dir.copy(fall.way).applyQuaternion(_back);
  var ahead = Math.max(-1, Math.min(1, -_dir.z));
  turns.chest.copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, -0.2 + 0.2 * ahead));
  turns.head.copy(_body).multiply(_q.setFromAxisAngle(X, 0.45 * ahead));   // face or skull off the deck
  ["right ", "left "].forEach(function (side) {
    var s = side === "right " ? 1 : -1;
    // Out along the fall and down; an arm does not go through its own body or far behind it.
    _v.copy(fall.way).multiplyScalar(1.1).addScaledVector(UP, -1).applyQuaternion(_back);
    _v.x = Math.max(-0.25, _v.x * s + 0.35) * s;
    _v.y = Math.min(_v.y, _v.z > 0 ? -_v.z / 0.8 : 0.3);
    pointLimb(turns, side + "upper arm", side + "forearm", _v.applyQuaternion(_body), F.elbow, _body);
    // Forwards it pitches over its toes rather than sitting down.
    figure.hits.loose[side + "thigh"] = figure.hits.loose[side + "shin"] = F.legs - (F.legs - F.stiff) * Math.max(0, ahead);
    figure.hits.loose[side + "foot"] = 0.95;
    turns[side + "thigh"].copy(turns.pelvis).multiply(_q.setFromAxisAngle(X, 0.45 - 0.45 * ahead));
    turns[side + "shin"].copy(turns[side + "thigh"]).multiply(_q.setFromAxisAngle(X, -0.8 + 0.3 * ahead));
    turns[side + "foot"].copy(turns[side + "shin"]);
  });
  figure.hits.loose.chest = 0.5;
}
