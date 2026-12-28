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
- Drawer unit: starboard aft, three working drawers.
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
Built, phone verdict good (2026-12-26).
- An old storm lantern in worn brass: round base, glass, wire cage, hoop handle.
  About 30 cm tall and 1.2 kg.
- Lit from the start. Overboard it goes out, sinks, and returns to its hook. Oil and
  putting it out and lighting it: see Drawers and what is in them.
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

### Drawers and what is in them (agreed 2026-12-26)
Four slices, a phone check after each:
1. **Built (v0.23.0), phone verdict good (2026-12-26).** The three working drawers, with the
   notebook inside.
2. **Built (v0.24.1), phone verdict good (2026-12-26).** The use gesture, lantern oil, and the
   lighter. It burns low for its last quarter. `LAMP_BURN_S` was a minute while trying it out.
3. **Built (v0.25.0), phone verdict good (2026-12-26).** The oil bottle and glass sounds.
4. **Built (v0.26.0), phone verdict good (2026-12-26).** The compass.

Later: the galley counter's cupboards (hinged doors), then the bunk's drawers.

- **Drawers:** for the feel of opening, shutting and rummaging first, with a little
  discovery. One hand, held at the exact point tapped anywhere on the front. Light
  wooden drag; heavier contents make it slower.
  - A latch keeps it shut. Open, it stays put by friction in the swell, and slides
    in rough waves. It stops with about three quarters showing (some 35 cm) and
    cannot be taken out.
  - Contents are real loose objects; anything that fits can be put in, and they
    soon come to rest in a shut drawer. Whatever sticks out stops it closing.
  - The throw gesture pushes away from you, so it slams the drawer shut; a quick pull
    flings it open. Either tumbles the contents.
  - Walking against its front pushes it shut; from the side it blocks you.
  - Sounds from what we have: the wood drag bed made lighter, the latch click, and
    a crate knock pitched up for the slam, until a real recording turns up.
  - Top: lighter and compass. Middle: notebook and pen. Bottom: oil bottle, lying down so
    it rolls when the drawer is opened.
- **Use:** one tap on a held object sets off its own special function. It waits
  about 0.3 s for a second tap, which lets go instead, and only on objects that
  have a use. On desktop, F uses the object in the active hand.
- **Lantern:** no longer always lit. It starts lit and full. Use puts it out; so do
  running out of oil and the sea. Two levels only, full and low, then out, each
  change a hard step, never a fade (2026-12-26). A full
  lantern lasts 7 minutes (accepted 2026-12-26). From the sea it comes
  back to its hook dark, with the oil it had.
- **Lighter:** closed and dark until near the lantern, then it sparks, burns, and the
  lantern catches after about a second at its fuse, coming up low, then full.
  An empty lantern never catches. Works wherever the lantern is, the other hand included.
  The lighter alone is drawn to
  one place, the fuse: a pale wick on the tank's shoulder. It leans in there, lid behind the
  flame where it can. Being near, or touching the lantern elsewhere, does not light it
  (2026-12-26; a slighter pull, and any part of the base, were tried first). Only a dark lantern opens it, only in the
  hand; it stays open beside the one it lit until taken away or let go.
  - Its only sound is its click. The lantern catching or going out is silent.
    Knocked, it clinks like the compass, a small metal clank pitched up.
  - Its flame is a few bright flat shapes with a dotted halo, and tints things within
    about 25 cm in two dotted bands. It casts no shadows. Check with `?perf=1`.
- **Oil bottle:** glass, no cap, never runs dry. Near the lantern a magnet draws its
  mouth to the lantern's base and tips it by itself; it pours until the lantern is full, then
  goes back to the hand, and pours again only once a tenth has burned (2026-12-26). The mouth always goes to the one filler, a small brass neck on the
  tank's shoulder, whichever side the bottle comes from (2026-12-26; pouring anywhere round
  the base felt wrong).
  A thin, slow trickle, full in about 8 s, and
  very quiet. Filling never
  lights a dark lantern; the oil is like a
  bar, never shown: each second of pouring adds an eighth of a full lantern's time, up
  to full, and it burns bright again once past a quarter (2026-12-26). Nothing comes out anywhere else.
- **Compass (agreed 2026-12-26, built in v0.26.0, phone verdict good):** a brass case
  8 cm across, in the top drawer. Carried, it is level and shut.
  - Pulled right in, it is **held up**: it rises and turns with the fingers, to 20 cm from the
    eye and just below the middle of the view. Pulled on past that it goes in the pocket,
    like everything else.
  - Facing you is a suggestion, part of being pulled in. Turned with the rotate mode it stays as
    turned, until it is lowered and pulled in again.
  - The lid works by itself: open within 28 cm of the eye and 35 degrees of facing it, shut
    beyond 33 cm or 50 degrees, and when let go or pocketed. Its hinge is at the N. It opens
    105 degrees; at 120, as first agreed, its near edge loomed as large as the dial.
  - The needle is read as if the compass lay flat: the top of the dial is the way you look.
    It swings lazily, overshoots, and a turning case drags it a little.
  - North is 30 degrees to port of the bow, so that it tells you something the boat does not,
    and the sun is then at late morning.
  - Its lid is the lighter's click pitched lower; knocked, it is a small metal clank.
  - Held up it is carried with the head (`applyHandForce()`): on the hand's spring alone it
    came to 10 cm from the eye whenever you set off or stopped. Only the head's motion is
    carried like that, never the fingers' (v0.26.1): carried too, a swipe threw it about at
    seven times its speed out in front. Close up a swipe also moves it less (`wipeScale()`),
    and it turns after the eye by only half.
- **Things before the drawer (agreed 2026-12-28, v0.34.1):** a tap inside an open drawer takes the thing nearest the finger, within
  90 px (a click: 45). The drawer is taken by its front. In px, not as bigger boxes round the things: from where you stand a box
  big enough for a finger would cover its neighbours and the front.
- **Notebook:** it opens held up, its pages turn, and the pen beside it writes in it: [book-design.md](book-design.md).
- **Glass sound:** glass never breaks. Rolling is a low body with soft tinks. A tink for the oil bottle on anything, and for
  anything hard on a porthole or the door window; soft things thump; the lantern keeps
  its clank. A crate on a window is its usual knock plus a tink pitched well down.
  Clips from freesound.org, all CC0, measured but not heard by an agent:

  | Clip | Cut from it |
  | --- | --- |
  | 545567 shot glasses | about 20 clean bright tinks, 0.1 s each (loud: 0.74, 5.22, 14.62 s; light: 1.58, 7.36, 8.95 s) |
  | 272216 pouring | pouring 0.4 to 3.3 s; deeper tinks at 9.06, 10.79 and 13.22 s, which suit the bottle best |
  | 789462 bottle rolling | uneven and quiet. Keep only its low body (220 to 1500 Hz) and never level it up: that brings up hiss that sounds like dragging |
  | 235247 metal bottle set down | four dull knocks; not used |
  | 850369 lighter | six clean clicks at 0.51, 2.85, 4.69, 5.17, 8.03, 10.89 s, 0.1 s each |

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
