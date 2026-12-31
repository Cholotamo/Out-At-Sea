# The galley

The stove, water, and what is cooked. Agreed 2026-12-30. **Built: the stove** (from v0.41.0), **sink, tap and
kettle** (from v0.42.0), **coffee, tea and drinking** (from v0.48.0).
The rest is agreed only in outline. The room: [cabin-design.md](cabin-design.md). Tools drawn to things: [special-interactions.md](special-interactions.md).

## What it is for

- The feel of it: a valve, steam, sizzle, pouring. No recipes to get right, no hunger. Food visibly changes (raw, golden, burnt), and asks nothing.
- What is made is eaten or drunk, in bites or sips. Each meal or drink has one clear moment when it is finished: later that moves the day on ([later.md](later.md)).
- **Physics before rules.** The wheel and the lever are ordinary hinged things, held and moved like the doors, with no gesture of their own.
  What blocks a thing is what is in its way, never a condition in the code.

## Versions, each tried on the phone before the next

1. Stove: wheel, fire, flue, and the new counter.
2. Sink, tap, kettle, boiling, steam, whistle.
3. Coffee, tea, drinking.
4. Cupboards that open. 5. Tin opener, tins, frying pan, wooden spoon, plate. 6. Potatoes: knife, board, pot, chips, oil, salt. 7. Fish.

## Stove

- Between the funnel casing and the present counter, beside the casing: the flue bends into the casing's side. New counter fills the rest, so the
  galley is one piece. The porthole stays clear.
- After the user's picture, in real shapes: black iron body, brass rail round the top, one burner ring, red wheel on the front,
  elbowed flue, copper fuel pipe. Rust and the "SHIPMATE No 2 DIESEL" plate are painted on. No oven and no oven door, no second ring.
- **Bolted down**, on four feet, and as fixed as the counter (2026-12-30). A stove that swung on side pivots, staying level in the roll, was built in v0.41.0
  and turned down. What stands on it is held by friction, the rail and the ring's magnet.
- **Wheel:** taken at the rim, right where it is touched, and carried round by the hand, most easily with the window wipe. Anticlockwise opens. About one turn from shut to open. Off, low and high, in
  hard steps. Diesel never runs out.
- **Lighting:** the lighter is drawn to one spot on the edge of the ring, always while it is not burning, and lights it in about a second if the fuel is on. A kettle in
  the way keeps the lighter out only by being there. A lighting hole on the front was turned down. It starts unlit; shutting the wheel puts it out.
  Fuel left on without a flame does nothing.
- **Fire:** looks like the lighter's flame: flat shapes, dotted halo, dotted bands of warm tint close by. No shadows. A little smoke from the funnel.
  It never hurts you, and only food burns.
- **Heard through the wall:** on deck with the door shut only a dull hum close to the cabin, a few steps off nothing (2026-12-31). With the door open more of it,
  still duller than inside. The recording is all low rumble, so the filter that dulls other sounds did nothing to it: it brings its own wall (`BURNER_WALL`, `config/audio.js`).
- One fire, so one pot, pan or kettle cooks at a time. The rest of the top is plain iron to put things down on.
- A slight magnet centres the kettle on the ring, only while it is in the hand, sideways only. It is on the fire or it is not.

## Water

- A small metal sink in the new counter, draining overboard: it never fills. A kettle or mug stands in it under the tap. It sits in
  the middle of the counter, with free top on both sides: towards the stove, and forward for the mug and tins.
- An on/off lever beside the tap, up for off and pulled forward for on, all brass (a white knob was turned down). Like a switch it tips over to whichever end is nearer, and stays there.
  No foot pump, no hand pump (both turned down). The tank never runs dry.

## Kettle

- Black iron, held by its top handle, upright, in one hand. Not pocketable. Starts empty on the stove, beside the ring.
- The lid lifts by itself under the tap. Holds about four mugs, fills in about 8 s, and is clearly heavier full.
- Boils in about 60 s full and 20 s with one mug, on high: a faint hiss, wisps, then strong steam and a rattling lid. Hot for a few minutes off the
  fire. Never boils dry. The flames spread out round its foot, or they would be hidden under it.
- **The lid comes off** (2026-12-30) when the kettle, out of the hand, is knocked or tilted past about 60 degrees: a loose thing, to be picked up
  like any other, not pocketable. Picking up the kettle brings the lid back onto it by itself, from anywhere.
- **Turned by hand** (agreed 2026-12-31) in the rotate mode, like anything else, it follows the finger and stays as it is left. From about 15 degrees it pours out of the spout
  onto whatever is there: a trickle at first, more the further it leans, a full kettle sooner than one nearly empty. Upright, neither walking nor a swell spills any.
- **In the hand the lid falls off only when the kettle is turned right over**, past 90 degrees, on purpose. Tilted less, away from the spout, nothing comes out. It stays off until the
  kettle is picked up anew, and without it the water runs over the rim too. Turned down: the lid swinging open on its hinge as it tilts, and coming back as soon as the kettle is upright.
- **Out of the hand it spills over the open rim**, never out of the spout. Water running out of the spout whenever it lay on its side was turned down.
- **It whistles:** rising over a few seconds once it boils, for as long as it is left, dying away off the fire. Heard on deck, muffled. Without its lid it
  only steams. The cap on its spout flips open to pour (version 3).

## Water between vessels

Agreed 2026-12-30. Kettle, mug and bucket hold water, and it passes from one to another, with whatever colours it. No fluid is simulated.

- **One rule, no pairs:** what leaves a vessel falls straight down, into the open vessel under it or onto the boat. So a kettle thrown into the bucket
  empties into it, a tipped bucket fills the mug, and the tap fills whatever stands under it, with no code for any of these.
