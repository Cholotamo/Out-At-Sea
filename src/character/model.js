/**
 * @module character/model
 * What a character model is, and turning one into a mesh the player's figure can pose.
 *
 * A model is `{ name, limbs }`. `limbs` has one entry for each of the thirteen limbs in
 * config/figure.js ("head", "right upper arm", "left upper arm"...): a list of shapes
 * (character/sculpt.js), each painted from one texture slot (character/textures.js) and measured
 * from the limb's upper joint, which always sits where JOINT_Y and the figure's own sizes have
 * it. Anything that makes such an object can bring in another model; checkModel() says whether it fits.
 */

import { THREE } from "../lib/three.js";
import { eachLimb } from "../figure/shape.js";
import { characterMaterials, SLOTS } from "./textures.js";

/** How high each limb's upper joint is, standing (joints: config/figure.js). Limbs turn and stretch about it. */
export var JOINT_Y = { pelvis: 1, chest: 1.1, head: 1.5, "upper arm": 1.42, forearm: 1.13, thigh: 0.92, shin: 0.5, foot: 0.085 };
var FURTHEST = 0.6, MOST_TRIANGLES = 3000;

/** What is wrong with a model, in words, or null if it can be used. */
export function checkModel(model) {
  var wrong = null, triangles = 0;
  if (!model || !model.limbs) return "it has no limbs";
  eachLimb(function (limb, name) {
    var shapes = model.limbs[name];
    if (!shapes || !shapes.length) { wrong = wrong || "it has no " + name; return; }
    shapes.forEach(function (shape) {
      var count = shape.points.length / 9;
      triangles += count;
      if (SLOTS.indexOf(shape.slot) < 0) wrong = wrong || name + " is painted from an unknown slot, " + shape.slot;
      if (count % 1 || shape.normals.length !== shape.points.length || shape.uvs.length !== count * 6) wrong = wrong || name + " is incomplete";
      if (!shape.points.every(function (v) { return Math.abs(v) <= FURTHEST; })) wrong = wrong || name + " reaches too far from its joint";
    });
  });
  return wrong || (triangles > MOST_TRIANGLES ? "it has too many triangles" : null);
}

/**
 * One geometry for the whole character, grouped by texture slot, with the limbs' shapes kept as
 * `parts` for poseCharacter() to place anew each frame.
 */
export function buildCharacter(model) {
  var wrong = checkModel(model);
  if (wrong) throw new Error("Character model " + (model && model.name) + " cannot be used: " + wrong);
  var parts = [], uvs = [], count = 0, geometry = new THREE.BufferGeometry();
  SLOTS.forEach(function (slot, i) {
    var first = count;
    eachLimb(function (limb, name) {
      model.limbs[name].forEach(function (shape) {
        if (shape.slot !== slot) return;
        parts.push({ name: name, from: count, points: new Float32Array(shape.points), normals: new Float32Array(shape.normals) });
        uvs.push.apply(uvs, shape.uvs);
        count += shape.points.length / 3;
      });
    });
    if (count > first) geometry.addGroup(first, count - first, i);
  });
  ["position", "normal"].forEach(function (key) {
    geometry.setAttribute(key, new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  });
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  return { parts: parts, geometry: geometry };
}

/** A mesh of it as seen, in its textures. */
export function seenMesh(character) {
  var mesh = new THREE.Mesh(character.geometry, characterMaterials());
  mesh.frustumCulled = false;
  return mesh;
}

var _m = new THREE.Matrix4(), _long = new THREE.Vector3();
/** Put every limb where `limbs` (player/figure/pose.js) has it. A shadow needs no `normals`. */
export function poseCharacter(character, limbs, normals) {
  var at = character.geometry.attributes.position, normal = character.geometry.attributes.normal;
  character.parts.forEach(function (part) {
    var limb = limbs[part.name], e = _m.compose(limb.at, limb.turn, _long.set(1, limb.long, 1)).elements;
    turn(part.points, at.array, part.from * 3, e, 1);
    if (limb.root.lengthSq()) root(part.points, at.array, part.from * 3, limb.root);
    if (normals) turn(part.normals, normal.array, part.from * 3, e, 0);
  });
  at.needsUpdate = true;
  if (normals) normal.needsUpdate = true;
}
/** What is above the joint stays behind there when that slides: the sleeve spans the way, and no gap opens. */
function root(from, to, start, by) {
  for (var i = 0; i < from.length; i += 3) if (from[i + 1] > 0) {
    to[start + i] += by.x; to[start + i + 1] += by.y; to[start + i + 2] += by.z;
  }
}
function turn(from, to, start, e, place) {
  for (var i = 0; i < from.length; i += 3) {
    var x = from[i], y = from[i + 1], z = from[i + 2];
    to[start + i] = e[0] * x + e[4] * y + e[8] * z + e[12] * place;
    to[start + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] * place;
    to[start + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] * place;
  }
}
