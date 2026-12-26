# Cozy cabin slice — design (agreed 2026-12-24)

Read AGENTS.md, ARCHITECTURE.md, CONTEXT.md first. Pull before starting.
Build in slices, one commit each, phone verdict between slices.
Follow repo conventions; update ARCHITECTURE.md/CONTEXT.md in the same commit.

## Intent
Expand the cabin vestibule into a cozy home inside the existing deckhouse
footprint. Cozy first: bunk/table/shelf/portholes before functional
drawer/stove/lantern. No hull/below-deck expansion this slice.

## Layout (top-down, bow at top, door aft port)
- Bunk: forward starboard, pillow at fore end.
- Galley counter: forward port (stove/kettle later, counter only now).
- Funnel casing: port side between galley and shelf. The funnel trunk from
  the engine below must pass through the cabin; box it as an insulated
  casing, floor to roof, warm wall. Funnel is at local x -0.85, z 0.65
  (buildFunnelAndRoofGear in src/world/superstructure.js).
- Table: centre, shifted starboard to keep walkway clear, one big chair (was two stools).
- Shelf: port aft, by the door.
- Drawer unit: starboard aft (static now, opening drawer is a later slice).
- Lantern: hangs from a roof hook over the table (slice 3c).
- Portholes: existing ones both sides stay; interior must line up with them.

## Sunken floor + steps
- Cabin floor ~0.35m below deck level, two companionway steps down from
  the door, headroom ~2.3m.
- Player: invisible smooth ramp / step-up allowance, gentle camera dip,
  no snagging, no jump. Since v0.16.0 a slower footfall per tread, each with its bob
  (`docs/figure-design.md`). Feet height must follow the sunken floor
  (floor reach is feet-relative and must keep working).
- Props: real step box colliders with corners, so dropped items clatter
  down tread by tread and can rest on a step. Collision groups: ramp
  tests player only, steps test props only.
- New walls/furniture join the grab-occlusion list (no reaching through
  bunk or funnel casing).

## Invariants
- Unified physics hand unchanged; exact grab point sacred.
- Floor reach unchanged (feet-relative, shape-based eligibility).
- Cabin door behaviour unchanged (latch, barricade, body-push).
- Ambience muffling zone must grow from vestibule to whole cabin.
- Single-file classic build, zero external requests. Never hand-edit
  index.html, checkpoint/, vendor/.

## Slices
1. **Built.** Shell: remove vestibule walls, cabin interior walls/floor/ceiling,
   sunken floor + steps (player ramp + prop step colliders), colliders,
   occlusion, muffling zone. Empty room, walk in/out, door still works.
2. **Built, phone verdict good (2026-12-24).** Furniture: bunk (0.75m, leeboards), galley
   counter, pedestal table, bookcase shelf, drawer unit, slim funnel casing.
   Fixed, with fiddles on every top. One loose wooden chair (6kg, back rest, no
   arms) at the door end, dragged upright in one hand: lifts when the hand is
   raised quickly, wiped up, or above eye level, bumps up and down the steps, stands up when grabbed lying down,
   and on the floor the rotate gesture only turns it. No sitting yet.
   Mattress thumps; casing rings; the rest knocks like wood.
3. Cozy dressing, in three steps, each its own commit and phone check. Grill
   the details of each step before building it.
   - **3a. Light shafts** (below). The cabin's overall brightness stays as it is.
   - **3b. Loose things:** a loose pillow (notes below), an enamel mug and a food
     can. No blanket, no hook rail, and the mug does not hang on anything.
   - **3c. Lantern and its roof hook:** a real lantern giving off light, taken
     down and put back with a magnet, like the chair and the door
     ([special-interactions.md](special-interactions.md)). Must read at the
     cabin's present brightness; recheck the light shafts beside it.

### Light shafts (slice 3a, agreed 2026-12-24)
Built, at the faintest of the three strengths tried; phone verdict good (2026-12-24).
- Portholes only; the four starboard ones and the aft one catch the sun.
  None from the door window or the open doorway.
- Subtle warm haze, clearest against the green wainscot.
- Live: follows the sun direction and stays joined to its sun patch as the
  boat rocks; cut off by the player and props through the shadow map.
- 8-10 slow dust specks per shaft, about a pixel each, still under reduced
  motion. One merged mesh for shafts, one for dust.
- Soft edges made of three flat bands, dotted where they meet, not a smooth blend, fading a little
  towards the floor. Two and four bands and one solid crisp beam were tried and
  not chosen.
- The haze fades out close to the eye, so standing in a shaft leaves only dust.
- Dust drifts slowly with the cabin's air and ignores whoever passes through.
- Seen from the deck too, through the open door or a porthole.

### Loose things (slice 3b, agreed 2026-12-24)
Two commits: mug and can first, then the pillow by itself.
**Both built**, accepted on the phone (2026-12-24).
- **Pillow:** three rigid pieces, a middle and two ends, on springy hinges under
  one smooth skin. Medium limp: held by one end, the far end hangs well down and
  wobbles; put down, it slowly springs back flat. Thrown at a wall it flops and
  drops, never bounces back. Counts as bedding wherever it
  is. Overboard it floats a few seconds and comes back to the bunk. Starts at the
  fore end of the bunk.
- **Mug:** enamel, held by its handle and upright wherever it is tapped; the
  rotate gesture tips it. Pocketable. Starts on the table.
- **Can:** a sealed food can, held from the exact point tapped, can roll.
  Pocketable. Starts on top of the shelf. Its top is a part of its own.
- Build nothing for the two later features below, but the pillow's weight,
  limpness and colour must be changeable while running.

