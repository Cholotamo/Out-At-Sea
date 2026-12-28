/**
 * @module audio/surroundings
 * Slice 1 spatial ambience controller: harbour main bed, rail-reactive /
 * stereo-panned water lap loop, midship engine loop with cabin warmth and
 * open-door leak, and cabin + door lowpass muffling.
 */

import mainLoopUrl from "../assets/sounds/ambience/ambience_main_loop.mp3";
import engineLoopUrl from "../assets/sounds/ambience/ambience_engine_loop.mp3";
import waterLapUrl from "../assets/sounds/ambience/water_lap_loop.mp3";
import {
  AMBIENCE_WATER_LAP_BASE_GAIN,
  AMBIENCE_WATER_LAP_RAIL_GAIN,
  AUDIO_FADE_IN_SEC,
  CABIN_DOOR_OPEN_RAD,
  ENGINE_DOOR_LEAK_BOOST,
  ENGINE_DOOR_LEAK_RADIUS_M,
  ENGINE_DOORWAY_POS,
  ENGINE_FAR_DIST_M,
  ENGINE_FAR_GAIN_MUL,
  ENGINE_MAX_PAN,
  ENGINE_NEAR_DIST_M,
  ENGINE_POS,
  ENGINE_CABIN_BOOST,
  HULL_BOW_Z,
  HULL_STERN_Z,
  OUTDOOR_OPEN_CUTOFF_HZ,
  CABIN_LAP_OPEN_MUL,
  CABIN_LAP_SHUT_MUL,
  CABIN_MAIN_OPEN_MUL,
  CABIN_MAIN_SHUT_MUL,
  CABIN_OPEN_CUTOFF_HZ,
  CABIN_OPEN_ENCLOSURE,
  CABIN_OPEN_ENCLOSURE_FORE,
  CABIN_Z_THRESH_IN,
  CABIN_Z_THRESH_OUT,
  WATER_LAP_CALM_MUL,
  WATER_LAP_DIP_WEIGHT,
  WATER_LAP_EDGE_FAR_M,
  WATER_LAP_EDGE_NEAR_M,
  WATER_LAP_LOOK_DOWN_BOOST,
  WATER_LAP_LOOK_DOWN_FULL_RAD,
  WATER_LAP_LOOK_DOWN_START_RAD,
  WATER_LAP_MAX_PAN,
  WATER_LAP_MOTION_BOOST,
  WATER_LAP_ROLL_MUL_MAX,
  WATER_LAP_ROLL_MUL_MIN,
  WATER_LAP_ROLL_REF_RAD,
  WATER_LAP_SIDE_DIP_BOOST,
  audioTuning
} from "../config/audio.js";
import { CABIN_X, CABIN_Z_FORE } from "../config/cabin.js";
import { audioState } from "../state/audio.js";
import { boatState } from "../state/boat.js";
import { physicsState } from "../state/physics.js";
import { player } from "../state/player.js";
import { worldState } from "../state/world.js";
import { boatWorldToLocalDir } from "../physics/boatPhysics.js";
import { jointAngle } from "../physics/jointForces.js";
import { deckHalfWidthWorld } from "../world/hull.js";
import { ambienceLevel } from "./ambienceCues.js";
import {
  computeBoatLocalPan,
  createCrossfadeLoop,
  createPannerIfSupported,
  loadBuffer,
  smoothParam
} from "./engine.js";

var _fadeInDoneAt = 0;

