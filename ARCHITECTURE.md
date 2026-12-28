# Out-At-Sea Architecture

A first-person physics prototype aboard a small retired harbour tug, built with
Three.js r186 and Rapier3D (WASM inlined).

## Source vs. Built Artifact

- **Edit only `src/`.** All gameplay, rendering, physics, input, and UI live in
  small ES modules under `src/`.
- **Local dev:** `npm run dev` serves `src/index.html` via Vite and streams
  `/vendor/three.min.js` and `/vendor/rapier.min.js` from `vendor/`.
- **Production build:** `npm run build` compiles `src/main.js` into a classic
  IIFE bundle and writes a single self-contained `./index.html` at the repo root
  with CSS, Three.js, Rapier3D (+ WASM), and app JS inlined as classic `<script>`
  tags (no `type="module"`, no CDN, zero external requests). Works directly via
  `file://`, GitHub Pages from `main:/`, and Muse app Space.
- **Frozen baseline:** `checkpoint/index.html` is the untouched pre-refactor
  single-file game kept for diffs and automated Playwright parity tests.
- **The figure's recordings:** `tools/figureMotion.mjs`, with `tools/motion.mjs`, turns
  motion-capture recordings into `src/assets/motion/figure.json` (never edit it by hand).
- **Search hygiene:** `.ignore` and `.rgignore` exclude `./index.html`,
  `checkpoint/`, `vendor/`, `node_modules/`, and `package-lock.json` so search
  tools stay fast and focused on `src/`.

## Directory Map

