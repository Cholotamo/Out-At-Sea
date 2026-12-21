/**
 * @module state/runtime
 * Process-level runtime flags, error overlay reporting, and frame clock state.
 */

import { hasThree } from "../lib/three.js";

/**
 * @typedef {Object} RuntimeState
 * @property {HTMLElement|null} errorBox
 * @property {boolean} reducedMotion
 * @property {boolean} coarsePointer
 * @property {boolean} started
 * @property {boolean} lastInputTouch
 * @property {number} lastT
 * @property {number} elapsed
 */

/** @type {RuntimeState} */
export var runtimeState = {
  errorBox: null,
  reducedMotion: false,
  coarsePointer: false,
  started: false,
  lastInputTouch: false,
  lastT: 0,
  elapsed: 0
};

export function showError(msg) {
  if (!runtimeState.errorBox) return;
  runtimeState.errorBox.hidden = false;
  runtimeState.errorBox.textContent = "Something went wrong: " + msg;
}

/**
 * Attach global error handlers, verify Three.js loaded, disable color
 * management for the retro pipeline, and read media preferences.
 * @returns {boolean} False if Three.js failed to load.
 */
export function initRuntime() {
  runtimeState.errorBox = document.getElementById("errorBox");
  window.addEventListener("error", function (e) {
    showError(e.message || "unknown error");
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e.reason;
    showError((r && r.message) || String(r || "unknown error"));
  });

  if (!hasThree()) {
    showError("Three.js failed to load.");
    return false;
  }

  /* Retro pipeline: no colour management, no tone mapping.
     Hex colours and canvas textures are used exactly as authored,
     like a PS1 framebuffer. */
  if (globalThis.THREE.ColorManagement) {
    globalThis.THREE.ColorManagement.enabled = false;
  }

  runtimeState.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  runtimeState.coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  if (runtimeState.coarsePointer) document.body.classList.add("touch");
  return true;
}
