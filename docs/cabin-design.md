# The cabin

The room itself: its layout, steps, furniture, light shafts, and the pillow, mug and can. Agreed 2026-12-24, built and accepted on the phone.
The drawers, the lantern and everything lit, poured or read: [drawers-design.md](drawers-design.md). Ideas not built: [later.md](later.md).

## Layout (top-down, bow at top, door aft port)
- Bunk: forward starboard, pillow at fore end.
- Galley counter: forward port, as far as the stove, which stands beside the casing ([galley-design.md](galley-design.md)).
- Funnel casing: port side between galley and shelf. The funnel trunk from
  the engine below must pass through the cabin; box it as an insulated
  casing, floor to roof, warm wall. Funnel is at local x -0.85, z 0.65
  (buildFunnelAndRoofGear in src/world/superstructure.js).
- Table: centre, shifted starboard to keep walkway clear, one big chair (was two stools).
- Shelf: port aft, by the door.
- Drawer unit: starboard aft, three working drawers ([drawers-design.md](drawers-design.md)).
- Lantern: hangs from a roof hook over the table ([drawers-design.md](drawers-design.md)).
- Portholes: existing ones both sides stay; interior must line up with them.

## Sunken floor + steps
- Cabin floor ~0.35m below deck level, two companionway steps down from
  the door, headroom ~2.3m.
- Player: invisible smooth ramp / step-up allowance, gentle camera dip,
  no snagging, no jump. Since v0.16.0 a slower footfall per tread, each with its bob
  (`docs/player-figure.md`). Feet height must follow the sunken floor
  (floor reach is feet-relative and must keep working).
- Props: real step box colliders with corners, so dropped items clatter
  down tread by tread and can rest on a step. Collision groups: ramp
  tests player only, steps test props only.
- New walls/furniture join the grab-occlusion list (no reaching through
  bunk or funnel casing).

## Furniture
- Fixed: bunk (0.75m, leeboards), galley counter, pedestal table, bookcase shelf, drawer unit, slim funnel casing, with fiddles on
  every top. The mattress thumps, the casing rings, the rest knocks like wood.
- One loose wooden chair (6kg, back rest, no arms) at the door end, dragged upright in one hand: lifts when the hand is
  raised quickly, wiped up, or above eye level, bumps up and down the steps, stands up when grabbed lying down,
  and on the floor the rotate gesture only turns it. Sitting on it: [sitting-design.md](sitting-design.md).
- No blanket, no hook rail, and the mug does not hang on anything.

## What stays as it is
- Unified physics hand unchanged; exact grab point sacred.
- Floor reach unchanged (feet-relative, shape-based eligibility).
- Cabin door behaviour unchanged (latch, barricade, body-push).
- The ambience is muffled in the whole cabin.

## Light shafts
At the faintest of the three strengths tried. The cabin's overall brightness stays as it was without them.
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

## Loose things
- **Pillow:** three rigid pieces, a middle and two ends, on springy hinges under
  one smooth skin. Medium limp: held by one end, the far end hangs well down and
  wobbles; put down, it slowly springs back flat. Thrown at a wall it flops and
  drops, never bounces back. Counts as bedding wherever it
  is. Overboard it floats a few seconds and comes back to the bunk. Starts at the
  fore end of the bunk.
- **Mug:** enamel, held by its handle and upright wherever it is tapped; the
  rotate gesture tips it. Pocketable. Starts on the galley counter, by the coffee and tea tins.
- **Can:** a sealed food can, held from the exact point tapped, can roll.
  Pocketable. Starts on top of the shelf. Its top is a part of its own.
- Build nothing for wet cloth and opening the can ([later.md](later.md)), but the pillow's weight,
  limpness and colour must be changeable while running.

### Where the pillow comes from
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

## Must work, on the phone
- Walk in/out over steps smoothly, no stuck, no camera snap.
- Shut door from inside; muffling still works.
- Drop wrench on steps: clatters, rests on tread, floor-reach grabs it
  from deck above and cabin floor below.
- Bucket/crate carried in (crate two-hand through door + steps).
- Nothing clips through bunk/casing when grabbed.
