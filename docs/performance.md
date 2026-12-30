# Performance

Agreed 2026-12-24. Runs well on an iPhone 18 Pro Max at v0.4.0, before this work.

- **The picture never changes for speed.** Only the automatic shadow quality steps
  (`docs/drawers-design.md`, Lantern) may lower anything, and only while the game is slow.
- **Shadows are merged.** The number of separate draws is what costs a phone, and
  shadows need only shape. The fixed boat casts from a few shared blocks, and each
  door, hatch and loose thing from one shape that moves with it.
  In the cabin this took shadow draws from about 850 to 145. Compared with v0.4.0 in
  54 views, 14 pixels differed, each by one step in 255.
- **What you see is not merged, now or later.** The gain is smaller, and it would
  touch how the boat is drawn and how walls block a reaching hand.
- **Lantern sides nobody can see are not drawn.** One coming back into view is drawn
  in that same frame, so no shadow pops in.
- **Measure first.** `?perf=1` shows frames per second, the longest frame, the game's
  own work, draws and shadow quality.

- **Nothing is prepared in the middle of play.** The first spill made the game stop for a moment, once, while the phone prepared
  how puddles are drawn (found 2026-12-30). Everything is now drawn once behind the start screen (`src/render/warmUp.js`), so what
  may show later must be in the scene by then, hidden. `npm run test:vessels` fails if a spill has to prepare anything.

## When adding to the boat

- A part that moves by itself must not share a merged shadow, or its shadow stays
  behind. How to keep it out is at the top of `src/render/shadowCasters.js`;
  `npm run test:shadows` fails if one is missed. Each drawer is an
  interactable of its own for this reason; only the case round them is fixed boat.
- Merged shadows have nothing to do with sounds or collisions, which use the
  physics shapes and their material labels.
