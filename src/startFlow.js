/**
 * @module startFlow
 * The start menu and its screens, and stepping from it into play: playing state
 * flag, initial joystick reveal, and optional desktop pointer-lock request.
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

/* Each screen is one card in #startOverlay. `focus` is what the keyboard lands on. */
var SCREENS = {
  menuHome: { focus: null },
  menuControls: { focus: "controlsBack" }
};

function showScreen(id, focus) {
  Object.keys(SCREENS).forEach(function (key) { document.getElementById(key).hidden = key !== id; });
  var target = document.getElementById(focus || SCREENS[id].focus);
  if (target) target.focus({ preventScroll: true });
}

/** Keys while the menu is up: Enter or Space steps inside, unless they press a button; Escape goes back. */
export function menuKey(e, key) {
  var home = !document.getElementById("menuHome").hidden;
  if (key === "escape" && !home) showScreen("menuHome", "controlsBtn");
  if ((key === "enter" || key === " ") && home && !(e.target && e.target.closest && e.target.closest("button"))) startPlay(false);
}

export function initStartFlow() {
  inputState.startOverlay = document.getElementById("startOverlay");
  // A touch laptop gets the phone wording as soon as it is touched.
  inputState.startOverlay.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "touch") document.body.classList.add("touch");
  });
  document.getElementById("startBtn").addEventListener("click", function () { startPlay(true); });
  document.getElementById("controlsBtn").addEventListener("click", function () {
    showScreen("menuControls");
    document.getElementById("controlsList").scrollTop = 0;
  });
  document.getElementById("controlsBack").addEventListener("click", function () { showScreen("menuHome", "controlsBtn"); });
}