- **What leaves it:** what it is too tilted to keep, a part of it on a knock, and what no longer fits. None is lost on the way, and it takes its heat along.
  Walking and the swell spill nothing: held, a vessel must lean right over first.
- **Streams** fall on after the vessel stops spilling, front and end alike; the splash and a new puddle come as the first of it lands. Drawn only while it ran, a short
  spill vanished halfway down.
- **Out of the kettle's hole** the water runs down its side and falls where that curves in under it. Falling from its widest edge, it hung in the air beside the kettle.
- **Puddles:** the water stays where it lands, stops at edges and walls, and dries in some minutes. In the sink it drains, in the sea it is gone. Stains: [later.md](later.md).
- **Puddles that meet** (agreed 2026-12-30) look like one: no darker middle, no seam. Colours run smoothly into each other and even out in about 10 s. Water thins
  a coloured one, and what is spilled into a puddle mixes by amount, so a few drops barely tint it. Vessels mix the same way.
- **To come with stains:** water dries to nothing, coffee and tea leave a faint stain with a darker rim, and water on it wets it again and lightens it. Few at
  once, the oldest fading. Turned down as costing much for little: flowing liquid, and painting on the floor's texture.
- **Dipped** (from v0.52.0): a vessel whose lip is under the water of a wider one fills from it, the mug in the bucket in about half a second, and that one is so much
  lower. It takes colour, warmth and powder along. Left under, both even out: [floating.md](floating.md). In water that does not reach its lip it stays empty, as it does upside down.
- **The bucket** holds five kettles, less than its size would, so that one kettle covers its bottom. Full it hangs lower and swings less. With water in
  it, it is always taken by its handle: hung from its rim it would tip out.
- With water or powder in it, the mug does not go in the pocket. Dry powder falls out turned over, or on a hard landing even if it lands upright; set down or dropped a little way it stays. The sea fills them, but they come back empty.
- **Kettle over the mug** (from v0.45.0): held near it, the kettle is drawn to the mug's side, on the side of the hand that has it, turns its spout to it, tips
  and fills it in about 2.5 s. The mug stands on something or is in the other hand. Full, the kettle rights itself and waits there until the hand moves off;
  let go at once, it went through the mug to where the hand pointed. It does not pour again until a quarter of the mug is gone. By itself the spout pours nowhere else.
  Once the player has tilted it by more than 15 degrees the mug lets it be, until it is upright again.
- **Heard** (from v0.46.0): the bucket's water slops as it is carried, knocked or set down, not as it stands in a swell; spilled water splashes when it lands, not when
  it leaves. Only the bucket sloshes. The tap was too loud at a gain of 0.3 and is at half that.
- Turned down: drawing the kettle to the bucket.

## Coffee and tea

- In the mug or in the kettle (from 2026-12-31), powder and hot water in either order. It darkens over a few seconds: coffee nearly black, tea amber. Cold water makes nothing. Neither tin runs out.
- **In the kettle** a scoop is no more than in the mug: a full one needs about four. The lid lifts by itself for a tin, away from it, as under the tap. Of mug and kettle the nearer gets it.
- **The tins** (from v0.49.0): held near the mug or the kettle, on the counter or in the other hand, the tin is drawn to it, opens, and tips in **one scoop**. It rights itself, waits there like the
  kettle does, and gives another only once the hand has moved well off and come back. It is drawn somewhat less far out than other tools (as far as those was too strong, half as far too weak); more weakly still until it has once been clear of
  the mug since it was picked up, and after its scoop, so that it passes by and comes away easily. While it tips it holds on.
  The mug at the mouth is left alone, by the kettle too. Two scoops make a stronger, darker drink. Turned down: pouring for as long as it is held
  there, and refusing a second scoop.
- **Hot enough is seen:** a mug steams just as long as powder still turns to coffee or tea in it. Powder in cold water waits, also poured back into the kettle and boiled there.
  It runs over with the water when a tap is left on, out of the kettle too: keeping it in was tried in v0.55.1 and undone (2026-12-31).
- **A mug warms on the stove's ring** like the kettle, about 20 s from cold: gone cold it steams again, and powder afloat dissolves. It never whistles.
- **Drinking** (from v0.50.0) is no animation of its own. Pulled right in, the mug comes to the mouth and stays level there, handle to the hand's side, so that you see into it.
  Looking up leans it, and what runs over its lip is drunk: a little up is a sip, further up more, well back empties it, without a last mouthful left behind unseen (it kept the mug out of the pocket). Looking level again stops it.
  Glancing up a little, walking, or looking up with the mug held out drinks nothing. Looking down at the feet, or with a compass or book up in the other hand, it comes away from the mouth.
- At the mouth the mug never spills: it waits until its lip is at yours, however quickly you look or turn. Let go of, it does.
- Plain water can be drunk too, and hot drinks do no harm.
- **The player is silent**: no sip, swallow or breath. A finished drink is just an empty mug. Coffee and tea are counted by the amount drunk, a full mug's worth as one, whichever mug it came from; not shown.
- Turned down: about five fixed sips that tilt the mug by themselves.
- The mug starts on the counter, the two tins by the wall there until there are cupboards. The lighter stays in the top drawer.

## Sounds

A scoop of powder is heard as it lands: six clips the user picked, the same for a dry mug and a wet one (turned down: clips of their own for a wet one, and salt).

Those in the game are in the sounds README, all CC0 from freesound.org. The tap and the kettle filling were found by an agent
that cannot hear them: the user may want others.
