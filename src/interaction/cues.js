/**
 * @module interaction/cues
 * Diegetic interaction feedback: 3D mode-cue ring/frame/diamond around a held
 * item, screen-space grab reticles, and subtle in-reach prop pulse highlight.
 */

import { THREE } from "../lib/three.js";
import { activeHeld, anyHeld, freeHandSide, heldAsWhole, holdForProp, holdList, sameThing } from "./holds.js";
import { CLUTCH_MODES, FLOOR_REACH, GRAB_REACH } from "../config/interaction.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { physicsState } from "../state/physics.js";
import { eyePos, lookDir } from "../player/eyes.js";
import { playerFeetWorld } from "../player/silhouette.js";
import { allInteractables } from "../world/interactables.js";
import {
  heldGrabWorld,
  interactableCenter,
  modeCueAlpha
} from "./handHelpers.js";
import { floorReachAllowed, itemFirst, pickProp } from "./grab.js";
import { reading } from "./reading.js";

export function initModeCue() {
  sceneState.modeCue = new THREE.Group();
  sceneState.modeCue.rotation.order = "YXZ";   // yaw, then lay flat
  sceneState.modeCue.visible = false;
  sceneState.scene.add(sceneState.modeCue);
  sceneState.modeCueParts = {};
  sceneState.modeCueMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0,
    depthWrite: false
  });
  CLUTCH_MODES.forEach(function (mode) {
    var g = sceneState.modeCueParts[mode] = new THREE.Group();
    g.visible = false;
    sceneState.modeCue.add(g);
  });
  drawModeCue(CUE_R);
  // Measured now, while nothing burns, pours or stands open: a flame or a stream of
  // oil hangs from the object it comes from, but is no part of its size.
  allInteractables().forEach(function (prop) {
    prop.cueRadius = prop.kind === "constrained" ? CUE_R : cueRadius(prop);
  });
}

var CUE_R = 0.42;       // m: round a door or drawer's grab point
var CUE_MAX_R = 0.62;   // more would run off the screen
var cueDrawnR = 0;
/** Circle, square and diamond with this much room inside them. Smaller ones
    have thinner lines, but not in proportion, or they would vanish. */
function drawModeCue(radius) {
  if (radius === cueDrawnR) return;
  cueDrawnR = radius;
  var line = Math.sqrt(radius / CUE_R), bar = 0.035 * line, thick = 0.02 * line;
  function fill(mode, shapes) {
    var g = sceneState.modeCueParts[mode];
    g.children.slice().forEach(function (m) { m.geometry.dispose(); g.remove(m); });
    shapes.forEach(function (s) {
      var m = new THREE.Mesh(s.geo, sceneState.modeCueMat);
      m.position.set(s.x || 0, s.y || 0, 0);
      m.rotation.z = s.turn || 0;
      m.renderOrder = 10;
      m.frustumCulled = false;
      g.add(m);
    });
  }
  function box(w, h) { return new THREE.BoxGeometry(w, h, thick); }
  fill("rotate", [{ geo: new THREE.TorusGeometry(radius, 0.018 * line, 6, 28) }]);
  var side = radius * 2 + bar;
  fill("window", [{ geo: box(side, bar), y: radius }, { geo: box(side, bar), y: -radius },
    { geo: box(bar, side), x: radius }, { geo: box(bar, side), x: -radius }]);
  // Built upright, laid flat when shown.
  var diag = radius * 0.5 / 0.42, q = diag / 2, edge = Math.hypot(diag, diag), turn = Math.PI / 4;
  fill("table", [{ geo: box(edge, bar), x: q, y: q, turn: -turn }, { geo: box(edge, bar), x: q, y: -q, turn: turn },
    { geo: box(edge, bar), x: -q, y: -q, turn: -turn }, { geo: box(edge, bar), x: -q, y: q, turn: turn }]);
}

/** Just clear of the object whichever way it is turned. */
function cueRadius(prop) {
  var far = 0, v = new THREE.Vector3(), toProp = new THREE.Matrix4();
  prop.group.updateWorldMatrix(true, true);
  toProp.copy(prop.group.matrixWorld).invert();
  prop.group.traverseVisible(function (m) {
    var pos = m.isMesh && m.geometry.attributes.position;
    if (!pos) return;
    for (var i = 0; i < pos.count; i++) {
      far = Math.max(far, v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(toProp).length());
    }
  });
  return Math.min(CUE_MAX_R, far * 1.15 + 0.012);
}

export function updateModeCue() {
  var now = performance.now();
  // The cue belongs to the hold whose mode just
  // switched (that hold is active by construction);
  // prefer the active hand if both are fading.
  var cueHold = null, alpha = 0;
  holdList().forEach(function (hold) {
    var a = modeCueAlpha(hold, now);
    if (a > alpha || (a === alpha && a > 0 &&
        hold === activeHeld())) {
      alpha = a; cueHold = hold;
    }
  });
  if (!cueHold) {
    sceneState.modeCue.visible = false;
    sceneState.modeCueMat.opacity = 0;
    return;
  }
  // No clutch pinning: alpha is purely the switch
  // hold/fade schedule, even mid-clutch-drag.
  sceneState.modeCueMat.opacity = 0.9 * alpha;
  sceneState.modeCue.visible = alpha > 0.01;
  if (!sceneState.modeCue.visible) return;
  // Around the prop, or around the exact grab point on a
  // constrained lid (its group origin is the hinge line).
  sceneState.modeCue.position.copy(cueHold.prop.kind === "constrained" ?
    heldGrabWorld(cueHold) : cueHold.prop.group.position);
  drawModeCue(cueHold.prop.cueRadius);
  CLUTCH_MODES.forEach(function (mode) {
    sceneState.modeCueParts[mode].visible = mode === cueHold.clutchMode;
  });
  if (cueHold.clutchMode === "table") {
    // Flat on the tabletop plane, aligned to your facing.
    sceneState.modeCue.rotation.set(-Math.PI / 2, player.yaw, 0);
  } else {
    // Circle/rectangle face the camera like a pane.
    sceneState.modeCue.quaternion.copy(sceneState.camera.quaternion);
  }
}