function clamp01(v) {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function smooth01(v) {
  var t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function logLerp(a, b, t) {
  var safeA = Math.max(20, a);
  var safeB = Math.max(20, b);
  return Math.exp(Math.log(safeA) + (Math.log(safeB) - Math.log(safeA)) * t);
}

function getCabinDoor() {
  if (audioState.cabinDoorRef) return audioState.cabinDoorRef;
  var list = worldState.constrainedInteractables;
  for (var i = 0; i < list.length; i++) {
    if (list[i].name === "cabin door") {
      audioState.cabinDoorRef = list[i];
      return audioState.cabinDoorRef;
    }
  }
  return null;
}

function computeInsideFactor(x, z) {
  if (z < CABIN_Z_FORE || z > CABIN_Z_THRESH_OUT) return 0;
  var zFactor = 1;
  if (z > CABIN_Z_THRESH_IN) {
    zFactor = 1 - smooth01(
      (z - CABIN_Z_THRESH_IN) / (CABIN_Z_THRESH_OUT - CABIN_Z_THRESH_IN)
    );
  }
  var xFactor = 1 - smooth01((Math.abs(x) - CABIN_X) / 0.15);
  return xFactor * zFactor;
}

export function startSurroundings(ctx) {
  if (audioState.decodePromise) return audioState.decodePromise;
  _fadeInDoneAt = ctx.currentTime + AUDIO_FADE_IN_SEC;

  var pMain = loadBuffer("ambience_main", mainLoopUrl);
  var pEngine = loadBuffer("ambience_engine", engineLoopUrl);
  var pLap = loadBuffer("ambience_water_lap", waterLapUrl);

  audioState.decodePromise = Promise.all([pMain, pEngine, pLap]).then(function (results) {
    var mainBuf = results[0];
    var engineBuf = results[1];
    var lapBuf = results[2];
    var buses = audioState.buses;
    var nodes = audioState.bedNodes;
    var m = computeSurroundingsMix();

    if (mainBuf && buses.ambienceOutdoorFilter) {
      nodes.mainGain = ctx.createGain();
      nodes.mainGain.gain.value = m.mainGain;
      nodes.mainGain.connect(buses.ambienceOutdoorFilter);
      audioState.loops.main = createCrossfadeLoop(ctx, mainBuf, nodes.mainGain, 0.0);
    }

    if (lapBuf && buses.ambienceOutdoorFilter) {
      nodes.waterLapGain = ctx.createGain();
      nodes.waterLapGain.gain.value = m.waterLapGain;
      nodes.waterLapPanner = createPannerIfSupported(ctx);
      if (nodes.waterLapPanner) {
        nodes.waterLapPanner.pan.value = m.waterLapPan;
        nodes.waterLapPanner.connect(nodes.waterLapGain);
        nodes.waterLapGain.connect(buses.ambienceOutdoorFilter);
        audioState.loops.waterLap = createCrossfadeLoop(ctx, lapBuf, nodes.waterLapPanner, 0.67);
      } else {
        nodes.waterLapGain.connect(buses.ambienceOutdoorFilter);
        audioState.loops.waterLap = createCrossfadeLoop(ctx, lapBuf, nodes.waterLapGain, 0.67);
      }
    }

    if (engineBuf && buses.ambienceEngineGain) {
      nodes.engineGain = ctx.createGain();
      nodes.engineGain.gain.value = m.engineGain;
      nodes.enginePanner = createPannerIfSupported(ctx);
      if (nodes.enginePanner) {
        nodes.enginePanner.pan.value = m.enginePan;
        nodes.enginePanner.connect(nodes.engineGain);
        nodes.engineGain.connect(buses.ambienceEngineGain);
        audioState.loops.engine = createCrossfadeLoop(ctx, engineBuf, nodes.enginePanner, 0.33);
      } else {
        nodes.engineGain.connect(buses.ambienceEngineGain);
        audioState.loops.engine = createCrossfadeLoop(ctx, engineBuf, nodes.engineGain, 0.33);
      }
    }

    audioState.buffersReady = !!(mainBuf && engineBuf && lapBuf);
  }).catch(function (err) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn("[audio] Surroundings startup error:", err);
    }
  });

  return audioState.decodePromise;
}

