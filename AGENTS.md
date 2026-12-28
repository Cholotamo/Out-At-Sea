# AGENTS.md

Rules for AI agents and contributors working in **Out-At-Sea**.
See [ARCHITECTURE.md](ARCHITECTURE.md) for the directory map, state ownership,
boot order, and mechanic-to-file index.

## Source of Truth

- **Always edit files under `src/`.**
- **Never manually edit:**
  - `./index.html` (generated build artifact — always produced by `npm run build`)
  - `./checkpoint/index.html` (frozen pre-refactor baseline for diffs and parity tests)
  - `./vendor/` (extracted Three.js r186 and Rapier3D bundles)

## Required Commands

- `npm run dev` — start local Vite dev server serving `src/` (with `/vendor/*` middleware)
- `npm run build` — build the self-contained single-file `./index.html` at the repo root
- `npm run test:parity` — run the Playwright parity and smoke test suite against `checkpoint/index.html`, built `./index.html` (HTTP and `file://`), and Vite dev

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

Read the matching note before changing these areas; each records agreed decisions.

- `docs/special-interactions.md`: objects acting on other objects, and why hold styles are left alone
- `docs/cabin-design.md`: the cabin and its build slices
- `docs/figure-design.md`: the NPC (active ragdoll), paused and only aboard with `?figure=1`, and the player's figure, which casts the player's shadow
- `docs/peek-design.md`: leaning out over the rail and over open drawers by gaze alone
- `docs/sitting-design.md`: sitting on the chair, at the table and in the open
- `docs/book-design.md`: reading and writing: the notebook, the pen, and how letters are drawn
- `docs/stress-cases.md`: several systems at once: what fluid means, the known failures, and how they are reported
- `docs/performance.md`: speed, merged shadows, and what must never be merged

## Documentation

When changing files, state fields on `src/state/*`, boot order, or gameplay
mechanics, update the relevant contextual docs (`ARCHITECTURE.md`, `README.md`, `CONTEXT.md` for terms,
`src/assets/sounds/README.md` for sounds, and affected module header comments) in the same change.
