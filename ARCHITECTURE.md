# Out-At-Sea Architecture

Where things are. **Search this file** (`grep -i pocket ARCHITECTURE.md`), then read the header of the files it names: every file under
`src/` starts with what it does and the settings and fields it goes by. To see those of a whole folder:

```sh
grep -A6 '@module' src/physics/*.js
```

## Source and build

- `npm run dev` serves `src/index.html` through Vite, with `/vendor/three.min.js` and `/vendor/rapier.min.js` from `vendor/`.
- `npm run build` makes one classic script of `src/main.js` and writes it with the CSS, Three.js, Rapier (WASM included), pictures and
  sounds into `./index.html`, which runs from `file://`, GitHub Pages and Muse Space.
- `src/assets/motion/figure.json` is made by `tools/figureMotion.mjs`, with `tools/motion.mjs`, from motion-capture recordings. Change it there.
- `.ignore` and `.rgignore` keep `./index.html`, `vendor/`, `node_modules/` and `package-lock.json` out of searches.

## Folders of `src/`

| Folder | What is in it |
| --- | --- |
| `main.js`, `startFlow.js`, `testHook.js`, `perfReadout.js`, `pinchRecorder.js`, `knotRecorder.js`, `recorderPanel.js` | Boot and frame loop; the start menu; `?test=1`; `?perf=1`; `?pinches=1`; `?knots=1` |
| `lib/` | Bridges to the vendored Three.js (r186) and Rapier; small sums (`maths.js`, `pose.js`) |
| `config/` | Sizes, places and tuning, one file per subject. No behaviour |
| `state/` | All mutable state shared between modules, on plain exported objects: `runtimeState`, `sceneState`, `boatState`, `player`, `worldState`, `physicsState`, `handState`, `inputState`, `audioState`. Fields are described there |
| `world/` | Builds the boat, furniture, fixtures and loose things |
| `physics/` | Rapier, the boat afloat, the hand's pull, joints, and what objects do by themselves |
| `physics/figure/` | The NPC, paused |
| `interaction/` | What the hands do: grab, pocket, throw, use, read, write |
| `input/` | Keyboard, mouse and touch turned into those |
| `player/` | Walking, sitting, peeking and the eyes; `player/figure/` is the player's figure |
| `figure/`, `character/` | Shape and recordings both figures share; how the player's figure looks |
| `render/` | Shaders, shadows, lamplight, the pages, the retro pass |
| `audio/` | Sounds, one file per kind, behind `audio/index.js` |

## How systems talk

- What is so for a while is a field in `state/`; whoever minds looks at it (audio watches holds, latches, streams and flames this way).
- Who holds what, and what is in a pocket, is asked in `interaction/holds.js`, which knows nothing of how it got there.
- What just happened is told with `tell()` and heard with `listen()`, at once and in order; the list is the header of `state/events.js`.
- `physics/`, `interaction/` and `player/` never import `audio/`, and `audio/` never asks a thing for its name nor changes anything but its own; `test:parity` checks all three.
- What a thing is, sounds like and does with others is data it brings along: its tuning (`registerProp()`: `sound`, `material`, `use`, `douse`, `pocketsFrom`, `comesBack`), its row in `config/fixtures.js`.

## Boot order (`src/main.js`)