export function computeSurroundingsMix() {
  var m = audioState.metrics;
  var px = player.x;
  var pz = player.z;

  // 1. Cabin & hinged door muffling.
  var insideFactor = computeInsideFactor(px, pz);
  audioState.insideLatched = insideFactor > 0.5;

  var door = getCabinDoor();
  var doorAngle = 0;
  if (door && door.body && physicsState.ready) {
    try {
      doorAngle = jointAngle(door);
    } catch (err) {
      doorAngle = 0;
    }
  }
  var doorOpen = clamp01(doorAngle / CABIN_DOOR_OPEN_RAD);
  var openEnclosure = lerp(CABIN_OPEN_ENCLOSURE, CABIN_OPEN_ENCLOSURE_FORE,
    smooth01((CABIN_Z_THRESH_IN - pz) / (CABIN_Z_THRESH_IN - CABIN_Z_FORE)));
  var enclosure = insideFactor * (1 - doorOpen * (1 - openEnclosure));

  var openSplit = CABIN_OPEN_ENCLOSURE;
  var outdoorCutoffHz;
  var mainEncMul;
  var lapEncMul;
  var shutCutoff = Math.min(audioTuning.cabinShutCutoffHz, CABIN_OPEN_CUTOFF_HZ);

  if (enclosure <= openSplit) {
    var tOpen = openSplit > 0 ? enclosure / openSplit : 0;
    outdoorCutoffHz = logLerp(OUTDOOR_OPEN_CUTOFF_HZ, CABIN_OPEN_CUTOFF_HZ, tOpen);
    mainEncMul = lerp(1.0, CABIN_MAIN_OPEN_MUL, tOpen);
    lapEncMul = lerp(1.0, CABIN_LAP_OPEN_MUL, tOpen);
  } else {
    var tShut = (enclosure - openSplit) / Math.max(1e-4, 1 - openSplit);
    outdoorCutoffHz = logLerp(CABIN_OPEN_CUTOFF_HZ, shutCutoff, tShut);
    mainEncMul = lerp(CABIN_MAIN_OPEN_MUL, CABIN_MAIN_SHUT_MUL, tShut);
    lapEncMul = lerp(CABIN_LAP_OPEN_MUL, CABIN_LAP_SHUT_MUL, tShut);
  }

  // 2. Water lap: rail proximity, roll-weighted edge pan, motion swell, look-down, seaCalm.
  var roll = boatState.seaCalm ? 0 : boatState.roll;
  var rollRate = 0;
  var dipX = 0;
  if (!boatState.seaCalm) {
    rollRate = boatWorldToLocalDir(boatState.angVel).z;
    // Boat-local roll about +Z: roll < 0 dips starboard (+X), roll > 0 dips port (-X).
    dipX = Math.max(-1.5, Math.min(1.5, -roll / WATER_LAP_ROLL_REF_RAD));
  }
  var dipClamped = Math.max(-1, Math.min(1, dipX));

  var halfW = deckHalfWidthWorld(pz);
  var dStbd = Math.max(0.05, halfW - px);
  var dPort = Math.max(0.05, halfW + px);
  var dBow = Math.max(0.05, pz - HULL_BOW_Z);
  var dStern = Math.max(0.05, HULL_STERN_Z - pz);
  var nearestEdge = Math.min(dStbd, dPort, dBow, dStern);
  var railFactor = smooth01(
    (WATER_LAP_EDGE_FAR_M - nearestEdge) /
    Math.max(1e-4, WATER_LAP_EDGE_FAR_M - WATER_LAP_EDGE_NEAR_M)
  );

  // Inverse-square edge weighting yields a smooth centred pan (0) at mid-deck
  // when flat, and gently nudges toward the dipping hull side as the boat rolls.
  var stbdDip = 1 + dipClamped * WATER_LAP_DIP_WEIGHT;
  var portDip = 1 - dipClamped * WATER_LAP_DIP_WEIGHT;
  var wStbd = stbdDip / (dStbd * dStbd);
  var wPort = portDip / (dPort * dPort);
  var wBow = 1 / (dBow * dBow);
  var wStern = 1 / (dStern * dStern);
  var dirX = wStbd - wPort;
  var dirZ = wStern - wBow;
  var dirMag = Math.hypot(dirX, dirZ);
  var rightX = Math.cos(player.yaw);
  var rightZ = -Math.sin(player.yaw);
  var sideProj = (dirX * rightX + dirZ * rightZ) / (dirMag + 0.08);
  var waterLapPan = Math.max(-WATER_LAP_MAX_PAN,
    Math.min(WATER_LAP_MAX_PAN, sideProj * WATER_LAP_MAX_PAN));

  var waterLapRollMul = 1.0;
  if (!boatState.seaCalm) {
    var motionScore = Math.max(0, Math.min(1.4,
      (Math.abs(rollRate) / 0.035) * 0.65 +
      (Math.abs(boatState.linVel.y) / 0.18) * 0.35
    ));
    var sideAlign = Math.max(-1, Math.min(1,
      (px / Math.max(1, halfW)) * dipX
    ));
    waterLapRollMul = Math.max(WATER_LAP_ROLL_MUL_MIN, Math.min(
      WATER_LAP_ROLL_MUL_MAX,
      1 + WATER_LAP_MOTION_BOOST * motionScore + WATER_LAP_SIDE_DIP_BOOST * sideAlign
    ));
  }

  var lookDown = smooth01(
    (WATER_LAP_LOOK_DOWN_START_RAD - player.pitch) /
    Math.max(1e-4, WATER_LAP_LOOK_DOWN_START_RAD - WATER_LAP_LOOK_DOWN_FULL_RAD)
  );
  var calmMul = boatState.seaCalm ? WATER_LAP_CALM_MUL : 1.0;

  var mainGain = Math.max(0, audioTuning.mainGain * mainEncMul * ambienceLevel("harbour"));
  var lapBase = AMBIENCE_WATER_LAP_BASE_GAIN +
    (AMBIENCE_WATER_LAP_RAIL_GAIN - AMBIENCE_WATER_LAP_BASE_GAIN) * railFactor;
  var waterLapGain = Math.max(0,
    lapBase * audioTuning.waterLapScale *
    (1 + WATER_LAP_LOOK_DOWN_BOOST * lookDown) *
    calmMul * waterLapRollMul * lapEncMul * ambienceLevel("water"));

  // 3. Engine: midship falloff, gentle pan, cabin warmth & open-door leak.
  var distEng = Math.hypot(px - ENGINE_POS.x, pz - ENGINE_POS.z);
  var engDistT = smooth01(
    (distEng - ENGINE_NEAR_DIST_M) / Math.max(1e-4, ENGINE_FAR_DIST_M - ENGINE_NEAR_DIST_M)
  );
  var engDistMul = lerp(1.0, ENGINE_FAR_GAIN_MUL, engDistT);
  var enginePan = computeBoatLocalPan(ENGINE_POS.x, ENGINE_POS.z, ENGINE_MAX_PAN) *
    (1 - 0.65 * insideFactor);

  var distDoor = Math.hypot(px - ENGINE_DOORWAY_POS.x, pz - ENGINE_DOORWAY_POS.z);
  var doorLeak = doorOpen * (1 - insideFactor) *
    smooth01(1 - distDoor / ENGINE_DOOR_LEAK_RADIUS_M);
  var engineGain = Math.max(0,
    audioTuning.engineGain * ambienceLevel("engine") *
    (engDistMul + ENGINE_CABIN_BOOST * insideFactor + ENGINE_DOOR_LEAK_BOOST * doorLeak));

  m.insideFactor = insideFactor;
  m.doorOpen = doorOpen;
  m.enclosure = enclosure;
  m.railFactor = railFactor;
  m.lookDown = lookDown;
  m.outdoorCutoffHz = outdoorCutoffHz;
  m.masterCutoffHz = audioTuning.masterCutoffHz;
  m.outdoorLevel = mainEncMul;
  m.mainGain = mainGain;
  m.waterLapGain = waterLapGain;
  m.waterLapPan = waterLapPan;
  m.engineGain = engineGain;
  m.enginePan = enginePan;
  m.doorLeak = doorLeak;
  m.waterLapRollMul = waterLapRollMul;
  m.rollDeg = roll * 180 / Math.PI;
  m.rollRate = rollRate;
  return m;
}

