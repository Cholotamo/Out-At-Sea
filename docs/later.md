# Not built yet

Ideas already agreed in part. Nothing here is in the game, and nothing is built for it in advance.

- **Galley:** stove, water, cooking, and the counter's cupboards: [galley-design.md](galley-design.md). Then the bunk's drawers.
- **Stains** on the deck and furniture, from spilled drinks (2026-12-30), and cleaning them with sea water.
- **Things lost overboard stay lost:** no more coming back by themselves (2026-12-31).
- **Rope, and sea water** drawn with the bucket on it: [rope-design.md](rope-design.md). The rope, hauling, paying out, tying to the boat and to the bucket are built, and water can be drawn, and the coil is built; its sounds are not. Salt is to be kept apart from drinking water.
- **Books:** saving the notebook, and printed books: [book-design.md](book-design.md).
- **Writing, small and optional** (from a review, 2026-12-30): draw again only the page that changed, not both (`markOn`; measure first); see
  whether a scribble blinks off for one frame when the pen is lost (from reading the code only); a test that the pad's shape in
  `src/styles.css` fits `CELL` in `src/config/pen.js`; one way to say where on the open book, as it is counted from the middle in `src/input/bookInput.js` and from the top in `src/interaction/ink.js`.
- **Time of day:** eating will move the day on (2026-12-30). Until then the sun stays where it is, and coffee and tea are there at any hour.
- **NPC:** paused: [npc.md](npc.md).

## What still knows too much (after the refactor passes, 2026-12-31)

No fault in the game. Each is worth undoing only when something new needs it.

- `src/interaction/heldUp.js` does two jobs: held before the eyes, and at the mouth. When something else is held to the mouth.
- The loose lid is the kettle's alone (`src/physics/kettleLid.js`). When a pot gets one.
- One stove, with one ring and one glow, and the sink is the only drain.
- `src/interaction/pocket.js` and `src/interaction/grab.js` need each other. The riskiest to touch for how it feels on the phone.
- 34 files still import each other in a circle, 75 before (v0.54.12).
- A new vessel, or a new thing to light, is data; a new tool still needs a step of its own ([special-interactions.md](special-interactions.md)).
- Hauling keeps one way for all ropes. Before the game gets a second one: [rope-design.md](rope-design.md), To fix with the second rope.
- Left so on purpose: the order of the physics steps is written out by hand in `src/physics/world.js`.

## Wet cloth (design only, agreed 2026-12-24)

- For any prop marked as cloth; the pillow is the only one so far.
- Soaks gradually in the sea, about 3 seconds to soaked, and stays wet when it
  comes back aboard.
- Wetness makes it up to about three times heavier, limper and slower to spring
  back, darker, and its thump lower and duller. No drips or puddles.
- Dries in about 4 minutes, or about 1 in a sun patch or against the funnel
  casing. Reloading resets it to dry.

## Opening the can (design only, agreed 2026-12-24)

- A new can opener is drawn to the rim by a magnet, then turned with the rotate
  gesture: a special interaction.
- The top stays attached, bent up, and stays open until reload. What is inside is
  decided then.
