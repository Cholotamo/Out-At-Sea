/**
 * @module startFlow
 * Start-card dismissal, playing state flag, initial joystick reveal, and
 * optional desktop pointer-lock request.
 */

import { runtimeState } from "./state/runtime.js";
import { inputState } from "./state/input.js";
import { showJoystick, scheduleJoystickFade } from "./input/joystick.js";
import { requestLock } from "./input/mouse.js";
import { startAudioOnPlay } from "./audio/index.js";

export function startPlay(lock) {
  if (runtimeState.started) return;
  runtimeState.started = true;
  startAudioOnPlay();
  document.body.classList.add("playing");
  inputState.startOverlay.hidden = true;
  // Brief first showing so the stick's place is learned,
  // then it fades until a thumb lands in its zone.
  showJoystick();
  scheduleJoystickFade();
  if (lock) requestLock();
}

export function initStartFlow() {
  inputState.startOverlay = document.getElementById("startOverlay");
  document.getElementById("startBtn").addEventListener("click", function () { startPlay(true); });
}