```text
src/
  index.html                  HTML shell template (stage, reticles, joystick zone/visual, start menu with its Character & Controls screens, errorBox)
  styles.css                  Retro monospace UI and joystick styles
  main.js                     Boot sequence (exact init order) + per-frame animate() loop
  startFlow.js                startPlay(lock); the start menu: its screens (SCREENS), buttons and keys
  testHook.js                 window.__littleTugTest (inert unless ?test=1)
  perfReadout.js              Speed readout (absent unless ?perf=1)

  lib/
    three.js                  Bridge to vendored globalThis.THREE (r186)
    rapier.js                 Bridge to vendored globalThis.RAPIER (with inlined WASM)

  config/
    boat.js                   Scale, deck height, player dimensions, spawn, RT/shadow, bob, pitch
    cabin.js                  Cabin/companionway/porthole dimensions, isInsideCabin(), standingLevelY() (deck, steps slope, cabin floor)
    lightShafts.js            Light shaft strength, fades and dust amounts
    lantern.js                Lantern size, filler, fuse & roof hook, how things are drawn to it, lamp light, dotted shadow edges, shadow quality levels
    lighter.js                Lighter size, spawn, distances & times for opening, striking and touching, its place at the lantern's fuse, flame & tint
    oilBottle.js              Oil bottle size & spawn, its pouring place and tipping, filling time
    compass.js                Compass size & spawn, where north is, when its lid opens, how its needle swings
    book.js                   A page in lines of the picture, how a book opens and sways, turning pages, its two-finger & wheel thresholds
    pen.js                    Pen size & spawn, how it leans on the page, timings and sizes of writing
    peek.js                   Peeking over the rail: how far, from which gaze, how fast
    sit.js                    Sitting on the chair: where, how it moves, what ends it, the player's weight
    magnets.js                Special-interaction pairs: spots, reach, strength and grip
    fire.js                   Lantern oil & flame (full, low, out), putting out, and the lighter that lights it
    pour.js                   The oil bottle drawn round to the lantern's filler, tipping itself and filling it
    compass.js               The compass's lid (opens held close, facing the eye) and its needle; places both each frame
    furniture.js              Fixed furniture as one list of solid boxes (drawn, collided and walked round from the same data), chair, mug, can & pillow size & spawn
    drawers.js                The drawer unit's three drawers: size, slide, latch, friction, hand depth, body push; notebook size & start
    figure.js                 Both figures' limbs and joints; the NPC's weight, balance, pain, spawn; `PLAYER_FIGURE`: steps, bowing, turning
    interaction.js            Physics step, reach/depth (free vs constrained), pocketing, throw, grab modes, carry-yaw, gesture, joy, prop weight tiers, knockback & CCD gates
    sea.js                    Sheltered-water swell spectrum (`?roughwaves=1` raises it, for testing), hydrostatic/mooring/weight-shift, 35% camera follow, sea-legs & deck friction
    audio.js                  Master lowpass/gain, crossfade loop trim/xfade, ambience gains, spatial water lap/engine bounds, roll-reactive creaks/lap swell, Slice 3 impacts/slams/splashes, Slice 4 continuous drag/roll/hinge tuning, Slice 5 footsteps/rustles/latch, cabin muffling & live audioTuning

  state/                      Shared mutable domain state objects (single source of truth)
    runtime.js                errorBox, media flags, started, lastInputTouch, clock, showError()
    scene.js                  Renderer, scene, boatRoot/boat/boatWorldParts, camera, RT, lights, shadow/retro/cues, waterMat, mats
    boat.js                   Dynamic 6-DOF boat pose, interpolation snapshots, velocities, waveTime, seaCalm, buoyancyPoints
    player.js                 Boat-local player pose, velocity, impact knockback velocity, bob phase, supporting feetY
    world.js                  colliders, props, constrainedInteractables, grabOccluders, HULL_STATIONS
    physics.js                Rapier world/boatBody/playerBody/acc/eventQueue/colliderMeta + collision group bitmasks (incl. GROUPS_PROP_RIM)
    hands.js                  hands (-1/+1), activeHand, pockets, pocketAnims, timing guards
    input.js                  keys, pointer/touch maps, twoTouch, pairTapCandidate, joystick refs
    audio.js                  AudioContext, buses, decoded buffer cache, variant history, crossfade loops, creak cooldowns/stride state, impact voice cap/cooldowns/counters, continuous voice map/telemetry, live spatial & roll metrics

  character/                  How the player's figure looks (docs/figure-design.md, "The player's own look")
    sculpt.js                 Low-poly shapes: tubes of rings and sheets, with their place on a texture; mirroring
    textures.js               Texture slots (face, hair, jacket, trousers, boots), the PNGs to choose from, `wear()`
    model.js                  What a character model is, `checkModel()`, and building & posing its one mesh
    deckhand.js               The first model, the player's own look
    idle.js                   How it stands on the Character screen: hands in pockets, swaying
    screen.js                 The Character screen: its own scene and camera, drawn instead of the boat; turn, tilt turn & zoom zoom

  figure/                     Shared by both kinds of figure, the NPC and the player's
    shape.js                  The limbs, once per side, and the NPC's mannequin shapes
    recordings.js             The recorded movement and blending a pose from it

  audio/
    index.js                  Public audio facade (initAudioSystem, startAudioOnPlay, updateAudio, creak/impact/slam/splash triggers, stopAllContinuousVoices, mute, snapshot)
    engine.js                 Offline base64/HTTP decoder, bus graph (warmth LP + safety limiter + future buses), equal-power MP3 crossfade looper, seamless loop buffer baker, lifecycle/suspend recovery, variant & filtered/trimmed one-shot helpers
    surroundings.js           Slice 1/2 spatial harbour/water-lap/engine ambience loops, roll-reactive lap swell/dip pan & cabin/door muffling (fades deeper toward the bow while the door is open)
    boatCreaks.js             Slice 2 roll-reactive hull creaks (weak/strong) & occasional footstep/prop deck-impact knocks (boatBus)
    impacts.js                Slice 3 surface-aware & prop-paired impacts, door/hatch slams, water splashes & cross-door muffling (worldBus)
    playerSounds.js           Slice 5 footsteps (synced to `player.bobPhase`), pocket rustles & door/hatch latch clicks (playerBus)
    dragBed.js                Blends each material's scrapes into one steady, seamless drag bed at load (terms in CONTEXT.md)
    continuous.js             Slice 4 seamless dynamic-rate loops for prop drag, tipped bucket roll/skid blend & door/hatch hinge creaks (worldContinuousBus)
    debugPanel.js             Opt-in ?audioDebug=1 retro monospace live mix tuner panel (incl. Drag/Roll slider & cont: telemetry) with creak audition buttons (absent in normal play)

  render/
    renderer.js               WebGLRenderer, scene, unified boatRoot (scaled boat + unscaled boatWorldParts), camera, 240p RT, resize
    ps1Material.js            Custom Gouraud/snap shader, boat-local hatch discard, GPU wave vertex shader, sun shadow map with dotted edges, both shadow passes (LAYER_NO_SHADOW / LAYER_SHADOW_ONLY in config/boat.js)
    lampLight.js              The lantern's light: shared lamp uniforms & GLSL, six-sided shadow map in the boat's frame, slow-frame shadow quality
    lighterFlame.js           The lighter's lid, flat flame, dotted halo and near tint (part of every psxMaterial)
    oilStream.js              The thread of oil while it pours
    shadowCasters.js          Bakes fixed parts and each moving object into shared shadow-only shapes at boot
    pixelFont.js              The 5x7 font a page is written in
    bookPages.js              The picture of each page: its text laid out dot for dot, and its number
    penTrail.js               The faint trail under the finger while a letter is drawn (#penTrail)
    glsl.js                   Shared shader snippets: Bayer dots, stepped dither, depth packing
    retroPass.js              Fullscreen nearest-neighbour upscale + 15-bit posterise + dithering
    textures.js               Procedural canvas textures and shared PS1 materials

  world/
    buildHelpers.js           Geometry & collider helpers (box, cyl, tubeBetween, holed wall slabs with thin shadow casters, mergeGeos, addCollider)
    hull.js                   Animated wave water plane, lofted hull shell, deck (shader hatch cutout, real opening over the cabin), bulwarks and their outline all round (`keepInside()`, `insideBulwark()`, `bulwarkAt()`), which keeps the player aboard and is what is leaned over
    cabin.js                  Deckhouse walls with real portholes (merged round brass fittings, shadow-only sun masks), cabin lining/floor/ceiling, companionway steps & side boards, player wall blockers
    furniture.js              Draws the furniture list plus panels/pulls/bands, merged to one mesh per material; player blockers
    drawers.js                The three drawers: open boxes on sliding joints, each its own group (and shadow)
    notebook.js               The notebook's model: two halves round a spine, the two open pages, the sheets that bend as they turn
    lightShafts.js            Light shafts and dust from the sunny portholes: one mesh, one point cloud, live in the shaders from the sun and shadow map
    superstructure.js         Wheelhouse, deckhouse trim & roof, funnel, mast/flag/rigging, gear, fenders
    interactables.js          Constrained jointed fixtures (fore hatch, cabin door), chain, fairleads (static trim under boatWorldParts)
    figure.js                 The NPC, a plain mannequin: thirteen limbs, each an ordinary free prop with `prop.whole`, `prop.figure` and `prop.limb`; builds nothing without `?figure=1`
    props.js                  Dynamic physics props (bucket, crate, 5-box wrench, cabin chair, mug, can, notebook, pen, lighter, oil bottle, pillow, lantern & its hook) with size-aware minDepth, calm-sea/rolling friction, buoyancy & CCD/rim flags

  player/
    silhouette.js             cameraTiltQuat(), cameraOrientationQuat(), playerFeetY(), playerFeetWorld(), syncCameraAndShadow()
    neck.js                   The eyes swing round the neck joint with the gaze: neckSwing(), neckNow() (less in a peek)
    peek.js                   Peeking over the rail: updatePeek(), peekWorld() (added to everything that starts from the eyes), where an empty hand rests or an arm hangs over the edge, held things over the rail
    drawerPeek.js             Peeking into an open drawer: updateDrawerPeek(), leanNow() (for a hand taking hold)
    sit.js                    Sitting down, being seated and standing up as one reversible motion: steerSit() (takes over the walk), updateSit() (the eyes), sittingOn()
    movement.js               Substepped boat-local movement, weight-tiered prop blocking & knockback decay, sea-legs slope bias/~1.5° deadzone drift, bulwark clamp, wall slide, head bob, a slower step per tread in the companionway
    bodyView.js               The body view (`?body=1`): a second, small picture of the figure, its camera and its own touches & mouse
    figure/                   (`rail.js`: its trunk and arms on the rail, not in it; `joints.js`: elbows only where a shoulder allows) The player's figure: posed each frame, seen only as the player's shadow (or in the body view)
      steps.js                Its feet, landing on the footfalls of `player.bobPhase` and on the treads, or stepping round while standing; which way the hips face
      places.js               Places on its body, in the world, for what moves to or from it: the pocket on its hips
      nearFace.js             What is held close, before its own face: for its hand, the shadows and the body view
      hands.js                What each hand holds and where (`tuning.handSpots`), how the body turns, leans and crouches for it, going down for what is taken, and following a throw through
      pose.js                 All limbs round those feet: eyes at the camera (seated, hips on the seat), arms swinging or on what is held, legs reaching the feet
      index.js                Its character model as one mesh for the shadow passes; `buildPlayerFigure()`, `updatePlayerFigure()`

  physics/
    world.js                  Rapier init, kinematic boatBody w/ merged deck strips, prop/joint bodies (6-sided hex rolling bucket), speed-gated CCD, overboard water forces, updateAudioMotion() slide/roll/hinge tracking, stepPhysics()
    waves.js                  Analytical 4-component sheltered-water swell height/velocity/slope matching the water vertex shader
    boatPhysics.js            6-DOF buoyancy, wave forcing, hydrodynamic damping, mooring, payload heel, pose interp & frame transforms
    jointForces.js            Boat-relative jointAngle()/jointOmega(), latch transitions, sticky limits
    bodyPush.js               Boat-relative soft torso-vs-lid push, intent-based cabin door push + swing blocking, mass/momentum-tiered prop push & knockback
    jointThrow.js             Throwing a door, hatch or drawer: short limited push that must really move it, else the hand keeps hold
    drawers.js                What only a drawer does: walked shut, in your way while open, settling what is in it, carrying where the notebook starts
    magnets.js                Special interactions: limited pull between a prop's spot and a fixture's, hooks to hang from, plus what grips or stops while connected
    dragHold.js               "dragged" hold class (the chair): upright floor drag, self-righting, step climbing, lift & set-down
    seat.js                   The chair to sit on: where it fits (planSeat()), the hands and legs that move it (stepSeat()), the weight on it
    figure/                   The NPC (active ragdoll), unused for now: aboard only with ?figure=1. Files use only those listed above them
      body.js                 Looking at it: how it is turned, its weight, the floor below and room around
      motion.js               The recordings its muscles follow: standing, walking and turning blended by pace and turn, kept in time with the foot it stands on; getting up (`RISES`)
      steps.js                The braced figure's feet: when and where it steps to catch its weight, feet planted or carried along the recorded walk, legs bent to reach
      walk.js                 Orders (come here, stay) turned into a walk it wants (`go`, `pace`, `spin`, `lookOff`); stops for walls and drops
      state.js                Everything it remembers (`newFigure()`), and going limp, standing, lying back where it started
      hits.js                 What a blow does while it is up: the part hit lets go and jerks, it looks round
      pain.js                 What hurts and where: sore spots, aches, hard landings, recoil
      hands.js                Which sore spot each hand goes to, as far as a person could reach
      fall.js                 Past saving: it goes down with its hands out, then limp
      nurse.js                Holding what hurts: hands laid on it, bent over or curled up
      wriggle.js              Limp, rocking and kicking its way to a clear, safe bit of deck where it can get up
      rise.js                 Getting up by itself: when it may, which recording fits how it lies, the hidden push that follows it, and giving up
      arms.js                 Strength to hold a hand where it is aimed, and never far behind its back
      joints.js               Its joints: limits that push back softly before the hard stop, a weak pull to a bent resting pose while limp, driven to the recordings while braced
      blows.js                Taking a blow: shrugged off, felt, knocked over or out cold
      balance.js              Each step on its feet: when it braces and goes limp, and the limited hidden push that steadies it
      index.js                The only file the rest of the game imports: `initFigure()`, `stepFigure()`, `knockFigure()`, `resetFigure()`, `orderFigure()`, `newFigure()`
    floppy.js                 Floppy objects (the pillow): rigid pieces on springy hinges under one bent skin; `partsOf(prop)` is what body code loops over
    handPhysics.js            PD hand targets, reel-in depth chase, framed hip drift, carry-yaw stabilization, tighter free-prop grip-break, boat-relative damping & joint servos

  interaction/
    handHelpers.js            Dual-hand queries, prop-aware depth bounds, freeHandSide(), setActiveHand(), pair sync, mode cues
    grab.js                   Ray picking, boat-local hatch cutout occlusion, floor reach, oblong assist, smooth far-grab reel-in, grab/release
    pocket.js                 Hip-pocket anchoring (`POCKET_AT`, on the hips of the player's figure however it stands or sits; leaning out, things pass just over it), critically-damped spring anims, live tracking, interruptible aborts, retrieval
    throw.js                  Pull-close full-range high-speed throw detector, boat-velocity-inheriting launcher, scroll/pinch depth target
    clutch.js                 Grab modes (window-wipe first / table-wipe / rotate; "clutch" in the code, after an older gesture), player-yaw-space tool turning, free vs constrained soft bounds, torque
    heldUp.js                 Held up: things that come before the eyes when pulled in (`tuning.heldUp`), and turn to face them
    reading.js                Reading: the notebook opens held up, comes square before the eyes on whole lines, its pages turn and fall; what ends it
    writing.js                Writing: the text at the pen, strokes and when a letter is finished, keys typed
    letters.js                Which letter some strokes make, and the strokes that are no letters
    letterPairs.js            How likely each letter is after another
    penOnPage.js              Where the pen is seen while it can write: its point is the text cursor
    cues.js                   3D mode cue shape, sized to the held object, DOM grab reticles, in-reach pulse highlight
    orders.js                 A lone tap on the figure with empty hands: come here, and again: stay
    use.js                    Use: a lone tap (or F) on a held object that has a function of its own

  input/
    keyboard.js               WASD/arrows, R grab-mode motion, T grab-mode change, Q/E hand switch, M audio mute, Enter/Space start
    mouse.js                  Pointer-lock look, pitch clamp, window pointerup, wheel control
    touchGestures.js          Pair double-tap recogniser, double-tap grab/release, pinch/spread vs two-finger swipe with breakout
    pointerEvents.js          Stage pointerdown/move/up/cancel dispatch, two-finger swipe deltas, breakout hook
    joystick.js               Floating joystick (#joystickZone bounds both touchdown and leash), delayed reveal, tap pass-through, selection guards
    touchRecovery.js         Releases touches whose lift was lost (checked against TouchEvent.touches; all on blur/hide)
    bookInput.js              The screen while a book is read: page corners, shutting and pocketing by two fingers or the wheel, letters drawn with the pen; everything else off
```

