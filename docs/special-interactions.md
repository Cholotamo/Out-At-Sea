# Special interactions

Design notes. Status: **chair and door built, phone verdict good (2026-12-24).** Words are defined in
[CONTEXT.md](../CONTEXT.md).

## Agreed (2026-12-24)

- **Two separate ideas.** A hold style is how an object behaves in the hand
  (free, gripped, two-handed, dragged). A special interaction is what an object
  does to something else, and it can outlast the hold. Never merge the two.
- **Leave the hold styles where they are for now.** Their rules are spread over
  `src/interaction/` and `src/physics/` (`holdClass`, `grip`, `twoHanded`,
  `isDragged()`). Special interactions are built first, without touching them.
  Gather them into one place only when a fifth hold style is wanted, as its own
  change with no difference in feel.
- **Nothing existing moves in.** Pocketing, the door and hatch latches, and
  bedding sounds stay as they are.
- **Each special interaction says**: which object, which spot it fits, when it
  takes hold, what it does, and what releases it. How to: Adding another, below.

## First one: chair wedged against the cabin door

- Deck side only. The door opens outward and stays that way: inside, the steps
  start right behind it and the handle is 1.26m above the cabin floor, too high
  for the 1.05m chair. On deck the handle is 0.91m up.
- The connection feels like a magnet between the door handle and the top rail
  of the chair's back.
- **The magnet is a force with a limited strength, and the chair stays an
  ordinary physics object.** No list of allowed breakers, no per-object rules.
- **The feet grip very hard for as long as it is wedged** (2.5), so the wedge is
  a solid barricade: taking the chair away by hand is the way to free it.
  Shoves and thrown objects leave it in place. This replaces the first version,
  where those could free it: friction cannot tell who is pushing, so holding
  against the door and giving way to a shove needed a grip that switched on
  only while the door was worked. Simple and solid was preferred.
- The door stays shut through friction, not a lock: it pushes the leaning chair
  into the deck, so the feet grip harder the harder it is pushed.
- Throwing the door is a short push with limited force, not an instant launch.
  If its free edge has not moved 5cm after a tenth of a second, it was not a
  throw and the hand keeps hold. Same for the fore hatch. Loose objects launch
  as before.
- A failed throw is only **blocked**, and only then thuds, if a loose object is
  really holding it: one is touching it, and the same push would have moved it
  if free. Pushing a shut hatch into its own frame, or too weakly to lift it, is
  silent. The shut sound for a lid or door that really closes is separate.
- Nothing detects a hit. The magnet always pulls with its limited strength, and
  they have parted once the chair is out of its reach. A nudge springs back.
- Once pulled apart in the hand it is not drawn straight back in: take it out of
  reach and bring it back, or let go and take hold again.
- When it parts, nothing scripted happens: the chair falls, slides or stands as
  physics has it, and the door is free.
- It connects only while the chair is in the hand, then holds after letting go,
  so a loose chair can never wedge the door by itself.
- Only with the door shut, and with the chair's back facing it within about
  45 degrees. The pull starts up to about half a metre out, so it
  need not be lined up exactly.
- It stands centred on the door, not on the handle: the mast base is just to
  starboard, and closer to it the chair is awkward to take away.
- The door does not feel the magnet pull back, or dragging the chair off would
  swing it open.
- Rolling seas alone should never part them.
- Feedback: the tug and the lean, a wooden knock with a small metal click made
  from existing sounds, and the rattle. No glow.

## Adding another

First say the five things under Agreed: which object, which spot, when it takes hold, what it
does, what releases it. Then pick the kind:

| | Joining | Held tool |
| --- | --- | --- |
| Built so far | Chair and door, lantern and hook | Lighter and fuse, oil bottle and filler, kettle and mug, tins and mug or kettle |
| After letting go | Stays joined | Over |
| The other thing | A hinged fixture or a fixed hook on the boat | A loose object, anywhere, even in the other hand |
| What it does | Holds, by contact, friction or a joint | Acts while held there: lights, pours |
| Pull | A limited force of its own | The hand's own spring, moved over |
| Parts when | Pulled out of the magnet's reach; off a hook, by the hand alone | The hand aims away, or the job is done |

**Joining:** add an entry to `MAGNETS` in `src/config/magnets.js`; `src/physics/magnets.js`
runs it. An entry binds a loose prop with compound colliders either to a hinged
`fixture`, like the chair and the door, or to a fixed `hook` on the boat.

