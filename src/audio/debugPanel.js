/**
 * @module audio/debugPanel
 * Opt-in retro monospace mix tuner activated exclusively by `?audioDebug=1`.
 * Completely inert (no DOM, no listeners, zero overhead) during normal play
 * and `?test=1`.
 */

import { audioTuning, resetAudioTuning } from "../config/audio.js";
import { audioState } from "../state/audio.js";
import { toggleAudioMute } from "./engine.js";
import { endAmbienceCue, startAmbienceCue } from "./ambienceCues.js";
import { startGullCall } from "./gulls.js";
import { triggerBoatCreak } from "./boatCreaks.js";

var _panel = null;
var _body = null;
var _telemetry = null;
var _muteBtn = null;
var _toggleBtn = null;
var _copyWrap = null;
var _copyInput = null;
var _copyBtn = null;
var _sliderRefs = [];
var _collapsed = false;
var _lastUpdateT = 0;

var SLIDERS = [
  { key: "masterGain", label: "Master", min: 0, max: 1.5, step: 0.01, fmt: function (v) { return v.toFixed(2); } },
  { key: "mainGain", label: "Harbour", min: 0, max: 1.5, step: 0.01, fmt: function (v) { return v.toFixed(2); } },
  { key: "engineGain", label: "Engine", min: 0, max: 1.5, step: 0.01, fmt: function (v) { return v.toFixed(2); } },
  { key: "waterLapScale", label: "Lap x", min: 0, max: 2.0, step: 0.02, fmt: function (v) { return v.toFixed(2); } },
  { key: "boatCreaksGain", label: "Creaks", min: 0, max: 2.0, step: 0.02, fmt: function (v) { return v.toFixed(2); } },
  { key: "gullGain", label: "Gulls", min: 0, max: 3.0, step: 0.02, fmt: function (v) { return v.toFixed(2); } },
  { key: "worldImpactsGain", label: "Impacts", min: 0, max: 2.0, step: 0.02, fmt: function (v) { return v.toFixed(2); } },
  { key: "worldContinuousGain", label: "Drag/Roll", min: 0, max: 2.0, step: 0.02, fmt: function (v) { return v.toFixed(2); } },
  { key: "playerGain", label: "Player", min: 0, max: 2.0, step: 0.02, fmt: function (v) { return v.toFixed(2); } },
  { key: "masterCutoffHz", label: "Master LP", min: 2000, max: 12000, step: 50, fmt: function (v) { return Math.round(v) + "Hz"; } },
  { key: "cabinShutCutoffHz", label: "Shut LP", min: 300, max: 3000, step: 25, fmt: function (v) { return Math.round(v) + "Hz"; } }
];

// Each switch is a cue of its own, as an event would start it: off, normal, more.
var SWITCHES = [
  { id: "harbour", more: 2 },
  { id: "engine", more: 2 },
  { id: "water", more: 2 },
  { id: "creaks", more: 4 },
  { id: "gulls", more: 4 }
];
var SWITCH_STATES = ["normal", "off", "more"];
var _switchRefs = [];

function setSwitch(ref, state) {
  ref.state = state;
  var name = "debug " + ref.spec.id;
  if (state === "normal") {
    endAmbienceCue(name);
  } else {
    var amounts = {};
    amounts[ref.spec.id] = state === "off" ? 0 : ref.spec.more;
    startAmbienceCue(name, amounts);
  }
  ref.button.textContent = ref.spec.id.toUpperCase() + ": " +
    (state === "more" ? "x" + ref.spec.more : state.toUpperCase());
}

function stopPanelEvent(e) {
  e.stopPropagation();
}

function syncSlidersFromTuning() {
  for (var i = 0; i < _sliderRefs.length; i++) {
    var ref = _sliderRefs[i];
    var v = audioTuning[ref.spec.key];
    ref.input.value = String(v);
    ref.val.textContent = ref.spec.fmt(v);
  }
}