## State Ownership

All mutable cross-module state lives on plain exported objects in `src/state/`:

| Module | Export | Owns |
| --- | --- | --- |
| `src/state/runtime.js` | `runtimeState` | `errorBox`, `reducedMotion`, `coarsePointer`, `started`, `lastInputTouch`, `lastT`, `elapsed` |
| `src/state/scene.js` | `sceneState` | Three.js renderer/scene/`boatRoot`/`boat`/`boatWorldParts`/camera/RT, lights, shadow map, retro pass, `water`, `waterMat`, `deckMesh`, `flagGroup`, `playerFigure`, lamp uniforms/map/cameras, `shadowQuality`, `lightShafts`, `shaftDust`, cues, `textures`, `materials` |
| `src/state/boat.js` | `boatState` | `pos`, `quat`, `prevPos`, `currPos`, `prevQuat`, `currQuat`, `renderPos`, `renderQuat`, `linVel`, `angVel`, `waveTime`, `seaCalm`, `manualPoseLock`, `inPhysicsStep`, `roll`, `pitch`, `yaw`, `buoyancyPoints`, `propPrevDeckVy` |
| `src/state/player.js` | `player` | `x`, `z`, `yaw`, `pitch`, `vx`, `vz`, `knockVx`, `knockVz`, `walking`, `bobPhase`, `stride`, `bobAmp`, `bobTimer`, `bobY`, `peek`, `sit`, `figure`, `feetY` (set each frame from `standingLevelY()`; boat-local coordinates; transformed via `playerFeetWorld()`) |
| `src/state/world.js` | `worldState` | `colliders`, `props`, `constrainedInteractables`, `figure`, `magnets`, `lantern`, `lighter`, `oilBottle`, `compass`, `notebook`, `pen`, `grabOccluders`, `HULL_STATIONS` |
| `src/state/physics.js` | `physicsState` | `ready`, `world`, `boatBody`, `playerBody`, `acc`, `eventQueue`, `colliderMeta` (plus `GROUPS_*` bitmasks incl. `GROUPS_PROP_RIM`) |
| `src/state/hands.js` | `handState` | `hands`, `activeHand`, `pockets`, `pocketAnims`, `pocketScaleLastT`, `pocketRetrieveGuardUntil`, `grabCooldownUntil`, `wheelDepthGuardUntil` |
| `src/state/input.js` | `inputState` | `keys`, `locked`, `startOverlay`, `lookPointer`, `lookLast`, `downPos`, `dragged`, `tapPointers`, `touchPointers`, `twoTouch`, `pairTapCandidate`, `pairTapSeq`, `joyTouches`, `joyPointer`, `lastTap`, `desktopGrabPointer`, `desktopGrabHold`, `grabPointerIds`, `wheelRetrieval`, `joystickZone`, `joystick`, `joyKnob`, `joyOrigin`, `joyRevealed`, `joyRevealTimer`, `joyResetPosTimer`, `joyVec`, `joyFadeTimer` |
| `src/state/audio.js` | `audioState` | `supported`, `ctx`, `unlocked`, `started`, `muted`, `backgrounded`, `decodePromise`, `buffersReady`, `boatDecodePromise`, `boatBuffersReady`, `impactDecodePromise`, `impactBuffersReady`, `continuousDecodePromise`, `continuousBuffersReady`, `playerDecodePromise`, `playerBuffersReady`, `decodedCount`, `decodeErrors`, `buffers`, `lastVariant`, `buses` (incl. `worldContinuousBus`), `bedNodes`, `loops`, `creaks`, `impacts`, `continuous`, `player`, `cabinDoorRef`, `insideLatched`, `metrics` |

