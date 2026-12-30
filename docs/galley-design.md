# The galley

The stove, water, and what is cooked. Agreed 2026-12-30. **Built: the stove** (v0.41.0, not yet tried on the phone). The hot drink (versions 1 to 3
below) is settled in detail, the rest only in outline. The room: [cabin-design.md](cabin-design.md). Tools drawn to things: [special-interactions.md](special-interactions.md).

## What it is for

- The feel of it: a valve, steam, sizzle, pouring. No recipes to get right, no hunger. Food visibly changes (raw, golden, burnt), and asks nothing.
- What is made is eaten or drunk, in bites or sips. Each meal or drink has one clear moment when it is finished: later that moves the day on ([later.md](later.md)).
- **Physics before rules.** The wheel and the lever are ordinary hinged things, held and moved like the doors, with no gesture of their own.
  What blocks a thing is what is in its way, never a condition in the code.

## Versions, each tried on the phone before the next

1. Stove: swing, wheel, fire, flue, and the new counter.
2. Sink, tap, kettle, boiling, steam, whistle.
3. Coffee, tea, drinking. First, as its own change with no difference in feel, the shared drawing part ([special-interactions.md](special-interactions.md)).
4. Cupboards that open. 5. Tin opener, tins, frying pan, wooden spoon, plate. 6. Potatoes: knife, board, pot, chips, oil, salt. 7. Fish.

## Stove

- Between the funnel casing and the present counter, beside the casing: the flue bends into the casing's side. New counter fills the rest, so the
  galley is one piece. The porthole stays clear.
- After the user's picture, in real shapes: black iron body, brass rail round the top, one burner ring, red wheel on the front, brass
  cradle, elbowed flue, copper fuel pipe. Rust and the "SHIPMATE No 2 DIESEL" plate are painted on. No oven and no oven door, no second ring.
- **It swings** on pivots at its two sides, as in the picture, so it stays level as the boat rolls side to side. Heavily damped, with little travel. Shoves, heavy
  pots and hauling on the wheel rock it; a full kettle never slides off by itself. Why the pivots are not a joint: `physics/stove.js`. It cannot be taken hold of.
- **Wheel:** taken at the rim, right where it is touched, and carried round by the hand, most easily with the window wipe. Anticlockwise opens. About one turn from shut to open. Off, low and high, in
  hard steps. Diesel never runs out.
- **Lighting:** the lighter is drawn to one spot on the edge of the ring, always while it is not burning, and lights it in about a second if the fuel is on. A kettle in
  the way keeps the lighter out only by being there. A lighting hole on the front was turned down. It starts unlit; shutting the wheel puts it out.
  Fuel left on without a flame does nothing.
- **Fire:** looks like the lighter's flame: flat shapes, dotted halo, dotted bands of warm tint close by. No shadows. A little smoke from the funnel.
  It never hurts you, and only food burns.
- One fire, so one pot, pan or kettle cooks at a time. The rest of the top is plain iron to put things down on.
- *Not built yet, comes with the kettle:* a slight magnet centres what is set down on the ring, only while it is in the hand. It is on the fire or it is not.

## Water

- A small metal sink in the new counter, draining overboard: it never fills. A kettle or mug stands in it under the tap.
- An on/off lever beside the tap, which stays where it is put. No foot pump, no hand pump (both turned down). The tank never runs dry.

## Kettle

- Black iron, held by its top handle, upright, in one hand. Not pocketable. Starts empty on the stove, beside the ring.
- The lid stays on and lifts by itself under the tap. Holds about four mugs, fills in about 8 s, and is clearly heavier full.
- Boils in about 60 s full and 20 s with one mug, on high: a faint hiss, wisps, then strong steam and a rattling lid. Hot for a few minutes off the
  fire. Never boils dry.
- **It whistles:** rising over a few seconds once it boils, for as long as it is left, dying away off the fire. Heard on deck, muffled. The cap on its
  spout flips open to pour.

## Coffee and tea

- Straight in the mug. The coffee tin or the tea tin tips in one scoop, the kettle's spout is drawn to the mug and fills it, in either order. It darkens over a few seconds:
  coffee nearly black, tea amber. Cold water makes nothing. Neither tin runs out.
- Turned over, thrown or knocked down, a filled mug empties with a small splash. Walking and the swell never spill it. No stains yet ([later.md](later.md)).
- Pulled right in, a filled mug comes to the mouth and tilts for a sip; held there, more, about five in all. Pushed away, it stops. Filled it does not go in the pocket.
- The mug starts on the counter, the two tins by the wall there until there are cupboards. The lighter stays in the top drawer.

## Sounds

Those in the game are in the sounds README. Still to be cut, from the user, freesound.org, both CC0 (checked 2026-12-30), measured, not heard, by an agent:

| Clip | What to cut |
| --- | --- |
| 264475 kettle whistle, aglinder | sputters 27 to 53 s, whistles steadily 54 to 60 s, dies away 60.5 to 66 s |
| 519123 boiling water, LilMati | steady 6 to 28 s, then slowly fades; a click near 75.5 s |
