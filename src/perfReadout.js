/**
 * @module perfReadout
 * Speed readout for testing on a phone (`?perf=1`), absent in normal play:
 * frames per second, the longest frame, the game's own share of a frame, draw
 * calls and how far shadow quality has stepped down.
 */

import { SHADOW_QUALITY } from "./config/lantern.js";
import { sceneState } from "./state/scene.js";

var EVERY_MS = 500;
var box = null, since = 0, frames = 0, longest = 0, work = 0, calls = 0;

export function initPerfReadout() {
  if (!/[?&]perf=1/.test(window.location.search)) return;
  box = document.createElement("div");
  box.id = "perfReadout";
  document.body.appendChild(box);
  sceneState.renderer.info.autoReset = false;   // count a whole frame, not one pass
}

/** Once per frame, after drawing. `frameMs` since the last frame, `workMs` spent in this one. */
export function updatePerfReadout(frameMs, workMs) {
  if (!box) return;
  var info = sceneState.renderer.info;
  calls += info.render.calls;
  info.reset();
  since += frameMs;
  work += workMs;
  longest = Math.max(longest, frameMs);
  frames++;
  if (since < EVERY_MS) return;
  box.textContent = Math.round(frames * 1000 / since) + " fps   longest " + Math.round(longest) +
    " ms\nwork " + (work / frames).toFixed(1) + " ms   draws " + Math.round(calls / frames) +
    "\nshadows " + (SHADOW_QUALITY.length - sceneState.shadowQuality) + " of " + SHADOW_QUALITY.length;
  since = frames = longest = work = calls = 0;
}
