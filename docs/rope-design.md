# Rope

Agreed 2026-12-31. Status: **step 1, the loose rope, is built (v0.55.10); the rest is only designed.** Words are defined in [CONTEXT.md](../CONTEXT.md) (Rope).

Why: to fill the bucket with sea water and bring it aboard, for cleaning stains later. What sea water does once aboard (salt, kettle,
drinking, stains, cleaning) is not decided yet; until then it acts like any other water.

## The rope

- **One, about 6 m long and 5.5 cm thick,** where the old scenery coil was on the aft deck; that one goes, and the wrench lies on the deck beside
  it. The rail is 2.7 m above the water amidships, 3.1 m at the bow and stern.
- **Low poly and in segments, like the pillow:** one skin with six flat sides over 10 segments of 60 cm (the user, 2026-12-31, twice; 30 of 20 cm and 20 of 30
  were tried). The skin turns over 15 cm to either side of a joint, so that every straight piece seen is 30 cm.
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
- **A segment is as hard to spin about its length as to tip over,** With its true inertia, next to none, the rail set it spinning at 30 rad/s and what hung
  over it never came to rest. This also cut the opening when swung about from 71 to 12 mm.
- **Its segments rub at their joints, dry** (v0.55.10). Without friction every pick-up set them whirling, and the rope flipped over in the hand. With friction like
  syrup, ever more the faster they turn (v0.55.2 on), it was calm but came down "daintily" (the user): 1.2 to 2.3 s for a drop that takes 0.5. Now it has a most,
  a third of what the rope's own weight does: calm in the hand, and down in under 0.9 s.
- **It is to feel like the pillow, weighty but light** (the user, 2026-12-31, v0.55.3): on the same soft spring, sagging and swinging a little. Drawn straight to
  where the player points it was jolted at every turn.
- **How the hand works for other things is not to be changed for the rope** (the user).
- **Its skin turns at a joint in two steps,** 15 cm to either side, as the pillow's is blended: one hard corner looked like a folding rule.
- **Its joints bend freely** (the user, v0.55.9): only all but shut do they push back. What had jolted it in v0.55.2 was the pull of then, straight to where the
  player points, not the joints.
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

Built in v0.56.0, `npm run test:haul`; `src/interaction/haul.js`, settings in `src/config/haul.js`. Asked for by the user: the least intrusive way, with no
say in other systems. Anything in pieces with `tuning.hauled` could use it; the rest of the game only makes the few calls named in that file.

- **A full pull goes to the hip, by the way into the pocket,** in every posture, but the rope stays in the hand, solid and with its weight. The old
  pull stopped short of that and mostly took up slack: 3 cm at the far end. Now each brings in about one segment, 60 cm.
- **There it stays, and nothing is let go by itself** (the user, v0.57.0). A free hand takes the next segment and holds it, all within that one spread. A hand
  already on the rope, wherever, is not affected.
- **The next spread is the other hand's:** the one at the hip lets go and reaches for the segment after, while the other pulls. Not before the arm
  that took over is really there, a third of a second.
- **Pushed away again,** the rope goes out in the hand that pulled it, and what the free hand took by itself is let go. What it held before stays.
- **If the hand at the hip lets go** some other way (tapped, slipped), what the other took is from then on held as anything else.
- **Before that** (v0.56) the hands changed by themselves at the end of a pull, with the first letting go at once, later a third of a second after. It never
  looked right: the pull had no end one could see, and the hand at the hip was gone as soon as it got there.
- **Ahead** is the side of the rope that lies further in front of the player's feet, or is overboard. If neither side is, as with the end over the rail
  and the rest on deck behind the player, there is no next segment: what is aboard already is not hauled back out (the user, v0.57.1).
