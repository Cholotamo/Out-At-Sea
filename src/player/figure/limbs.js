/**
 * @module player/figure/limbs
 * How long the limbs of a figure are, and how two of them reach from one place to another. A limb is where its upper
 * joint is (`at`), how it is turned (`turn`), and how far it is stretched (`long`).
 */

import { THREE } from "../../lib/three.js";

var V = THREE.Vector3;
var _v = new V(), _w = new V(), _m = new THREE.Matrix4();

// Lengths, from the joints in config/figure.js.
export var HIP = [0.09, -0.08], WAIST = 0.1, NECK = 0.4, SHOULDER = [0.215, 0.32];
export var UPPER_ARM = 0.29, FOREARM = 0.34,   // to the middle of the hand
   THIGH = 0.42, SHIN = 0.415, ANKLE = 0.085, BALL = 0.11, HEEL = 0.07;

/** Turn a hanging limb so it points from `a` to `b`, its front towards `front`. */
function point(limb, a, b, front) {
  var y = _v.copy(a).sub(b).normalize(), z = _w.copy(front).addScaledVector(y, -front.dot(y)).normalize().negate();
  _m.makeBasis(new V().crossVectors(y, z), y, z);
  limb.at.copy(a);
  limb.turn.setFromRotationMatrix(_m);
}
/** Two limbs reaching from `a` to `b`, bending towards `front`, stretched if that is too far. Their own fronts face
 * that way too, as on a leg, unless given: `faces`. */
export function reach(upper, lower, a, b, l1, l2, front, faces) {
  var d = Math.max(0.05, a.distanceTo(b)), long = Math.max(1, d / ((l1 + l2) * 0.999));
  l1 *= long; l2 *= long;
  var along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  var dir = b.clone().sub(a).normalize();
  var side = front.clone().addScaledVector(dir, -front.dot(dir)).normalize();
  var joint = a.clone().addScaledVector(dir, along).addScaledVector(side, out);
  point(upper, a, joint, faces || front); point(lower, joint, b, faces || front);
  upper.long = lower.long = long;
}
/** The same with the joint already placed: both stretched, or shrunk, to fit. Each has a front of its own. */
export function bend(upper, lower, a, joint, b, l1, l2, front, lowerFront) {
  point(upper, a, joint, front); point(lower, joint, b, lowerFront);
  upper.long = joint.distanceTo(a) / l1; lower.long = joint.distanceTo(b) / l2;
}
