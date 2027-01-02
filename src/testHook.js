/**
 * @module testHook
 * Headless regression hook (`window.__littleTugTest`), inert unless `?test=1`
 * is present in the URL query string. Exposes live state and subsystem entry
 * points with no UI and zero effect on normal gameplay. Tests step whole frames (`tests/kit.js`): do not add
 * single parts of one here. `updatePlayer` and `updateHandDepth` are left for the parked `tests/figure.mjs`.
 */

import { activeHeld, freeHandSide, holdForProp, holdList, holdsForProp } from "./interaction/holds.js";
import { setLitres } from "./physics/vessels.js";
import { drawnStream } from "./render/streams.js";
import { spillOnto } from "./world/puddles.js";
import { atRail } from "./player/figure/rail.js";
import { poseArm } from "./player/figure/arm.js";
import { newHands } from "./player/figure/hands.js";
import { orderFigure } from "./physics/figure/index.js";
import {
  DEPTH_MAX,
  DEPTH_MIN,
  FLOOR_POINT_MAX_H,
  FLOOR_POINT_MIN_H,
  FLOOR_PROP_TOP_MAX_H,
  FLOOR_REACH,
  FLOOR_REACH_HORIZ,
  GRAB_REACH,
  POCKET_DEPTH_EPS,
  POCKET_DWELL_MS,
  POCKET_GRAB_EPS,
  POCKET_OVERSHOOT,
  POCKET_RETRIEVE_GAP_MS,
  POCKET_RETRIEVE_PINCH,
  POCKET_SCRUB_WHEEL_ABORT_MS,
  POCKET_SETTLE_MS
} from "./config/interaction.js";
import { sceneState } from "./state/scene.js";
import { player } from "./state/player.js";
import { worldState } from "./state/world.js";
import { handState } from "./state/hands.js";
import { physicsState } from "./state/physics.js";
import { inputState } from "./state/input.js";
import { boatState } from "./state/boat.js";
import { audioState } from "./state/audio.js";
import { eyePos, lookDir, syncCameraAndShadow } from "./player/eyes.js";
import { playerFeetWorld, playerFeetY } from "./player/silhouette.js";
import { buildDeckhand } from "./character/deckhand.js";
import { checkModel } from "./character/model.js";
import { characterScreen } from "./character/screen.js";
import { TEXTURES, wear, wearing } from "./character/textures.js";
import { bodyView } from "./player/bodyView.js";
import { drawAsHeld, heldPoint } from "./player/figure/nearFace.js";
import { renderShadowMap } from "./render/ps1Material.js";
import { heldWalkFactor, movePlayerBy, updatePlayer } from "./player/movement.js";
import { setBoatPose, setSeaCalm } from "./physics/boatPhysics.js";
import { waveHeight } from "./physics/waves.js";
import { jointAngle, jointOmega } from "./physics/jointForces.js";
import { playerPropContact, propPushTier, propPushWeight } from "./physics/bodyPush.js";
import { emptyNotebook, hasInk } from "./interaction/ink.js";
import { handAim, handDrift, handPlace } from "./interaction/handPlace.js";
import { updateHandDepth } from "./physics/handPhysics.js";
import { respawnProp, stepPhysics, syncPropMeshes } from "./physics/world.js";
import { hollowLitres, solidLitres } from "./physics/floating.js";
import { MATERIALS } from "./config/floating.js";
import {
  setActiveHand
} from "./interaction/handHelpers.js";
import {
  grabProp,
  inOblong,
  itemFirst,
  pickAtTap,
  pickProp,
  releaseGrab,
  tryGrabAt
} from "./interaction/grab.js";
import {
  pocketHeld,
  pocketReadyAtHip,
  retrievePocket,
  tryPocketRetrieve,
  poseActivePocketAnims
} from "./interaction/pocket.js";
import {
  evaluateThrowGesture,
  setHeldDepthTarget,
  throwHeld
} from "./interaction/throw.js";
import {
  applyClutchDrag,
  beginClutch,
  clampOffsets,
  cycleClutchMode,
  endClutch,
  manipulationLimits
} from "./interaction/clutch.js";
import { startPlay } from "./startFlow.js";
import {
  endAmbienceCue,
  getAudioSnapshot,
  notifyDeckPropLanding,
  notifyJointSlam,
  notifyPropImpact,
  notifyWaterSplash,
  resetCreakCooldowns,
  resetImpactState,
  stopAllContinuousVoices,
  startAmbienceCue,
  startGullCall,
  updateAudio
} from "./audio/index.js";

