# AGENTS.md

Rules for AI agents and contributors working in **Out-At-Sea**. This file is all you need to start;
the rest is read when the task calls for it.

## Finding Code

1. Search the table in [ARCHITECTURE.md](ARCHITECTURE.md): `grep -i pocket ARCHITECTURE.md` gives the files and the design note.
2. Read the header of those files: `grep -A8 '@module' src/interaction/pocket.js`. Fields of shared state are described in `src/state/`.

Boot order and the order within a frame are sections of ARCHITECTURE.md, for when you add a step to either.

## Source of Truth

- **Always edit files under `src/`.**
- **Never manually edit:**
  - `./index.html` (generated build artifact — always produced by `npm run build`)
  - `./vendor/` (extracted Three.js r186 and Rapier3D bundles)

## Required Commands

- `npm run dev` — start local Vite dev server serving `src/` (with `/vendor/*` middleware)
- `npm run build` — build the self-contained single-file `./index.html` at the repo root
- `npm run test:parity` — run the Playwright parity and smoke test suite against built `./index.html` (HTTP and `file://`) and Vite dev

Before finishing any code change, run `npm run build` and `npm run test:parity`.

## Versioning

The start screen shows the version, so the person testing knows which build they have.

- Every commit that changes the built game raises it, in that same commit, before
  `npm run build`: `npm version patch --no-git-tag-version` for a fix or tweak,
  `npm version minor --no-git-tag-version` for a new feature or slice.
- Commits that leave the built game identical (docs, tests) do not raise it.
- End the commit subject with the version, as in `Stop the pillow bouncing (v0.3.1)`,
  and state it when telling the user what was pushed.
- `package.json` is the only source; `npm run test:parity` fails if the game changed
  without a new version.

## Hard Invariants

1. **Single-file classic output:** `./index.html` MUST contain zero
   `<script type="module">`, zero `<link rel="stylesheet">`, zero external
   `<script src=...>`, and zero external `http://` / `https://` requests.
2. **Offline / `file://` / GitHub Pages / Muse Space compatibility:** no CDN
   imports, no server-side dependencies, and Rapier WASM stays inlined inside
   `vendor/rapier.min.js`.
3. **Preserve boot ordering:** `buildGrabOccluders()` MUST run after all boat
   geometry, interactables, props, and fenders are added to `sceneState.boat`.
   `mergeShadowCasters()` runs right after it.
   `THREE.ColorManagement.enabled = false` MUST run before renderer/material creation.
4. **Shared state lives in `src/state/`:** mutate fields on the exported domain
   state objects rather than introducing module-level mutable primitives that
   could cause circular-binding issues.
5. **Test hook parity:** keep `src/testHook.js` (`window.__littleTugTest`) inert
   unless `?test=1` is present.

## Design Notes

What was agreed with the user, and what was tried and turned down. Read the one note for what you are changing, before changing it:

| Changing | Read in `docs/` |
| --- | --- |
| The player's body or shadow, arms, a pose, the pocket, the camera's place, walking, the Character screen | `player-figure.md` (start: Adding a pose or action) |
| The cabin room, steps, furniture, chair, light shafts, pillow, mug, can | `cabin-design.md` |
| Stove, sink, kettle, cooking, food and drink | `galley-design.md` |
| Drawers, use, lantern, lighter, oil, compass, glass sounds | `drawers-design.md` |
| Notebook, pages, pen, letters | `book-design.md` |
| Leaning over the rail or a drawer | `peek-design.md` |
| Sitting down, seated, standing up | `sitting-design.md` |
| One object acting on another, magnets, throwing doors, hold styles | `special-interactions.md` |
| Adding an object (it must say what it is made of, and how it sounds: header of `src/config/propSounds.js`), or anything in water | `floating.md` |
| The rope: how it moves and is held; hauling, tying, the bucket on it, the coil | `rope-design.md` |
| Ambient sounds, gulls, an event that changes them | `ambience-design.md` |
| Anything drawn, shadows, speed | `performance.md` |
| Two systems at once, or a fault that needs both | `stress-cases.md`: its rules and results, then only the case you need |
| The NPC (`?figure=1`), paused | `npc.md`, only when asked to work on it |
| Planning something new | `later.md` |

Naming something, in code or to the user: look the word up in `CONTEXT.md` (`grep -A3 -i peek CONTEXT.md`).
Sounds: `src/assets/sounds/README.md`. Character textures: `src/assets/character/README.md`.

## Which Tests

`npm run test:<name>`; besides parity, run those of what you changed. Each test file says at its top what it checks.
A test steps the game's own loop, never parts of a frame: `tests/kit.js`.

| Changed | Tests |
| --- | --- |
| Player's body, arms, pocket, camera | `arms`, `body`, `eyes`, `edge`, `postures`, `stress`, `pocket`, `bodyview`, `character` |
| Holding, grab modes, throwing | `manip`, `carry`, `pocket`, `postures` |
| Touch, joystick, menu | `touch`, `joystick`, `recovery`, `menu`, `stress`, `recorder` (`?pinches=1`), `knots` (`?knots=1`) |
| An object | `floating` for a new one; the one named after it: `chair`, `pillow`, `small`, `lantern`, `lighter`, `oil`, `compass`, `drawers`, `door`, `stove`, `water` (tap, kettle), `vessels` (anything with water in it), `drinks` (tins, coffee, tea, drinking); `rope`, `haul`, `tying`, `taut`, `bucket` (on the rope), `payout`, `ropes` (another rope as data), `tieables` (another tying place as data), `coil`, `magnets` |
| Reading, writing | `book`, `writing`, `lines` |
| Sitting, peeking | `sit`, `peek`, `stress` |
| Boat, collisions, pushing | `boat`, `tunnel`, `push`, `cabin` |
| Shadows, drawing, sound | `shadows`, `lantern`, `audio`, `ropesounds` |

`test:figure` is parked with the NPC.

## Documentation

Each fact has one home. Put it there in the same change, and point to it from elsewhere instead of repeating it:

- What a file does, its fields and settings: its header comment, or `src/state/`.
- Where a mechanic lives: one short row in `ARCHITECTURE.md`.
- What was agreed, why, and what was turned down: the design note. Replace what no longer holds; finished build steps go.
- A word of ours: `CONTEXT.md`. Controls and address options: `README.md`. A sound file: the sounds README.

`npm run test:parity` checks that files named in the docs exist, that every source file has a header, and that this file and
`ARCHITECTURE.md` stay short.