function formatTuningJson() {
  return JSON.stringify({
    masterGain: Number(audioTuning.masterGain.toFixed(3)),
    mainGain: Number(audioTuning.mainGain.toFixed(3)),
    engineGain: Number(audioTuning.engineGain.toFixed(3)),
    waterLapScale: Number(audioTuning.waterLapScale.toFixed(3)),
    boatCreaksGain: Number(audioTuning.boatCreaksGain.toFixed(3)),
    gullGain: Number(audioTuning.gullGain.toFixed(3)),
    worldImpactsGain: Number(audioTuning.worldImpactsGain.toFixed(3)),
    worldContinuousGain: Number(audioTuning.worldContinuousGain.toFixed(3)),
    playerGain: Number(audioTuning.playerGain.toFixed(3)),
    masterCutoffHz: Math.round(audioTuning.masterCutoffHz),
    cabinShutCutoffHz: Math.round(audioTuning.cabinShutCutoffHz)
  });
}

function handleCopy() {
  var text = formatTuningJson();
  if (_copyInput) _copyInput.value = text;
  if (_copyWrap) _copyWrap.hidden = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(text).then(function () {
      if (_copyBtn) {
        _copyBtn.textContent = "COPIED";
        setTimeout(function () { if (_copyBtn) _copyBtn.textContent = "COPY"; }, 1200);
      }
    }, function () {
      if (_copyInput) {
        _copyInput.focus();
        _copyInput.select();
      }
    });
  } else if (_copyInput) {
    _copyInput.focus();
    _copyInput.select();
  }
}

export function initAudioDebugPanel() {
  if (!/[?&]audioDebug=1/.test(window.location.search)) return;
  if (_panel) return;

  var root = document.createElement("div");
  root.id = "audioDebug";

  ["pointerdown", "pointermove", "pointerup", "touchstart", "touchmove", "touchend", "wheel", "click"].forEach(function (evt) {
    root.addEventListener(evt, stopPanelEvent, { passive: true });
  });

  var header = document.createElement("div");
  header.className = "ad-head";

  var title = document.createElement("span");
  title.className = "ad-title";
  title.textContent = "AUDIO MIX";
  header.appendChild(title);

  var headBtns = document.createElement("div");
  headBtns.className = "ad-head-btns";

  _muteBtn = document.createElement("button");
  _muteBtn.type = "button";
  _muteBtn.className = "ad-btn";
  _muteBtn.textContent = audioState.muted ? "UNMUTE" : "MUTE";
  _muteBtn.addEventListener("click", function () {
    toggleAudioMute();
    _muteBtn.textContent = audioState.muted ? "UNMUTE" : "MUTE";
  });
  headBtns.appendChild(_muteBtn);

  _toggleBtn = document.createElement("button");
  _toggleBtn.type = "button";
  _toggleBtn.className = "ad-btn";
  _toggleBtn.textContent = "HIDE";
  _toggleBtn.addEventListener("click", function () {
    _collapsed = !_collapsed;
    _body.hidden = _collapsed;
    _toggleBtn.textContent = _collapsed ? "SHOW" : "HIDE";
  });
  headBtns.appendChild(_toggleBtn);

  header.appendChild(headBtns);
  root.appendChild(header);

  _body = document.createElement("div");
  _body.className = "ad-body";

  var previewRow = document.createElement("div");
  previewRow.className = "ad-actions";
  [
    { label: "WEAK", type: "weak" },
    { label: "STRONG", type: "strong" },
    { label: "KNOCK", type: "impact" }
  ].forEach(function (item) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "ad-btn";
    b.dataset.creak = item.type;
    b.textContent = item.label;
    b.addEventListener("click", function () {
      triggerBoatCreak(item.type, { force: true });
    });
    previewRow.appendChild(b);
  });
  var gullBtn = document.createElement("button");
  gullBtn.type = "button";
  gullBtn.className = "ad-btn";
  gullBtn.dataset.gull = "1";
  gullBtn.textContent = "GULL";
  gullBtn.addEventListener("click", startGullCall);
  previewRow.appendChild(gullBtn);
  _body.appendChild(previewRow);

  var switchRow = document.createElement("div");
  switchRow.className = "ad-actions ad-switches";
  _switchRefs = SWITCHES.map(function (spec) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "ad-btn";
    b.dataset.ambience = spec.id;
    var ref = { spec: spec, button: b, state: "normal" };
    b.addEventListener("click", function () {
      setSwitch(ref, SWITCH_STATES[(SWITCH_STATES.indexOf(ref.state) + 1) % SWITCH_STATES.length]);
    });
    setSwitch(ref, "normal");
    switchRow.appendChild(b);
    return ref;
  });
  _body.appendChild(switchRow);

  _sliderRefs = [];
  for (var i = 0; i < SLIDERS.length; i++) {
    (function (spec) {
      var row = document.createElement("label");
      row.className = "ad-row";

      var lbl = document.createElement("span");
      lbl.className = "ad-label";
      lbl.textContent = spec.label;

      var input = document.createElement("input");
      input.type = "range";
      input.className = "ad-slider";
      input.dataset.key = spec.key;
      input.min = String(spec.min);
      input.max = String(spec.max);
      input.step = String(spec.step);
      input.value = String(audioTuning[spec.key]);

      var val = document.createElement("span");
      val.className = "ad-val";
      val.textContent = spec.fmt(audioTuning[spec.key]);

      input.addEventListener("input", function () {
        var n = parseFloat(input.value);
        if (!Number.isNaN(n)) {
          audioTuning[spec.key] = n;
          val.textContent = spec.fmt(n);
        }
      });

      row.appendChild(lbl);
      row.appendChild(input);
      row.appendChild(val);
      _body.appendChild(row);
      _sliderRefs.push({ spec: spec, input: input, val: val });
    })(SLIDERS[i]);
  }

  _telemetry = document.createElement("div");
  _telemetry.className = "ad-tel";
  _telemetry.textContent = "ctx:idle";
  _body.appendChild(_telemetry);


  var actions = document.createElement("div");
  actions.className = "ad-actions";

  _copyBtn = document.createElement("button");
  _copyBtn.type = "button";
  _copyBtn.className = "ad-btn";
  _copyBtn.textContent = "COPY";
  _copyBtn.addEventListener("click", handleCopy);
  actions.appendChild(_copyBtn);

  var resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "ad-btn";
  resetBtn.textContent = "RESET";
  resetBtn.addEventListener("click", function () {
    resetAudioTuning();
    syncSlidersFromTuning();
    _switchRefs.forEach(function (ref) { setSwitch(ref, "normal"); });
    if (_copyWrap) _copyWrap.hidden = true;
  });
  actions.appendChild(resetBtn);
  _body.appendChild(actions);

  _copyWrap = document.createElement("div");
  _copyWrap.className = "ad-copy-wrap";
  _copyWrap.hidden = true;
  _copyInput = document.createElement("input");
  _copyInput.type = "text";
  _copyInput.readOnly = true;
  _copyInput.className = "ad-copy-input";
  _copyWrap.appendChild(_copyInput);
  _body.appendChild(_copyWrap);

  root.appendChild(_body);
  document.body.appendChild(root);
  _panel = root;
}