- **Lying across** in front of the player, a side counts as neither, and nothing is taken (the user's idea, v0.58.2): each side is taken as if drawn out
  straight and held against the way the player faces. How far it leads counts as well as the angle, for a heap at the feet has an angle too. A haul that is
  going on keeps its way through a look aside.
- **The player can change it in the middle of a haul** (v0.58.0) in three ways. Turning round, by 100 degrees, to where rope lies: the free hand lets go and
  takes the segment on that side, so the new way shows before the next spread. Or taking hold by hand, on either side: that is the way from then on, and as
  that hand pulls, the one at the hip lets go. Or walking, half
  a metre from where they last pulled, until the rope on the other side is the one clearly further ahead: backwards from the heap will do, without any turn (the
  user, v0.58.1). At the end of the rope, with nothing left to take on this side, it is enough that the rest lies well ahead, however that came about. On the spot, less than a clear turn changes nothing, or a look at the heap at the feet would haul it back.
  Turned down: the segment nearest the middle of the view, which small movements would flip.
- **With the other hand busy** the next spread makes the same hand let go, take hold again a quarter of a second later and pull; some runs back meanwhile: the
  price of one hand.
- **One spread is one pull.** The rest of it does nothing: the next pull needs a new one. On a PC the wheel has to rest for a quarter of a second.
- **Half a pull stays where it is** and can be pushed out again. At the end of the rope there is no next segment, and the hand keeps the end.
- **The hand leads and the rope follows** (`firmly()`). At first only the place it went to was the pocket's, and the hand trailed after whatever the
  rope did: up, then across, catching on the rail, never quite at the hip. The user, leaning over the rail in third person: "it looks rough". Now
  the hand makes the pocket's one smooth stroke, and the piece in it, jointed to the hand, passes the rail as a pocketed thing does. The rest of
  the rope still meets the rail.
- **Pushed out again it goes as a thing from the pocket does,** low over the rail. What a hand lifts over it is raised until all of it is clear;
  the piece counted as a stiff 60 cm, the hand went up by the face and the shoulder rolled over after it (the user's video, v0.56.1). A rope
  bends: only the hand has to clear.
- **Paying out** (`interaction/payOut.js`, the user's design) is hauling in reverse. Pushed right out, the free hand goes to its hip, takes whatever rope is there and
  waits; the next pinch is that hand's and the outer one lets go. One pinch is one push, about 1 m; fingers are lifted between, as in hauling.
  - **The code of hauling is not to change for it** (the user). It borrows hauling's moves (`takeOn()`, `firmly()`, `pullsNow()`) and hauling knows nothing of it.
  - **What you see is what counts:** is the free hand at the hip, the next pinch pays out. Only a clear pull, a quarter of the stroke, lets that hand go and hauls.
    Fingers open a few px whenever they lift. v0.59.1 took 2 px of that for a pull and ignored the next pinch, in nearly every try: the user had "to keep
    retrying" and had it taken out. The tests had pinched like a machine; they now tremble, drift and open again.
  - **The side you face goes out,** and the free hand takes from the other. The rope counts as a straight line through the hand; lying across, nothing happens, as in
    hauling. What hangs overboard counts as ahead. Once under way, turning round or walking changes it as it does for hauling.
  - **A throw stays what it was** (the user missed it in v0.59.1): a fast push within half a second of a pull, also in the middle of a haul. A push after a push never throws.
  - The rope between the hands has 55 cm to spare, and a hand gives way when it is taut; else the two pulled against each other and both slipped.
  - What the free hand takes pushes nothing until it pays out (`pushNothing()`): it was forced through the seat of the chair they sat on, and tipped it.
  - Every piece is slowed to 4 m/s once per frame meanwhile (`calm()`): dragged from the heap the loose end whipped. Over 168 strokes one went faster than 8 m/s,
    at 9.8, and ten without it, up to 15; hauling has as many and as fast.
- **On a PC a click takes the rope and another lets it go,** as with things from a pocket: with a button held down there is never a second hand. An
  object the rope is tied to stays in the hand the same way while the other hand has the rope, or it could not be untied.
- **The load slows the hand:** how far the rope's joints are pulled open there tells how hard it pulls. 9 kg comes up as surely as nothing.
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
2. **Hauling: built. Tying next:** knots, tying places, the rings, the bucket empty and full.
3. **Drawing water:** tipping, filling, over the rail, Overboard.
4. **The coil.** From then on the rope starts coiled.
5. **Sounds and stress cases.**

## Turned down

- A tap further along moving the slack hand there: no new grabbing.
- The coil dropping loose all at once when tapped.
- Rope passing through doors and loose things.
- Marked places to grab it by.
