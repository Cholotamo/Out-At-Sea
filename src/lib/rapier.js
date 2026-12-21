/**
 * @module lib/rapier
 * Bridge to the vendored Rapier3D bundle (with inlined WASM) loaded globally
 * via `/vendor/rapier.min.js` before the app bootstrap runs.
 */

export function hasRapier() {
  return typeof globalThis.RAPIER !== "undefined";
}

export function getRapier() {
  return globalThis.RAPIER;
}