export function updateAudioDebugPanel() {
  if (!_panel || _collapsed) return;
  var now = performance.now();
  if (now - _lastUpdateT < 100) return;
  _lastUpdateT = now;

  var m = audioState.metrics;
  var ctxState = audioState.ctx ? audioState.ctx.state : "idle";
  var doorDeg = Math.round(m.doorOpen * 66);
  var lastCreak = audioState.creaks.lastType || "-";
  var imp = audioState.impacts;
  var lastImp = imp.lastLabel ? (imp.lastLabel + " " + imp.lastStrength.toFixed(2)) : "-";
  var contSummary = audioState.continuous.activeSummary || "-";
  _telemetry.textContent =
    ctxState + " d:" + audioState.decodedCount +
    " | enc:" + m.enclosure.toFixed(2) +
    " dr:" + doorDeg + "\u00b0" +
    " | lp:" + Math.round(m.outdoorCutoffHz) +
    "\nrail:" + m.railFactor.toFixed(2) +
    " pan:" + m.waterLapPan.toFixed(2) +
    " eng:" + m.engineGain.toFixed(2) +
    "\nroll:" + m.rollDeg.toFixed(1) + "\u00b0" +
    " lapR:" + m.waterLapRollMul.toFixed(2) +
    " crk:" + lastCreak +
    "\nimp:" + lastImp +
    " cont:" + contSummary +
    "\nstep:" + audioState.player.counts.step +
    " latch:" + audioState.player.counts.latch +
    " gull:" + (audioState.gulls.queue.length ? "calling" : Math.ceil(audioState.gulls.wait) + "s");
  if (_muteBtn) {
    _muteBtn.textContent = audioState.muted ? "UNMUTE" : "MUTE";
  }
}