export function updateSurroundings(_dt) {
  var m = computeSurroundingsMix();
  var ctx = audioState.ctx;
  if (!ctx || !audioState.started) return;

  var now = ctx.currentTime;
  var loops = audioState.loops;
  if (loops.main) loops.main.tick(now);
  if (loops.engine) loops.engine.tick(now);
  if (loops.waterLap) loops.waterLap.tick(now);

  var buses = audioState.buses;
  if (buses.masterLowpass) {
    smoothParam(buses.masterLowpass.frequency, m.masterCutoffHz, now);
  }
  if (buses.masterGain && now >= _fadeInDoneAt) {
    smoothParam(buses.masterGain.gain, audioTuning.masterGain, now);
  }
  if (buses.ambienceOutdoorFilter) {
    smoothParam(buses.ambienceOutdoorFilter.frequency, m.outdoorCutoffHz, now);
  }

  var nodes = audioState.bedNodes;
  if (nodes.mainGain) smoothParam(nodes.mainGain.gain, m.mainGain, now);
  if (nodes.waterLapGain) smoothParam(nodes.waterLapGain.gain, m.waterLapGain, now);
  if (nodes.waterLapPanner) smoothParam(nodes.waterLapPanner.pan, m.waterLapPan, now);
  if (nodes.engineGain) smoothParam(nodes.engineGain.gain, m.engineGain, now);
  if (nodes.enginePanner) smoothParam(nodes.enginePanner.pan, m.enginePan, now);
}
