/**
 * @module input/mouse
 * Desktop pointer-lock look, pitch clamping, global mouse-release safety net,
 * and scroll-wheel depth/pocket-retrieval control.
 */

import { PITCH_DOWN, PITCH_UP } from "../config/boat.js";
import { runtimeState } from "../state/runtime.js";
import { sceneState } from "../state/scene.js";
import { player } from "../state/player.js";
import { handState } from "../state/hands.js";
import { inputState } from "../state/input.js";
import {
  activeHeld,
  pocketAnimForProp
} from "../interaction/handHelpers.js";
import { releaseGrab } from "../interaction/grab.js";
import {
  abortPocketScrub,
  resetPocketRetrieveState,
  tryPocketRetrieve
} from "../interaction/pocket.js";
import { setHeldDepthTarget } from "../interaction/throw.js";
import { applyClutchDrag } from "../interaction/clutch.js";
import { reading } from "../interaction/reading.js";
import { bookWheel } from "./bookInput.js";

export function requestLock() {
  if (runtimeState.coarsePointer) return;
  var el = sceneState.renderer.domElement;
  if (!el.requestPointerLock) return;
  try {
    var p = el.requestPointerLock();
    if (p && p.catch) p.catch(function () {});
  } catch (err) {}
}

export function clampPitch() {
  player.pitch = Math.max(PITCH_DOWN, Math.min(PITCH_UP, player.pitch));
}

export function initMouse() {
  document.addEventListener("pointerlockchange", function () {
    inputState.locked = document.pointerLockElement === sceneState.renderer.domElement;
  });
  document.addEventListener("mousemove", function (e) {
    if (!inputState.locked || !runtimeState.started || reading()) return;
    // R clutch engaged: the mouse drags the prop in the
    // current mode, not the camera. Releasing R hands look
    // straight back — pointer lock movement is relative,
    // so there is no jump.
    var mouseHold = activeHeld();
    if (mouseHold && mouseHold.mode === "desktop" &&
        mouseHold.clutchEngaged) {
      applyClutchDrag(e.movementX, e.movementY, "desktop", mouseHold);
      return;
    }
    // Otherwise the mouse always looks, whatever is held:
    // holding the hatch handle and looking up lifts the
    // lid, looking sideways swings the hand target with
    // your gaze, exactly as carrying a prop does.
    player.yaw -= e.movementX * 0.0023;
    player.pitch -= e.movementY * 0.0023;
    clampPitch();
  });
  // Asymmetric pitch limits (positive pitch looks up, negative
  // down): up keeps the old near-vertical 1.45 rad (~83°), but
  // down stops at 55° below horizontal. That still frames the
  // deck, hatch, chain and the player's cast shadow ahead, but

  window.addEventListener("pointerup", function (e) {
    if (e.pointerType === "mouse" && inputState.desktopGrabHold) {
      inputState.desktopGrabPointer = null;
      if (handState.hands[inputState.desktopGrabHold.handSide] === inputState.desktopGrabHold) {
        releaseGrab(false, inputState.desktopGrabHold, true);
      }
      inputState.desktopGrabHold = null;
    }
  });

  window.addEventListener("wheel", function (e) {
    if (reading()) {
      e.preventDefault();
      bookWheel(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1))));
      return;
    }
    var wheelHold = activeHeld();
    if (!wheelHold) {
      // Empty active hand: scroll out to start
      // pulling the pocketed thing out into it,
      // the desktop mirror of the retrieval pinch;
      // from there the funnel drives the scrub,
      // scrolling in unwinding it and stopping the
      // scroll undoing it. Q/E
      // choose which pocket, as they choose the
      // hand. Nothing pocketed there, scroll stays
      // inert as before. (Active hand holding, the
      // scroll below acts on the held thing.)
      if (!runtimeState.started || !handState.pockets[handState.activeHand]) return;
      e.preventDefault();
      if (performance.now() < handState.wheelDepthGuardUntil) return;
      var rdy = e.deltaY;
      if (e.deltaMode === 1) rdy *= 33;
      else if (e.deltaMode === 2) rdy *= 400;
      rdy = Math.max(-120, Math.min(120, rdy));
      tryPocketRetrieve(rdy * 0.0018, "desktop",
        performance.now(), inputState.wheelRetrieval);
      return;
    }
    if (wheelHold.mode !== "desktop") return;
    e.preventDefault();
    // The tail of a throw flick must not depth (or throw)
    // the item still in the other hand.
    if (performance.now() < handState.wheelDepthGuardUntil) return;
    // Same clamp as pinch, comparable speed: one wheel notch
    // (~100px, or 3 lines in Firefox) moves depth ~0.18m,
    // about 33px of pinch travel. Trackpads scale smoothly.
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 33;
    else if (e.deltaMode === 2) dy *= 400;
    dy = Math.max(-120, Math.min(120, dy));
    // Same funnel as pinch: scroll in, then flick out fast
    // enough to clear the same depth-rate threshold, throws.
    setHeldDepthTarget(wheelHold.depthTarget - dy * 0.0018,
      "wheel", null, wheelHold);
  }, { passive: false });
}