### Lantern (slice 3c, agreed 2026-12-24)
Built, phone check pending.
- An old storm lantern in worn brass: round base, glass, wire cage, hoop handle.
  About 30 cm tall and 1.2 kg.
- Always lit. Overboard it goes out, sinks, and returns to its hook lit. Turning
  it on and off is a later feature.
- Warm light with a slow, barely noticeable flicker, steady under reduced motion.
  The light shafts must still show beside it.
- Its light behaves as expected: it casts real shadows, and walls, furniture and
  loose things block it, wherever it is.
- The light falls off in four flat bands with dots only where two meet, at the
  middle of three strengths tried. Dots all over and bigger dots were not chosen.
- The same dots are used everywhere light meets shade: narrow dotted edges on
  every sun shadow, sun patch and lantern shadow, and between the light shafts'
  bands. Wide edges lost thin shadows; stepping the sun's brightness only covered
  flat walls in an even grid of dots.
- The player's body casts a lantern shadow. Of the lantern itself only the base
  does, as a small dark spot below it, drawn smaller than a real one, which
  would darken the whole table. The cage throws no stripes.
- If the game runs slowly, shadows give way first: cheaper dotted edges, then a
  coarser lantern shadow map, then redrawing it a few sides at a time. Never the
  smoothness of the game.
- The hook is over the table, not at the centre of the roof.
- Always held by its handle in one hand, swinging freely below it; the rotate
  gesture turns it. Not pocketable.
- On the hook it swings gently with the boat and its light moves with it. Bumps
  and thrown things set it swinging but never knock it off; only the hand does.
- The magnet helps from about 35 cm, only while it is in the hand, with a small
  metal click. Once pulled off, it has to be moved away before it is drawn back.
- Dropped or thrown it clanks, rolls or falls over, never breaks, and stays lit.
  It can stand on the table or floor. Sounds are the small metal clanks, pitched a
  little lower than the mug's.

### Drawers (being agreed, started 2026-12-26; not built)
Settled so far:
- For the feel of opening, shutting and rummaging first, with a little discovery:
  each drawer starts with something in it.
- First the drawer unit by the door, all three drawers in one slice. Later the
  galley counter's cupboards (hinged doors), then the bunk's drawers.
- One hand, held at the exact point tapped anywhere on the front, like the cabin
  door. It slides with a light wooden drag; heavier contents make it slower.
- A latch keeps it shut. Open, it stays put by friction in the swell, and slides
  in rough waves.
- It stops at the end of its travel with about three quarters showing (some
  35 cm). It cannot be taken out.
- What is inside is real loose objects: they slide, and anything that fits can be
  put in. In a shut drawer they soon come to rest.
- Things to go in it: a compass whose face reads well held close, a lighter that
  lights the lantern, an oil bottle for the lantern (both special interactions),
  and a notebook. Glass never breaks, it only tinks.
- **Use:** a new gesture. One tap on a held object sets off its own special
  function; nothing else about the hold changes. First user: the lantern, which
  it puts out.
- **Lantern:** no longer always lit. It goes out by use, by running out of oil, or
  in the sea. Oil burns only down two levels, full light and low, then out. A full
  lantern lasts 1 minute for trying it out, 7 once accepted. The bottle never runs dry.
- **Lighter:** closed and dark until near the lantern, then it sparks, shows a small
  flickering flame, and the lantern catches after about a second. Its flame draws
  no shadows and is not a second lamp. Works wherever the lantern is, the other
  hand included, with a very slight magnet pull felt by the lighter only.
- **Notebook:** a closed book for now. Opening it and turning pages is a later slice.
- **Glass sound:** the oil bottle on anything, and anything hard on a porthole or the
  door window. Soft things thump; the lantern keeps its clank. Clips offered by
  Cholo (licences to check): freesound.org sounds 545567, 789462, 235247, 272216.

### Later: wet cloth (design only, agreed 2026-12-24)
- For any prop marked as cloth; the pillow is the only one so far.
- Soaks gradually in the sea, about 3 seconds to soaked, and stays wet when it
  comes back aboard.
- Wetness makes it up to about three times heavier, limper and slower to spring
  back, darker, and its thump lower and duller. No drips or puddles.
- Dries in about 4 minutes, or about 1 in a sun patch or against the funnel
  casing. Reloading resets it to dry.

### Later: opening the can (design only, agreed 2026-12-24)
- A new can opener is drawn to the rim by a magnet, then turned with the rotate
  gesture: a special interaction, in a slice of its own.
- The top stays attached, bent up, and stays open until reload. What is inside is
  decided then.

### Pillow reference (slice 3b)
The feel to aim for is the pillow early in Penumbra: Overture. Its public source
(GPL v3: borrow ideas, never code) has the game code but no pillow model or
object file, so how that pillow was built is not confirmed. What it does show:
- No soft bodies or cloth. A floppy object can be made of several rigid pieces
  on joints, with one mesh skinned over them (HPL1Engine `EntityLoader_Object`,
  `cMesh::CreateJointsAndBodies`).
- The hand (`cPlayerState_Grab`) pulls the exact grabbed point with a capped
  spring, so the rest hangs and lags behind. Gravity is cancelled, spin is
  damped, and the held object weighs a fifth of normal unless set otherwise.
- Our hand already works much like that, so the difference to make is the
  floppiness of the pillow itself.

## Acceptance (phone)
- Walk in/out over steps smoothly, no stuck, no camera snap.
- Shut door from inside; muffling still works.
- Drop wrench on steps: clatters, rests on tread, floor-reach grabs it
  from deck above and cabin floor below.
- Bucket/crate carried in (crate two-hand through door + steps).
- Nothing clips through bunk/casing when grabbed.