1. `initRuntime()` (error listeners, Three.js check, disable color management, media flags)
2. `initRenderer()`, `initPs1AndShadows()`, `initRetroPass()`, `initTexturesAndMaterials()`
3. `buildWaterAndHull()`, `buildSuperstructure()` (calls `buildDeckhouseAndCabin()`, `buildFurniture()`, `buildLightShafts()`), `buildFunnelAndRoofGear()`, `buildAftMast()`, `buildDeckGear()`, `buildInteractables()`, `buildDrawers()`, `buildStove()`, `buildProps()`, `buildTins()`, `buildPuddles()`, `buildRopes()`, `buildTyingPlaces()`, `buildFigure()`, `buildFenders()`
4. `buildPlayerFigure()`, `initModeCue()`, `initGrabReticles()`
5. `buildGrabOccluders()` (**must** run after all boat geometry and props are added to `sceneState.boatRoot`), then `mergeShadowCasters()`
6. `initPhysics()` (async Rapier WASM init -> `setupPhysics()`, creates `boatBody`, merged deck strips, prop/joint bodies, calls `initBoatPhysics()`)
7. `initStartFlow()`, `initKeyboard()`, `initMouse()`, `initPointerEvents()`, `initJoystick()`, `initTouchRecovery()`, `initAudioSystem()`
8. `bindResize()` (runs `onResize()` immediately)
9. `installTestHook()` (activates only when `?test=1`)
10. Initial `syncCameraAndShadow()` placement and first `animate()` frame

## Per-frame loop (`animate()`)