## Boot Order (`src/main.js`)

1. `initRuntime()` (error listeners, Three.js check, disable color management, media flags)
2. `initRenderer()`, `initPs1AndShadows()`, `initRetroPass()`, `initTexturesAndMaterials()`
3. `buildWaterAndHull()`, `buildSuperstructure()` (calls `buildDeckhouseAndCabin()`, `buildFurniture()`, `buildLightShafts()`), `buildFunnelAndRoofGear()`, `buildAftMast()`, `buildDeckGear()`, `buildInteractables()`, `buildProps()`, `buildFigure()`, `buildFenders()`
4. `buildPlayerFigure()`, `initModeCue()`, `initGrabReticles()`
5. `buildGrabOccluders()` (**must** run after all boat geometry and props are added to `sceneState.boatRoot`), then `mergeShadowCasters()`
6. `initPhysics()` (async Rapier WASM init -> `setupPhysics()`, creates `boatBody`, merged deck strips, prop/joint bodies, calls `initBoatPhysics()`)
7. `initStartFlow()`, `initKeyboard()`, `initMouse()`, `initPointerEvents()`, `initJoystick()`, `initTouchRecovery()`, `initAudioSystem()`
8. `bindResize()` (runs `onResize()` immediately)
9. `installTestHook()` (activates only when `?test=1`)
10. Initial `syncCameraAndShadow()` placement and first `animate()` frame