**Held tool:** something new to light is a row (`addWick()`, `src/physics/lighter.js`), something new to scoop or pour into a `takesScoops` or `takesPour` in
`src/config/vessels.js`. A new tool has its own step (`src/physics/lighter.js`, `src/physics/pour.js`) and settings, and works in the same order: find the place and pose on
the target, ask how much of the tool the target has (`handOff()`, `drawAt()`), draw it there
(`drawTo()`), turn it by `prop.tip`, and act only once it is settled in place. Keep to one
fixed, visible place on the target: pouring anywhere round the lantern felt wrong.

**The shared part** takes any target body: `src/physics/drawing.js`, settings in `src/config/drawing.js`.

- `wayOut()` and `goRound()` assume a round target with fittings about its own y; move them
  only if the new target is like that.
- Leave what each tool does once there in its own file, and do not merge the two kinds: a
  joint that must hold by itself and a pull that must let go easily want opposite things.

## The lighter and the lantern

- Not a `MAGNETS` entry: they never join, and the lantern can be anywhere, moving or in
  the other hand. `src/physics/lighter.js` runs it.
- The pull, for the lighter and the bottle alike (`DRAW`, `drawTo()`), adds no force of its
  own: it moves the hand's own spring over to the place. How much goes by where the hand is
  aimed, not where the thing is, so it lets go as readily as it takes hold. Looking 13 to 20
  degrees away parts them. A force that held the thing itself took 28 to 36, then snapped.
- Aiming at the lantern or at the fitting both count; too near or far counts half.
- The lighter alone is drawn to the fuse, one fixed place on the lantern
  (`FUSE` in `src/config/lantern.js`), and leans in there. Only there does it light; near, or
  touching elsewhere, is not enough. The pull ends once the lantern is lit.

## The oil bottle and the lantern

- Like the lighter, not a `MAGNETS` entry; `src/physics/pour.js` runs it. The bottle alone
  is drawn.
- Full, it stops pouring and goes back to the hand over a second, so it does not knock the
  lantern. It is not drawn again until a tenth has burned away (`REFILL_BELOW`).
- The bottle's middle is drawn to its pouring place, a little high at first so the neck
  clears the tank's rim, and only there does it tip. It pours once settled, neck down.
- It always pours into the filler (`FILLER`), drawn round the lantern and out from under its
  rim to get there, never straight through (`goRound()`).
- On the hook the filler faces the door and a little to port, the fuse the port side: both
  within reach from the open floor. Put any new fitting where it hides neither.

## The kettle and the ring

- Not a `MAGNETS` entry: nothing holds it there but its weight. `drawToRing()` in `src/physics/heat.js` moves part of the
  hand's spring towards the middle of the ring with `drawTo()`, sideways only, so setting it down and lifting it off stay the hand's own.

## The kettle and the mug

- A held tool: `src/physics/kettlePour.js`. The kettle alone is drawn, coming in from above so that it does not sweep the mug off the table, and it
  tips only once it stands beside the mug and faces it.
- The hand holds the kettle above its middle and would hang it upright again, so while it tips that turning is taken out (`holdOver()`).
- With the mug in the other hand the kettle hangs lower than the mug: it goes out from under it first, then up. That hand steadies the mug, or the
  water beside its handle tilts it and the pour breaks off and starts again.
- Unlike the oil bottle it is not let go when full: see [galley-design.md](galley-design.md).

## The coffee and tea tins, the mug and the kettle

- Held tools: `src/physics/scoop.js`; what it shares with the kettle, which mug it goes to and the geometry, is `src/physics/overVessel.js`. They work like the kettle over the mug, but are held by the middle, so nothing need be taken out of the hand's pull.
- The kettle's handle stands over its hole: a tin comes from whichever side of it is nearer, and rises above it before it leaves, or it would sweep the kettle off the stove.
- Whatever vessel is under the tin's edge as the scoop falls gets the powder; if the mug has gone, it is lost.

## The lantern and its roof hook

- The magnet only helps the hand bring the handle to the hook, from about 35 cm.
- On the hook the lantern hangs by a joint instead of a limited pull, unlike the
  chair: it must swing freely and nothing but the hand may take it down.
- The hand lifts it off by moving 42 cm from the hook, or by throwing it. It then
  has to leave the magnet's reach before it is drawn back.