1. Clamp `dt <= 0.05`, `watchFrameTime()` (shadow quality steps down while frames are slow), advance `runtimeState.elapsed`
2. `updatePlayer(dt)`, `updateHandDepth(dt)`, `updatePocketAnims(now)`, `updateHandOverHand(now)`, `updateHeldTargetVelocity(dt)`
3. `stepPhysics()`: fixed 60 Hz, at most 3 substeps, each with buoyancy, water forces, `world.step()`, impacts and slams
4. `syncBoatVisual()`, then `syncCameraAndShadow()` (eye height, and 35% of the boat's roll and pitch)
5. `updateAudio(dt)`
6. `poseActivePocketAnims()` (onto the boat as it is drawn now), `syncPropMeshes()`
7. `updateReading(dt)` (the notebook before the eyes), `updatePen(dt)` (the pen onto its page), then `updatePlayerFigure(dt)`: its hands go where held objects now are. With `?body=1`, `aimBodyView(dt)` before the shadows and `drawBodyView()` after the normal view
8. `updateGrabCue()`, flag sway
9. `updateLightShafts()`, `updateLampLight()`, then `renderShadowMap()` (sun, then the lantern's sides)
10. `warmUp()`, once; the scene at 240 lines, then the retro pass onto the screen

## Where is it?

Files are under `src/`. "Note" is the design note in `docs/` with what was agreed, tried and turned down.

| Mechanic | Files | Note |
| --- | --- | --- |
| Two hands, switching and passing | `state/hands.js`, `interaction/holds.js` (who holds what: ask here), `interaction/handHelpers.js` | |
| Grabbing, what blocks it, reach to the floor | `interaction/grab.js`, `config/interaction.js` | |
| A thing in an open drawer before the drawer | `interaction/grab.js` (`itemFirst()`), `interaction/cues.js` | drawers-design |
| Where a hand has what it holds: aim and place, over the rail | `interaction/handPlace.js` | peek-design |
| How a gripped thing sits in the hand | `interaction/gripPose.js` | |
| The hand's pull on what it holds, carry yaw | `physics/handPhysics.js` | |
| Pocket: in, out, what is in it, where it is | `interaction/pocket.js`, `player/figure/places.js` | player-figure |
| Throwing loose things; doors, hatch, drawers | `interaction/throw.js`; `physics/jointThrow.js` | special-interactions |
| Grab modes: wipe, table, rotate | `interaction/clutch.js` | |
| Mode cue, reticles, glow in reach | `interaction/cues.js` | |
| Chair dragged, lifted, set down (`"dragged"`) | `physics/dragHold.js`, `config/interaction.js` (`DRAG_*`) | cabin-design |
| Chair wedged under the door handle; magnets, hooks | `config/magnets.js`, `physics/magnets.js`, `config/oneShots.js` (its click) | special-interactions |
| Hatch and cabin door | `world/interactables.js`, `physics/jointForces.js` | |
| Cabin and companionway, floor height | `config/cabin.js` (`standingLevelY()`, `stepSurfaceY()`), `world/cabin.js`, `player/movement.js` | cabin-design |
| Furniture | `config/furniture.js`, `world/furniture.js` | cabin-design |
| Loose things: every prop and its tuning | `world/props.js`, `physics/world.js` (bodies, respawn) | cabin-design |
| Pillow (floppy) | `physics/floppy.js` | cabin-design |
| Drawers | `config/drawers.js`, `world/drawers.js`, `physics/drawers.js`, `physics/jointForces.js` | drawers-design |
| Adding a door, hatch, drawer, wheel or lever | `config/fixtures.js`, `defineConstrained()` in `world/interactables.js` | |
| Use: a tap on what is held (`use` in its tuning) | `interaction/use.js`, `input/touchGestures.js`, `input/keyboard.js` | drawers-design |
| Lantern: held, hung, its oil and flame | `config/lantern.js`, `world/props.js`, `physics/fire.js`, `physics/magnets.js` | drawers-design |
| Lamplight, dotted shadow edges, shadow quality | `render/lampLight.js`, `config/lantern.js` | drawers-design |
| Tool in the hand drawn to its place | `config/drawing.js`, `physics/drawing.js` | special-interactions |
| Lighter, and what it can light | `config/lighter.js`, `physics/lighter.js` (`addWick()`), `render/lighterFlame.js` | drawers-design |
| Stove: wheel, fire, smoke | `config/stove.js`, `world/stove.js`, `physics/fire.js`, `render/stoveFire.js` | galley-design |
| Sink, tap, kettle; heat, steam | `config/water.js`, `world/sink.js`, `world/kettle.js`, `physics/water.js`, `physics/heat.js`, `render/water.js`, `render/puffs.js` | galley-design |
| Kettle's lid; kettle over the mug | `physics/kettleLid.js`; `physics/kettlePour.js`, `physics/overVessel.js` (geometry shared with the tins) | galley-design |
| Vessels: water in kettle, mug and bucket, spilling, puddles | `config/vessels.js`, `physics/vessels.js`, `physics/hollow.js` (its geometry), `physics/liquids.js`, `physics/streams.js` (all that falls), `render/streams.js`, `render/vesselWater.js`, `world/puddles.js` | galley-design |
| Hauling and paying out, hand over hand | `config/handOverHand.js`, `interaction/handOverHand.js`, where they differ `interaction/haul.js`, `interaction/payout.js`; `interaction/ropeInHands.js` | rope-design |
| Hand that leads what it holds to the hip | `physics/handLead.js` | rope-design |
| What is tied to what, and so not lost overboard | `physics/chain.js` | rope-design |
| Where a tied rope is taut, a load hauled on it | `physics/tether.js`, `interaction/ropeInHands.js` | rope-design |
| Knots, tying places (rows of data); bollards, rings | `config/knots.js`, `world/knots.js`, `physics/knots.js`; `config/mooring.js`, `world/rings.js` |
| Coil: made, loosened, as seen | `world/coil.js`, `physics/coil.js`, `render/ropeRoll.js` | rope-design |
| A hand ties and unties | `interaction/tying.js` | rope-design |
| Ropes, each a row of data: segments, joints, hands on it, its skin | `config/rope.js`, `world/rope.js`, `physics/rope.js`, `render/ropeSkin.js` | rope-design |
| Coffee and tea: tins, powder, brewing | `config/tins.js`, `world/tins.js`, `physics/scoop.js`, `render/powder.js`, `physics/vessels.js` | galley-design |
| Oil bottle, filling | `config/oilBottle.js`, `physics/pour.js`, `render/oilStream.js` | drawers-design |
| Compass; held up before the eyes; drinking | `config/compass.js`, `physics/compass.js`; `interaction/heldUp.js`, `physics/drinking.js` | drawers-design, galley-design |
| Reading, zoom, turning pages | `interaction/reading.js`, `input/bookInput.js`, `world/notebook.js`, `render/bookPages.js`, `config/book.js` | book-design |
| Writing, drawing, ink, the pad, the pen | `interaction/writing.js`, `interaction/scribbleLines.js`, `interaction/ink.js`, `render/writingPad.js`, `interaction/penOnPage.js`, `input/bookInput.js`, `config/pen.js` | book-design |
| Where the eyes are, which way they look; camera; neck | `player/eyes.js`; `player/neck.js`; `config/boat.js` (`EYE`) | player-figure |
| Where the feet are | `player/silhouette.js` | |
| Peeking over the rail; into a drawer | `player/peek.js`; `player/drawerPeek.js`; `config/peek.js` | peek-design |
| The rail's outline, what keeps you aboard | `world/hull.js` (`keepInside()`, `insideBulwark()`, `bulwarkAt()`), how wide the deck is: `world/hullShape.js` | |
| Sitting | `player/sit.js`, `physics/seat.js`, `config/sit.js` | sitting-design |
| Player's figure: body, feet, shadow | `player/figure/` (`pose.js`, `trunk.js`), `config/figure.js` (`PLAYER_FIGURE`) | player-figure |
| Its arms: any pose; on the rail; what a shoulder allows | `player/figure/arm.js`; `capHand.js`; `joints.js` | player-figure |
| Its look, the Character screen | `character/`, `assets/character/README.md` | player-figure |
| Body view (`?body=1`) | `player/bodyView.js` | player-figure |
| NPC (`?figure=1`) | `physics/figure/`, `world/figure.js`, `interaction/orders.js`, `config/figure.js` (`FIGURE_*`) | npc |
| Walking, steps, head bob, footing on the tilt | `player/movement.js`, `config/boat.js` (`STRIDE_*`), `config/cabin.js` (`STAIR_*`), `config/sea.js` | player-figure |
| Pushing things and doors with the body, knockback | `physics/bodyPush.js`, `player/movement.js`, `config/interaction.js` | |
| The boat afloat, waves, mooring | `physics/boatPhysics.js`, `physics/waves.js`, `config/sea.js` | |
| Floating, sinking, things overboard and back | `config/floating.js`, `physics/floating.js`, `physics/world.js` | floating |
| Touch gestures | `input/touchGestures.js`, `input/pointerEvents.js` | |
| Joystick; touches whose lift was lost | `input/joystick.js`; `input/touchRecovery.js` | |
| Start menu, Controls screen | `startFlow.js`, `index.html`, `styles.css` | player-figure |
| Impacts, slams, splashes, panes | `audio/impacts.js`, `physics/world.js` (`hitWindow()`) | sounds README |
| Water sloshing, spills landing | `audio/splashes.js`, `physics/slosh.js` | sounds README |
| Small sounds once (clicks, rattles, slosh) | `config/oneShots.js`, `playSound()` in `audio/impacts.js` | sounds README |
| How each loose thing sounds | `config/propSounds.js` | sounds README |
| Dragging, rolling, hinges, pouring, pen; rope | `audio/continuous.js`, `dragBed.js`, `ropeSounds.js` | sounds README |
| Footsteps, rustles, latches, pages | `audio/playerSounds.js` | sounds README |
| Ambience, muffling, hull creaks | `audio/surroundings.js`, `audio/boatCreaks.js` | sounds README |
| Gulls; events changing the ambient sounds | `audio/gulls.js`; `audio/ambienceCues.js`, `config/audio.js` (`GULL_*`, `AMBIENCE_*`) | ambience-design |
| Mixer, decoding, `?audioDebug=1` | `audio/engine.js`, `config/audio.js`, `audio/debugPanel.js` | sounds README |
| Light shafts, dust | `world/lightShafts.js`, `config/lightShafts.js` | cabin-design |
| Shaders, water, sun shadow, retro pass | `render/ps1Material.js`, `render/glsl.js`, `render/retroPass.js`, `world/hull.js` | |
| Merged shadows | `render/shadowCasters.js` | performance |
