/**
 * @module physics/waves
 * Analytical 4-component coastal swell field matching the GPU water vertex
 * shader (`ps1Material.js`). Returns flat zero values when `boatState.seaCalm`
 * is true (`prefers-reduced-motion` or calm-sea test overrides).
 */

import { SEA_WAVES } from "../config/sea.js";
import { boatState } from "../state/boat.js";

export function waveHeight(x, z, t) {
  if (boatState.seaCalm) return 0;
  var time = t != null ? t : boatState.waveTime;
  var h = 0;
  for (var i = 0; i < SEA_WAVES.length; i++) {
    var w = SEA_WAVES[i];
    var phase = (w.dx * x + w.dz * z) * w.k - w.omega * time + w.phase;
    h += w.amp * Math.sin(phase);
  }
  return h;
}

export function waveVerticalVel(x, z, t) {
  if (boatState.seaCalm) return 0;
  var time = t != null ? t : boatState.waveTime;
  var v = 0;
  for (var i = 0; i < SEA_WAVES.length; i++) {
    var w = SEA_WAVES[i];
    var phase = (w.dx * x + w.dz * z) * w.k - w.omega * time + w.phase;
    v -= w.amp * w.omega * Math.cos(phase);
  }
  return v;
}

export function waveSlope(x, z, t) {
  if (boatState.seaCalm) return { dhdx: 0, dhdz: 0 };
  var time = t != null ? t : boatState.waveTime;
  var dhdx = 0;
  var dhdz = 0;
  for (var i = 0; i < SEA_WAVES.length; i++) {
    var w = SEA_WAVES[i];
    var phase = (w.dx * x + w.dz * z) * w.k - w.omega * time + w.phase;
    var c = w.amp * w.k * Math.cos(phase);
    dhdx += c * w.dx;
    dhdz += c * w.dz;
  }
  return { dhdx: dhdx, dhdz: dhdz };
}