export function installTestHook() {
  if (/[?&]test=1/.test(window.location.search)) {
    window.__littleTugTest = {
      input: inputState,
      player: player, props: worldState.props, camera: sceneState.camera,
      constrained: worldState.constrainedInteractables,
      figure: worldState.figure, orderFigure: orderFigure, respawnProp: respawnProp,
      getHeld: function () { return activeHeld(); },
      getHands: function () {
        return { "-1": handState.hands[-1], "1": handState.hands[1] };
      },
      holdForProp: holdForProp, holdList: holdList,
      holdsForProp: holdsForProp,
      freeHandSide: freeHandSide,
      pickAtTap: pickAtTap,
      physicsReady: function () { return physicsState.ready; },
      jointAngle: jointAngle, jointOmega: jointOmega,
      grabProp: grabProp, releaseGrab: releaseGrab,
      throwHeld: throwHeld,
      evaluateThrowGesture: evaluateThrowGesture,
      setHeldDepthTarget: setHeldDepthTarget,
      getTouchState: function () {
        return {
          joyPointer: inputState.joyPointer,
          joyMag: inputState.joyVec.mag,
          joyX: inputState.joyVec.x,
          joyTouches: Object.keys(inputState.joyTouches).length,
          stageTouches: Object.keys(inputState.touchPointers).length,
          lookPointer: inputState.lookPointer
        };
      },
      getTwoTouch: function () {
        return inputState.twoTouch ? {
          mode: inputState.twoTouch.mode,
          retrievalArmed: !!inputState.twoTouch.retrievalArmed,
          retrievalTravel: inputState.twoTouch.retrieval ?
            inputState.twoTouch.retrieval.travel : null,
          holdRef: inputState.twoTouch.holdRef ?
            inputState.twoTouch.holdRef.prop.name : null
        } : null;
      },
      figureArm: { atRail: atRail, newHands: newHands, poseArm: poseArm },   // to try an arm by itself (tests/arms.mjs)
      pocketHeld: pocketHeld,
      retrievePocket: retrievePocket,
      tryPocketRetrieve: tryPocketRetrieve,
      getPockets: function () {
        return {
          "-1": handState.pockets[-1] ? handState.pockets[-1].name : null,
          "1": handState.pockets[1] ? handState.pockets[1].name : null
        };
      },
      poseActivePocketAnims: poseActivePocketAnims,
      getPocketAnims: function () {
        function describe(side) {
          var anim = handState.pocketAnims[side];
          return anim ? {
            dir: anim.dir, prop: anim.prop.name,
            startT: anim.startT, dur: anim.dur,
            phase: anim.phase, outcome: anim.outcome,
            p: anim.p, shownP: anim.shownP,
            source: anim.source
          } : null;
        }
        return { "-1": describe(-1), "1": describe(1) };
      },
      pocketReadyAtHip: pocketReadyAtHip,
      pocketLimits: {
        overshoot: POCKET_OVERSHOOT,
        depthEps: POCKET_DEPTH_EPS,
        grabEps: POCKET_GRAB_EPS,
        dwellMs: POCKET_DWELL_MS,
        retrieveTravel: POCKET_RETRIEVE_PINCH,
        retrievePinch: POCKET_RETRIEVE_PINCH,
        retrieveGapMs: POCKET_RETRIEVE_GAP_MS,
        animInMs: POCKET_SETTLE_MS,
        animOutMs: POCKET_SETTLE_MS,
        settleMs: POCKET_SETTLE_MS,
        scrubWheelAbortMs: POCKET_SCRUB_WHEEL_ABORT_MS
      },
      heldWalkFactor: heldWalkFactor,
      cycleClutchMode: cycleClutchMode,
      getHaul: function () { return handState.overHand; },
      getActiveHand: function () { return handState.activeHand; },
      setActiveHand: setActiveHand,
      tryGrabAt: tryGrabAt, itemFirst: itemFirst, pickProp: pickProp,
      playerFeetY: playerFeetY,
      playerFeetWorld: playerFeetWorld,
      ropes: worldState.ropes, magnets: worldState.magnets, tyingPlaces: worldState.tyingPlaces,
      lantern: worldState.lantern,
      lighter: worldState.lighter,
      stove: worldState.stove, tap: worldState.tap, kettle: worldState.kettle, puddles: worldState.puddles, vessels: worldState.vessels, setLitres: setLitres, streamOf: function (v) { return drawnStream(v.spill); }, tins: worldState.tins, drinks: worldState.drinks, spillOnto: spillOnto,
      oilBottle: worldState.oilBottle,
      compass: worldState.compass,
      notebook: worldState.notebook, pen: worldState.pen, emptyNotebook: emptyNotebook, hasInk: hasInk,
      colliders: worldState.colliders,
      sceneState: sceneState,
      respawnProp: respawnProp,
      floating: { solidLitres: solidLitres, hollowLitres: hollowLitres, materials: MATERIALS },
      renderShadowMap: renderShadowMap,
      heldPoint: heldPoint, drawAsHeld: drawAsHeld,
      bodyView: bodyView,
      character: { build: buildDeckhand, check: checkModel, screen: characterScreen, textures: TEXTURES, wear: wear, wearing: wearing },
      boatState: boatState,
      boatRoot: sceneState.boatRoot,
      boatWorldParts: sceneState.boatWorldParts,
      lightShafts: sceneState.lightShafts,
      shaftDust: sceneState.shaftDust,
      waveHeight: waveHeight,
      setSeaCalm: setSeaCalm,
      setBoatPose: setBoatPose,
      syncCameraAndShadow: syncCameraAndShadow,
      grabOccluderCount: worldState.grabOccluders.length,
      reachLimits: {
        grab: GRAB_REACH, floor: FLOOR_REACH,
        floorPointMaxH: FLOOR_POINT_MAX_H,
        floorPointMinH: FLOOR_POINT_MIN_H,
        floorPropTopMaxH: FLOOR_PROP_TOP_MAX_H,
        floorHoriz: FLOOR_REACH_HORIZ,
        depthMin: DEPTH_MIN, depthMax: DEPTH_MAX
      },
      inOblong: inOblong,
      handAim: handAim,
      handPlace: handPlace,
      manipulationLimits: manipulationLimits,
      clampOffsets: clampOffsets,
      handDrift: handDrift,
      updateHandDepth: updateHandDepth,
      applyClutchDrag: applyClutchDrag,
      beginClutch: beginClutch, endClutch: endClutch,
      startPlay: startPlay,
      movePlayerBy: movePlayerBy, updatePlayer: updatePlayer,
      playerPropContact: playerPropContact,
      propPushTier: propPushTier,
      propPushWeight: propPushWeight,
      stepPhysics: stepPhysics,
      syncPropMeshes: syncPropMeshes,
      eyePos: eyePos, lookDir: lookDir,
      getAudioState: getAudioSnapshot,
      getAudioBuffer: function (key) { return audioState.buffers[key] || null; },
      updateAudio: updateAudio,
      startAmbienceCue: startAmbienceCue,
      endAmbienceCue: endAmbienceCue,
      startGullCall: startGullCall,
      notifyDeckPropLanding: notifyDeckPropLanding,
      resetCreakCooldowns: resetCreakCooldowns,
      notifyPropImpact: notifyPropImpact,
      notifyJointSlam: notifyJointSlam,
      notifyWaterSplash: notifyWaterSplash,
      resetImpactState: resetImpactState,
      stopAllContinuousVoices: stopAllContinuousVoices
    };
  }
}
