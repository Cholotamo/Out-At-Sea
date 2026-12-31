# Rope

Agreed 2026-12-31. Status: **step 1, the loose rope, is built (v0.55.9); the rest is only designed.** Words are defined in [CONTEXT.md](../CONTEXT.md) (Rope).

Why: to fill the bucket with sea water and bring it aboard, for cleaning stains later. What sea water does once aboard (salt, kettle,
drinking, stains, cleaning) is not decided yet; until then it acts like any other water.

## The rope

- **One, about 6 m long and 5.5 cm thick,** where the old scenery coil was on the aft deck; that one goes, and the wrench lies on the deck beside
  it. The rail is 2.7 m above the water amidships, 3.1 m at the bow and stern.
- **Low poly and in segments, like the pillow:** one skin with six flat sides over 20 segments of 30 cm. It had 30 of 20 cm, and 10 of 60 for speed; but the
  hand has a segment by its middle, and 60 cm lies across it like a stick, so that no joint, however loose, makes the rope look limp.
- **Always a real rope,** whether it hangs, lies or trails. A hand takes the segment nearest the tap, anywhere along it, and each hand can hold one.
- **It touches the deck, the rail, doors and loose things,** and rubs over the rail, which helps to hold a load. It is light, so mostly it gives way itself.
  It passes through the player, itself, and the object it is tied to near the knot, or that would shake. Wrapped round something it may
  hold, but that is not promised. If the phone gets slow, touching loose things is the first to reconsider, with the user.
- **A door does not shut on it:** it stays ajar until the rope is cleared. So do the fore hatch and the drawers.
- **It sinks slowly,** like natural fibre, so slack hangs down beside the bucket. Getting wet changes nothing.
- Not pocketed, coiled or not.
- **It is held and thrown as anything else is** (the user, 2026-12-31, v0.55.6: as little as possible of its own in other systems), only harder for its weight:
  `hand` in `src/config/rope.js`. Gone are a spring joint for the hand, needed while a segment weighed 0.2 kg, a throw that took the neighbours along, and
  13 cm between two hands on it.
- **Known, from that:** with both hands on it they hold it at nearly the same spot, as it passes through itself, and a double tap there lets go of the
  wrong one in some 4 of 10. Pulled in, a hand goes to its own side and nearly all go right: fine so (the user). Letting a held segment touch the others did not part them.

What it took to keep it steady (settings in `src/config/rope.js`):

- **Thicker, heavier and looser than at first** (the user, on trying v0.55.0): 5.5 cm for 3.8, 6 kg for 3.6, and freer to bend.
- **Its skin turns no faster than the rope itself.** Worked out anew every frame from one end, it leapt round by up to 170 degrees in a frame, seen as flicker. Nor may it leap where
  the rope folds back on itself (v0.55.4).
  Nor does a carried rope pulse as something to take, though the other hand can take it.
- **8 more solver rounds.** With 9 kg at a hard pull its joints open 12 mm; with 4 rounds 23, with none 95 (at 0.12 kg a segment).
- **A segment is as hard to spin about its length as to tip over,** and three times harder to turn at all than it should be. With its true inertia, next to none, the rail set it spinning at 30 rad/s and what hung
  over it never came to rest. This also cut the opening when swung about from 71 to 12 mm.
- **Its segments rub at their joints** (v0.55.2). Without friction there, every pick-up set them whirling at up to 30 rad/s and the rope flipped over in the
  hand: the user saw it jerk about. Loose is limp, not frictionless. Measured in the pick-up itself; held still, it had looked calm.
- **It is to feel like the pillow, weighty but light** (the user, 2026-12-31, v0.55.3): on the same soft spring, sagging and swinging a little. Drawn straight to
  where the player points it was jolted at every turn.
- **How the hand works for other things is not to be changed for the rope** (the user).
- **Its skin turns at a joint in two steps,** 7.5 cm to either side, as the pillow's is blended: one hard corner looked like a folding rule.
- **The joints of v0.55.2 on the soft pull** (the user, 2026-12-31, v0.55.9): it springs back only from a bend over 95 degrees at a joint. What had jolted it was
  the pull of then, straight to where the player points (416 m/s², now some 40), not the joints. Those before, that did not rub, still whirl for 4 s.
- **Turned down** (the user, 2026-12-31, tried in v0.55.7): floppier, held by a joint through `grabAt`, so that both sides hung straight down from the hand, with
  joints that rub a tenth as much, half the damping, and a skin that turned more tightly at sharp folds. Taken out whole; why was not said.
