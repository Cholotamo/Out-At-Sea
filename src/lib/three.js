/**
 * @module lib/three
 * Bridge to the vendored Three.js r186 bundle loaded globally via
 * `/vendor/three.min.js` before the app bootstrap runs.
 */

export const THREE = globalThis.THREE;

export function hasThree() {
  return typeof globalThis.THREE !== "undefined";
}