## Per-Frame Loop (`animate()`)

1. Clamp `dt <= 0.05`, `watchFrameTime()` (shadow quality steps down while frames are slow), advance `runtimeState.elapsed`
2. `updatePlayer(dt)`
3. `updateHandDepth(dt)`
4. `updatePocketAnims(now)`
5. `updateHeldTargetVelocity(dt)`
6. `stepPhysics(dt, prevPlayerX, prevPlayerZ)` (fixed 60 Hz, max 3 substeps; runs `stepBoatBuoyancy()`, `applyWaterForces()` + splashes, `world.step(eventQueue)`, contact force impact drain, joint limit slams & `updateAudioMotion()` inside `boatState.inPhysicsStep`)
7. `syncBoatVisual()` (interpolates `sceneState.boatRoot` and updates water shader `uWaveTime` / `uWaveAmpScale`)
8. `syncCameraAndShadow()` (honest eye height + 35% yaw-invariant partial boat roll/pitch follow; 0% under `seaCalm`)
9. `updateAudio(dt)` (ticks MP3 crossfade loops, updates spatial ambience, roll-reactive lap swell, footsteps, pocket rustles & latch clicks, hull creaks, footstep knocks, world/continuous bus gains, drag/roll/hinge loops & cabin/door filters, refreshes `?audioDebug=1` telemetry)
10. `poseActivePocketAnims()` (re-anchors scrubbing items to the interpolated boat pose)
11. `syncPropMeshes()`, `updateReading(dt)` (moves the notebook before the eyes while read), `updatePen(dt)` (the pen onto its page), then `updatePlayerFigure(dt)` (its hands go where held objects now are); with `?body=1`, `aimBodyView(dt)` before the shadows and `drawBodyView()` after the normal view is on the screen
12. `updateGrabCue()`
13. Flag sway (unless `reducedMotion`)
14. `updateLightShafts()` (dust drift), `updateLampLight()` (lamp place, flicker), then `renderShadowMap()` (sun, then the lantern's sides)
15. Render `scene` -> 240p `rt`
16. Render `finalScene` (retro upscale/dither pass) -> screen

## Mechanic-to-File Lookup

| Mechanic | Primary Files |
| --- | --- |
| Dual-hand state & switching / passing | `src/state/hands.js`, `src/interaction/handHelpers.js` |
| Grabbing, occlusion, floor reach, oblong assist | `src/interaction/grab.js` |
| Hip pocketing & retrieval scrub | `src/interaction/pocket.js` |
| Pull-push throw gesture & boat-velocity launch (doors and hatch: limited push) | `src/interaction/throw.js`, `src/physics/jointThrow.js` |
| Grab modes (rotate / window / table), player-yaw tool turning & bounds | `src/interaction/clutch.js` |
| Mode cue, grab reticles, reach pulse | `src/interaction/cues.js` |
| Spring-damper physics hand, carry-yaw stabilization & servos | `src/physics/handPhysics.js`, `src/physics/world.js` |
| `"dragged"` hold class (the chair): upright floor drag, lift/set-down by hand height, self-righting, step climbing | `src/physics/dragHold.js`, `src/config/interaction.js` (`DRAG_*`), `src/config/cabin.js` (`stepSurfaceY()`) |
| Special interactions (magnets): the chair wedged under the cabin door handle | `src/config/magnets.js`, `src/physics/magnets.js`, `src/audio/impacts.js` (`notifyMagnet*`), [design notes](docs/special-interactions.md) |
| Fore hatch & cabin door geometry/joints | `src/world/interactables.js`, `src/physics/jointForces.js` |
| Cabin & companionway: player walks a smooth slope (`standingLevelY()`), props hit real stepped colliders | `src/config/cabin.js`, `src/world/cabin.js`, `src/player/movement.js`, `src/physics/world.js` |
| Cabin furniture: bunk, counter, funnel casing, table, shelf, the drawer unit's case (fixed); the chair (loose prop); fiddles; `"bedding"` surface thumps and brushes instead of the prop's own sound | `src/config/furniture.js`, `src/world/furniture.js`, `src/world/props.js`, `src/physics/world.js`, `src/audio/impacts.js`, `src/audio/continuous.js` |
| Mug & can (small tinware: pocketable, `sound: "tin"`, scaled-down wrist torque, `rollRadius` for rolling sound; the mug's grip is `level`) | `src/world/props.js`, `src/interaction/handHelpers.js` (`gripPitch()`), `src/audio/impacts.js`, `src/audio/continuous.js` |
| Drawers (`preset: "drawer"`, prismatic: `slides()`, so angle and speed are metres and m/s; `colliderSpecs` for the box; dry friction holds them in the swell; meet loose things only, never the case) and the notebook (`sound: "book"`, `startsIn` puts it back in its drawer) | `src/config/drawers.js`, `src/world/drawers.js`, `src/physics/drawers.js`, `src/physics/jointForces.js`, `src/physics/handPhysics.js` (hand pulls level), `src/player/movement.js`, `src/audio/continuous.js`, `src/audio/impacts.js`, `src/audio/playerSounds.js` |
| Things in an open drawer come before the drawer: a tap or click on its inside takes the nearest thing within `ITEM_FIRST` px; its front, and its inside further from anything, take the drawer. The in-reach glow follows the same rule | `itemFirst()` in `src/interaction/grab.js`, `src/config/interaction.js`, `src/interaction/cues.js` |
| Use, lantern oil and lighter (`worldState.lantern`: `lit`, `oil`, `glow`; `worldState.lighter`). The lantern is only as bright as `glow`; `lit` says whether it burns | `src/interaction/use.js`, `src/physics/fire.js`, `src/render/lighterFlame.js`, `src/render/lampLight.js`, `src/config/lantern.js`, `src/config/lighter.js`, `src/input/touchGestures.js`, `src/input/keyboard.js` |
| Oil bottle (`worldState.oilBottle`; `prop.tip` turns the grip servo's upright hold over). Filling never lights the lantern, lighting never fills it | `src/physics/pour.js`, `src/render/oilStream.js`, `src/config/oilBottle.js`, `src/physics/handPhysics.js` |
| Compass (`worldState.compass`) and holding up (`tuning.heldUp`: `from` which depth, `slack`, `below` the middle of the view, m; `hold.heldUp`, `hold.turnedUp`) | `src/interaction/heldUp.js`, `src/physics/compass.js`, `src/config/compass.js`, `src/physics/handPhysics.js`, `src/world/props.js` |
| The view zooms in on a book read (`notebook.zoom`, `notebook.away`; `sceneState.viewFov` is the view without it): held 35 cm off, nearer where a wall or table is in the way, a line of the page stays a line of the picture. Not with reduced motion | `src/interaction/reading.js` (`zoom()`, `roomAhead()`), `src/config/book.js` (`READING`) |
| What is held close is held before the figure's own face, when that is away from the camera (bent over a drawer): only for its hand, the shadows and the body view. `drawAsHeld()` moves it for those passes and back | `src/player/figure/nearFace.js`, `src/main.js`, `src/config/figure.js` (`faceNear`, `faceFar`, `faceOff`) |
| Reading (`worldState.notebook`: `reading`, `up`, `lid`, `spread`, `pages`, `turning`). Its body stays held up in the hand; only what is drawn is moved. The picture's width is always even, or a page would not lie dot for dot on it | `src/interaction/reading.js`, `src/input/bookInput.js`, `src/world/notebook.js`, `src/render/bookPages.js`, `src/render/renderer.js`, `src/config/book.js`, [design notes](docs/book-design.md) |
| Writing (`worldState.pen`: `page`, `at`, `caps`, `strokes`; the text is `worldState.notebook.pages`). Only with the notebook read and the pen in the other hand. Only capital shapes are known | `src/interaction/writing.js`, `src/interaction/letters.js`, `src/interaction/penOnPage.js`, `src/input/bookInput.js`, `src/input/keyboard.js`, `src/config/pen.js` |
| Where the eyes are: `EYE` over the feet, plus `peekWorld()` (neck, peeking, sitting). The neck moves them by the gaze alone, never by what the body does; a held door or drawer is measured without it (`hold.lean.neck`) | `src/player/neck.js`, `src/player/peek.js`, `src/config/boat.js` (`NECK_TO_EYES`), `src/player/figure/pose.js` |
| Peeking over the rail (`player.peek`: `x`, `y`, `z` eyes from upright, `by` 0..1, `over` the gaze came across the sea; `hold.outboard`, `hold.beyond`). Feet and solid body stay | `src/player/peek.js`, `src/config/peek.js`, `src/world/hull.js` (`bulwarkAlong()`, `bulwarkAt()`, `insideBulwark()`, `railTopNear()`), `src/player/silhouette.js`, `src/interaction/grab.js` (`eyePos()`), `src/physics/handPhysics.js`, `src/player/movement.js`, `src/player/figure/`, [design notes](docs/peek-design.md) |
| Peeking into a drawer (`player.peek.drawer`: the same, `into` its row or null, `full` where the eyes go; `hold.lean` where they were as something was taken). `bodyPeek()` is whichever the body bends for | `src/player/drawerPeek.js`, `src/config/peek.js` (`DRAWER_PEEK`), `src/physics/handPhysics.js`, [design notes](docs/peek-design.md) |
| Sitting on the chair (`player.sit`: `phase`, `by` how far down it is meant to be, `low` how far it is, `x`/`y`/`z` eyes from upright, `chair`, `want` where it is being moved). The chair's Use. While `want` is set, `stepSeat()` moves it instead of the hand; seated it is a loose prop with the player's weight on it. The player's figure follows `sit` too (`face`: the way its hips and feet stay). Lost overboard, the chair is set straight down in its place, partly under the table (`tuning.startsUnder`). `releaseGrace` keeps the body and the chair out of each other's way until clear; the table stays solid (`bodyRadius()`) | `src/player/sit.js`, `src/physics/seat.js`, `src/config/sit.js`, `src/interaction/use.js`, `src/player/movement.js`, `src/player/silhouette.js`, `src/player/figure/`, `src/interaction/grab.js`, `src/audio/playerSounds.js`, [design notes](docs/sitting-design.md) |
| Panes that tink: `hitWindow()` finds hits on a porthole or the door's pane, `playWindowHit()` sounds them | `src/physics/world.js`, `src/audio/impacts.js`, `src/config/cabin.js` (`DOOR_PANE`) |
| The figure, limp: every limb is its own free prop, so grabbing, water and shoving work per limb and each hand can hold a different one. Shared, for any prop in several parts (`prop.whole`): `heldAsWhole()`, `sameThing()`, respawn, one drag sound (hips), no CCD (it pulls joints apart). A hand pulls it with a fixed strength (`prop.hand`), and the pull slows your walk (`tuning.pullLoad`); it stretches further before slipping from a hand (`tuning.breakDist`, `strainDist`, `strainTime`) | `src/config/figure.js`, `src/world/figure.js`, `src/physics/figure/joints.js`, `src/physics/world.js`, `src/physics/handPhysics.js`, `src/physics/bodyPush.js`, `src/player/movement.js`, [design notes](docs/figure-design.md) |
| The figure, braced (`worldState.figure.braced`, `brace` 0..1): starts when held up straight with a foot on the floor; ends by a blow, a lean, or losing the floor. Joints aim for the recorded pose, plus a limited hidden push that is firmer the longer nothing upsets it (`sure` 0..1) | `src/config/figure.js` (`FIGURE_BRACE`, `FIGURE_STEADY`), `src/physics/figure/balance.js`, `src/physics/figure/joints.js` |
| The figure staggering (`figure.step`, `striding`, `stagger`, `steps`): steps when its weight heads past its feet, tidies its feet once steady, goes limp after too many. Walking, it only catches itself when it is off from where the recording has it | `src/config/figure.js` (`FIGURE_STAGGER`), `src/physics/figure/steps.js`, `src/physics/figure/balance.js` |
| The figure hit (`figure.hits`, `blow`) or falling (`figure.fall`): the part struck goes loose and is jerked, harder hits make it look round for a second, stagger with its arms out (`motion.arms`), or fall reaching for the deck for about half a second before it goes limp; the hardest make it limp at once | `src/config/figure.js` (`FIGURE_HIT`, `FIGURE_FALL`, `FIGURE_BRACE`), `src/physics/figure/hits.js`, `src/physics/figure/blows.js` |
| The figure in pain (`figure.pain`: `sores` worst first, each with `left` it hurts and `ache` wearing off over minutes, `hands`, `jolt`, `down` lying curled up, `low`, `slow`, `shaken`, `cold`): what a loose object brings, times where it lands and `tuning.hurts`, is how much it hurts; against the floor or a wall, how fast that part was stopped (`landed`). Its hands keep to the worst spots they can reach (`chooseHands`), and no arm goes far behind its back (`keepNatural`). It steps back, holds up to two spots (palm and spot pull at each other), bends or curls, gets up and walks with a hand on what aches | `src/config/figure.js` (`FIGURE_PAIN`, `FIGURE_LAND`, `FIGURE_NURSE`, `FIGURE_NATURAL`), `src/physics/figure/pain.js`, `src/physics/figure/hands.js`, `src/physics/figure/nurse.js`, `src/physics/figure/arms.js`, `src/physics/figure/blows.js` |
| The figure getting up (`figure.rise`, `lie`, `resting`, `tall`): after lying still a while, unless it still lies where it started untouched (`resting`), hangs over the rail, or has no headroom. It follows the recording (back, front, side, or mirrored) that starts most like it lies, slower when hindered. Only loose objects can knock it down meanwhile | `src/config/figure.js` (`FIGURE_RISE`), `src/physics/figure/rise.js`, `src/physics/figure/motion.js` (`showRise`), `src/assets/motion/figure.json` |
| The figure wriggling loose (`figure.wriggle`, `rounds`, `tried`, `rolled`, `stuck`, `failed`, `gaveUp`): where it cannot get up, it rolls to the nearest safe clear spot; keeps still when over 40% of it hangs over the sea | `src/config/figure.js` (`FIGURE_WRIGGLE`), `src/physics/figure/wriggle.js`, `src/physics/figure/rise.js` |
| The figure's recorded motion (`figure.motion`: `walk`, `turn`, `phase`, `legs`, wanted limb turns and foot places; `figure.carry` the foot in the air, `figure.planted` where each foot stands) | `src/assets/motion/figure.json`, `src/config/figure.js` (`FIGURE_MOTION`), `src/physics/figure/motion.js`, `src/physics/figure/joints.js` (`follow`), `src/physics/figure/steps.js`, `tools/figureMotion.mjs` |
| The figure walking to an order (`figure.order`, `go`, `spin`, `arrived`, `blocked`): a lone tap toggles come / stay; it turns, walks, curving a little to stay on course, stops at arm's length and waits when something is in the way | `src/config/figure.js` (`FIGURE_WALK`), `src/physics/figure/walk.js`, `src/physics/figure/steps.js`, `src/interaction/orders.js`, `src/input/touchGestures.js` (`noteTap`), `src/input/pointerEvents.js` |
| The player's figure (`player.figure`: `steps`, `hands`, `pose`): casts the player's shadow, moves nothing. Its hands follow held objects once those are placed for the frame; the body leans and crouches along, off the camera if need be, stopped by walls and bulwarks (colliders not marked `low`). A throw marks its hold `thrown` for the follow-through; until pocketing has finished, the hand stays with `pocketAnims[side].hold`. Walking, a foot lands on each footfall; standing, feet stay planted until the body has turned or moved off them | `src/player/figure/`, `src/config/figure.js` (`PLAYER_FIGURE`), `src/figure/`, [design notes](docs/figure-design.md) |
| Step length (`player.stride`): 1 m at a full walk ahead, shorter when slow, sideways or backwards; bob, footsteps and the figure's feet all follow it | `src/config/boat.js` (`STRIDE_*`), `src/player/movement.js` (`strideNow()`) |
| Walking the companionway: at most 1.2 m/s, one footfall per tread mid-tread, a full bob going down and half going up | `src/config/cabin.js` (`STAIR_*`, `stairCount()`), `src/player/movement.js` |
| Lantern: `tuning.grabAt` (held by the handle), `tuning.hangs` (weight carried at the grip), `worldState.lantern.lit`; hangs by a joint from a `hook` magnet | `src/world/props.js`, `src/config/lantern.js`, `src/physics/magnets.js`, `src/physics/handPhysics.js`, `src/render/lampLight.js` |
| Pillow (floppy: `tuning.floppy`, `prop.pieces`, `prop.hinges`, `prop.skin`; `prop.body` is the piece in the hand, else the middle one; `sound: "bedding"`). Weight, limpness and colour are the colliders' mass (with `prop.mass`), `hinge.configureMotorPosition` and `cueMats[0]`, all changeable while running | `src/physics/floppy.js`, `src/world/props.js`, `src/config/furniture.js`, `src/physics/world.js`, `src/interaction/grab.js`, `src/interaction/throw.js` |
| Body push vs hatch/door/props, door swing blocking, weight tiers (tiny/light/heavy), passive shin-stop, momentum knockback & heavy slow yielding | `src/physics/bodyPush.js`, `src/physics/jointForces.js`, `src/player/movement.js`, `src/config/interaction.js` |
| Bucket (6-sided hex rolling collider, held-disabled rim), crate, 5-box wrench, calm-sea friction, buoyancy & speed-gated CCD | `src/world/props.js`, `src/physics/world.js`, `src/state/physics.js`, `src/config/sea.js`, `src/config/interaction.js` |
| 6-DOF boat buoyancy, mooring, weight-shift heel & coordinate frames | `src/physics/boatPhysics.js`, `src/physics/waves.js`, `src/state/boat.js`, `src/config/sea.js` |
| Overboard float/sink buoyancy & moving-deck respawn | `src/physics/world.js`, `src/world/props.js` |
| Player sea-legs footing (~1.5° deadzone), slope bias & 35% partial camera follow | `src/player/movement.js`, `src/player/silhouette.js`, `src/interaction/grab.js`, `src/physics/handPhysics.js`, `src/interaction/throw.js` |
| Touch gestures, two-finger swipe, breakout & pair double-taps | `src/input/touchGestures.js`, `src/input/pointerEvents.js` |
| Mobile floating joystick, zone & selection guards | `src/input/joystick.js`, `src/styles.css`, `src/config/interaction.js` |
| Lost-touch recovery (stuck joystick, ghost look/pinch fingers) | `src/input/touchRecovery.js` |
| Audio foundation, spatial surroundings, roll-reactive creaks/lap swell, deck knocks, material impacts/slams/splashes, continuous prop drag/bucket roll/hinge creaks, footsteps/pocket rustles/latch clicks, cabin/door muffling & `?audioDebug=1` tuner | `src/audio/engine.js`, `src/audio/surroundings.js`, `src/audio/boatCreaks.js`, `src/audio/impacts.js`, `src/audio/continuous.js`, `src/audio/dragBed.js`, `src/audio/playerSounds.js`, `src/audio/debugPanel.js`, `src/audio/index.js`, `src/config/audio.js`, `src/state/audio.js`, `src/physics/boatPhysics.js`, `src/physics/world.js`, `src/assets/sounds/README.md` |
| Light shafts & dust (hands reach through them: `userData.intangible` keeps a mesh out of `grabOccluders`) | `src/world/lightShafts.js`, `src/config/lightShafts.js` |
| PS1 shaders, GPU water swells, shadows, dither, retro post pass | `src/render/ps1Material.js`, `src/render/lampLight.js`, `src/render/shadowCasters.js`, `src/render/glsl.js`, `src/render/retroPass.js`, `src/world/hull.js` |