- **Cost:** 0.45 ms a frame with 30 segments beside 1.25 for all the rest without drawing, on the machine it was built on; about two thirds of that with 20, 40% with 10 (2026-12-31). Not measured on the phone.

## The coil

- **Tapping the loose rope in the hand coils all of it into that hand** (Use, F on a keyboard), like a tape measure. It slips past whatever is in the
  way, so that it cannot jam. With an end tied, the tap does nothing.
- **Taking the coil takes all of it,** to carry, set down or throw. A short end sticks out: pulling that, or going away with it tied, pays
  rope out, and the coil shrinks until it is gone. It never falls loose all at once.
- Its coiled part needs next to no physics, which spares the phone.

## Tying and untying

- **The rope end is drawn to a tying place like the lantern to its hook,** and ties at once: a loop of two turns, and a small sound. The object may stand,
  hang or be in the other hand. Only an end in the hand ties. Once untied, it has to go out of reach before it ties again.
- **Untying takes a pull apart:** one hand on the rope end itself, the other on the object, for about half a second against some resistance. Holding
  the rope any higher never unties it, however hard the pull: bringing the bucket aboard looks much the same. From the boat one hand is enough.
- **Tying places at first:** the bucket's handle, the four bollards, and a new iron ring inside the rail amidships on each side, where the
  rail is lowest and no bollard is in reach. Others are data on the object, each to be tested by itself.
- One knot to a tying place. Not to be tied: the two ends to each other, round the rail, or the middle of the rope.
- Untying by an event may come later.

## Hauling

- **No new gestures.** Take a segment, spread to pull it in, take the next with the other hand (a grab goes to the free one), pull, let the first go, and so on.
- **On a PC a click takes the rope and another lets it go,** as with things from a pocket: with a button held down there is never a second hand. An
  object the rope is tied to stays in the hand the same way while the other hand has the rope, or it could not be untied.
- **The hand feels the load, not the segment.** A hand's strength goes by the weight of what it holds, so on a light segment alone it could not lift
  9 kg. One hand always holds the full bucket. It is felt as lag: the hand comes up slower, the rope hangs straight.
- **Something too heavy or caught** stays where it is, and the rope slips from the hand in the end.
- **Let go with both hands,** and it runs out until something stops it, the knot at its other end or nothing.
- **Walking off with it:** a loose thing drags along and slows the player as a crate does. Tied fast, it slows them to a stop, then slips from the hand. It
  never pulls the player or moves the view.

## Drawing water

- **Let the bucket float, then jerk the rope to tip it:** its rim goes under and it fills as it already does. One or two jerks should do. Nothing fills by itself.
- **The rope does not bring it over the rail.** Hauled up it hangs outside, and the free hand lifts it over by the handle.

## Overboard

- The rope and what is tied to it are one chain. Nothing on it is lost while any of it is held, tied to the boat or lying aboard. All of it in the
  sea, it comes back as anything does: each to its own place, untied, the rope coiled.
- **Keep this loose: coming back by itself is to be taken out of the game later** (the user, 2026-12-31). The rope only answers whether something is
  secured aboard; `lostAtSea()` in `src/physics/floating.js` asks it, and the rope hears `respawn` like anyone else. No timers and no way back of its own, and it must
  work as well for things that stay in the sea for good.

## Sound

- **Creak under load:** `rope_creak_01..04` in `src/assets/sounds/props/`, one at random, louder with the load, only when a heavy one comes on or swings.
  An empty bucket does not creak. **As recorded it sounds like hauling a piano** (the user; it held a ferry): the bucket must sound a lot lighter, so
  higher, shorter, thinner and quieter.
- Rubbing: the fabric drag. Tying, untying, landing: impacts there are already, pitched.

## Order of building

Each step a version of its own, to try on the phone.

1. **Loose rope: built,** `npm run test:rope`. It starts loose; its sounds are only the thumps of cloth.
2. **Tying and hauling:** knots, tying places, the rings, the bucket empty and full.
3. **Drawing water:** tipping, filling, over the rail, Overboard.
4. **The coil.** From then on the rope starts coiled.
5. **Sounds and stress cases.**

## Turned down

- A tap further along moving the slack hand there: no new grabbing.
- The coil dropping loose all at once when tapped.
- Rope passing through doors and loose things.
- Marked places to grab it by.