export function initGrabReticles() {
  sceneState.grabReticles = {
    "-1": document.getElementById("grabReticleLeft"),
    "1": document.getElementById("grabReticleRight")
  };
}

export function updateGrabReticles() {
  [-1, 1].forEach(function (side) {
    var el = sceneState.grabReticles[side];
    var hold = handState.hands[side];
    if (!hold || reading()) { el.className = "grabReticle"; return; }
    // Rendered grab point: the held prop's interpolated
    // group transform applied to the grab's local point,
    // so the reticle rides the surface exactly as drawn,
    // on the point you chose.
    var point = hold.local.clone()
      .multiplyScalar(hold.prop.group.scale.x)
      .applyQuaternion(hold.prop.group.quaternion)
      .add(hold.prop.group.position);
    var v = point.project(sceneState.camera);
    if (v.z > 1 || v.z < -1 ||
        Math.abs(v.x) > 1.08 || Math.abs(v.y) > 1.08) {
      el.className = "grabReticle";
      return;
    }
    el.style.left =
      ((v.x * 0.5 + 0.5) * window.innerWidth) + "px";
    el.style.top =
      ((-v.y * 0.5 + 0.5) * window.innerHeight) + "px";
    el.className = "grabReticle on";
  });
}

/** Held, or the rest of a rope that is: seen as one, all of it would pulse for as long as it is carried. */
function inHand(prop) { return prop.tuning && prop.tuning.oneSkin ? heldAsWhole(prop) : !!holdForProp(prop); }

export function updateGrabCue() {
  var cueProp = null, centrePick = null;
  // The pre-grab pulse lives while a hand is free to
  // take the thing; both hands full, nothing pulses.
  if (physicsState.ready && runtimeState.started && !reading() && freeHandSide(handState.activeHand)) {
    centrePick = itemFirst(pickProp(0, 0), 0, 0, runtimeState.lastInputTouch ? "touch" : "desktop");
    if (centrePick && !inHand(centrePick.prop) &&
        !(centrePick.prop.twoHanded && anyHeld())) {
      cueProp = centrePick.prop;
    }
    if (!cueProp && runtimeState.lastInputTouch) {
      // Phone grabs by tapping the thing itself, so any
      // interactable with part of it in reach and roughly
      // in view earns the subtle pulse. Centre
      // distance minus bounding radius, so a bucket rim
      // at grab range cues even though its centre (well
      // below eye level) is further than GRAB_REACH.
      // Same reach rule as pickProp: a low-lying prop
      // on the deck cues out to the floor reach, so
      // the pulse never promises a grab the tap
      // cannot make (or hides one it can). Nearest
      // eligible thing wins the pulse.
      var eye = eyePos(), dir = lookDir(), best = Infinity;
      var feetW = playerFeetWorld();
      allInteractables().forEach(function (prop) {
        if (inHand(prop) || prop.pocketedSide) return;
        // No pulse for the crate/hatch while a hand
        // is busy: the tap cannot take it.
        if (prop.twoHanded && anyHeld()) return;
        var centre = interactableCenter(prop);
        var to = centre.clone().sub(eye);
        var d = to.length() - (prop.boundRadius || 0.45);
        var horiz = Math.max(0,
          Math.hypot(centre.x - feetW.x,
                     centre.z - feetW.z) -
          (prop.boundRadius || 0.45));
        var reach = floorReachAllowed(prop, centre, horiz) ?
          FLOOR_REACH : GRAB_REACH;
        if (d < reach && d < best &&
            to.normalize().dot(dir) > 0.45) {
          best = d; cueProp = prop;
        }
      });
    }
  }
  // White emissive, in step with the mode cue: the held
  // prop's glow fades out with the shape instead of
  // staying lit for the whole carry. The pre-grab cue
  // keeps its gentle pulse, also white.
  var cueNow = performance.now();
  allInteractables().forEach(function (prop) {
    var e = 0;
    if (prop.pocketedSide) {
      prop.cueMats.forEach(function (mat) {
        mat.uniforms.uEmissive.value.setRGB(0, 0, 0);
      });
      return;
    }
    var propHold = holdForProp(prop), oneSkin = prop.tuning && prop.tuning.oneSkin;
    if (propHold) e = modeCueAlpha(propHold, cueNow);
    // The rope is seen as one, whichever of its segments it is.
    if (oneSkin && prop !== prop.whole[0]) return;
    if (oneSkin) holdList().forEach(function (h) { if (sameThing(h.prop, prop)) e = Math.max(e, modeCueAlpha(h, cueNow)); });
    if (cueProp && (cueProp === prop || oneSkin && sameThing(cueProp, prop))) {
      e = Math.max(e, 0.45 + 0.15 * Math.sin(runtimeState.elapsed * 5));
    }
    prop.cueMats.forEach(function (mat) {
      mat.uniforms.uEmissive.value.setRGB(0.11 * e, 0.11 * e, 0.11 * e);
    });
  });
  updateModeCue();
  updateGrabReticles();
}

