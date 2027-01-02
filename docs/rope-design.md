# Rope

Agreed 2026-12-31. Status: **the loose rope (v0.55.10), hauling (v0.58.2) and paying out (v0.62.2) are built, and the user likes all three (tried on v0.62.3); tying to the boat (v0.63.0) and to the bucket (v0.64.0) is built, and sea water can be drawn with it; the coil (v0.65.0) and its throw (v0.66.0) are built, and its sounds (v0.67.0)** (Order of building, below). Words are defined in [CONTEXT.md](../CONTEXT.md) (Rope).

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

Agreed anew with the user 2027-01-02, and built (v0.65.0), `npm run test:coil`. Tried and approved by the user.

- **Two states and one tap between them** (the user): a tap on the loose rope in the hand (Use, F on a keyboard) coils all of it into that hand, and a tap on the coil in the hand makes it loose. It replaces what was agreed on
  2026-12-31: a short end that stuck out and was pulled to unwind it bit by bit. Paying out does that already.
- **Anywhere along the rope will do,** as long as a hand has it: the hand nearest gets the coil, another one on the rope lets go. What a hand has of something else stays.
- **With an end tied,** to the boat or the bucket, the tap does nothing.
- **Made loose, an end is in the hand** (the segment before its tip), as that is what one ties, or puts over the rail. The rest falls open from there.
- **It runs into the hand in half a second, and the coil grows turn by turn;** the other way the same. An instant swap was turned down. Only what is seen takes that long: it slips past whatever is in the way, so that it cannot jam.
- **A ring of four turns, 45 cm across** (over a bundle wrapped round its middle). Flat on the deck; in the hand it hangs by its rim, longer and narrower. Floppy like the pillow, and it lands without a bounce.
- **Held and carried as anything else is,** in one hand. A pinch moves it, without hauling, and it is not drawn to a tying place: first loosen it. Not pocketed.
- **Thrown, all of it goes out loose and the hand keeps an end** (the user; v0.66.0). The gesture is that of any throw. It turns loose as it leaves the hand, the far end fastest, and stretches out nearly straight, about 5 m, the way they look;
  a soft throw goes less far. The hand keeps the end after that as it would any held rope. There is no way to throw the coil whole: a double tap drops it as a coil. The loose rope's throw stays as it was: it leaves the hand.
- **The rope starts coiled,** and comes back so.
- **How:** two things, of which one is in the world at a time, as with the kettle's lid: the segments, or one floppy prop (`src/world/coil.js`). `src/physics/coil.js` swaps them, `src/render/ropeRoll.js` shows it. A rope has a coil if its row has `coil`.

## Tying and untying

Agreed anew with the user 2027-01-02. **Built for the bollards and rings (v0.63.0),** `npm run test:tying`, **and the bucket (v0.64.0),** `npm run test:bucket`, not yet tried by the user; `src/interaction/tying.js`, settings in `src/config/knots.js`.

- **It must feel intentional** (the user): an end ties only while the hand has that end segment and is aimed at the place, from about 35 cm beside it. Not from the hip, not an end the free hand
  took by itself, not one just picked up beside a bollard or just untied: that hand has to be aimed elsewhere first.
- **It goes by where the player looks,** hardly by how far out the hand is; else the hand had to be sent out to the right depth first.
- **Hauled in to its very end, it ties once that hand is sent out again** (the user's recording, v0.64.2). A hand that has hauled went on leading the rope until it let go, arm straight or not, and never tied.
  Aimed at the place and sent out past half-way, it stops leading. Not while it is at the hip, nor within 0.4 s of a pull.
- **The hand keeps hold** (the user); letting go by itself as the knot is done was turned down.
- **The knot is a thing of its own** that appears, as the one on a fence post does with a lead in Minecraft (the user), and takes none of the rope's length. A figure of eight round both
  posts of a bollard (the user's choice, over two turns round one post), a short sleeve on a ring or a handle.
- **Only a pull on the end segment unties it:** a spread by the hand that has it, from a bollard or ring with one hand. Walking, turning, letting go or hauling never does; walked off with, the end
  slips from the hand. A third of a full pull, 20 cm, and no waiting: 10 cm, as agreed at first, are 18 px of a spread, which fingers do by shifting. Less is forgotten.
- **Hauling and paying out never take a tied end by themselves,** as the next pull would undo it.
- **A knot never gives way by itself.** Untying by an event may come later.
- **A tap on the knot** takes the rope end there; on the bucket it takes the bucket.
- **Tying places:** the four bollards, an iron ring inside the rail amidships on each side, and the bucket's handle, in the middle, where the hand may hold it too. Each is data.
- **The rings are 57 cm below the top of the rail,** not right under the cap as agreed: the end segment is 60 cm and stiff, and tied higher it would stand up over the rail. So it bends right at
  the edge. Grey, as black could not be seen on the bulwark.
- **A tied end passes through the bollard's posts,** and through nothing else.
- One knot to a tying place; both ends may be tied. Not to be tied: the two ends to each other, round the rail, or the middle of the rope.

### The end of a tied rope

Asked for by the user (2027-01-02), who saw a tied rope stretch and slip from the hand as it was paid out. `src/physics/tether.js`, `npm run test:taut`. For hauling and paying out alike:

- **Taut between the hand and the knot is the end of the rope.** The push or pull stops there and the hand keeps its hold, wherever the arm is by then; the rope never looks stretched. More of
  the same does nothing, and the other way goes as usual.
- **The hands do not change if the next one could go no further either,** and the free hand does not take a piece that would leave it no room.
- **Walking away from the knot** slows the player, and then the rope slips from the hand.
- **Neither ever undoes the knot.** Only a pull that began with the hand on the tied end does; one that began as hauling and came to that hand does not.
- **Only for a tied rope.** What is heavy or caught slips as it did, and an untied rope takes no part in any of this.
- **How it knows:** by the length of rope to the knot, straight or over the top of the rail, before the hand goes there, and not by how hard it pulls, which shows only once it is stretched. Round
  anything else, as the corner of the cabin, it is known only by the pull, and the hand gives way a little.

### The bucket on the rope

Built in v0.64.0, `npm run test:bucket`. What was found while building, and what came of it:

- **Anything loose can have a tying place:** a row of `TYING_PLACES` with `on`. Only the bucket has one. What is loose comes along with the rope, so its knot is no end of the rope to a push or pull.
- **With a rope on it the hand takes the bucket by its handle,** wherever it is tapped, as it does when there is water in it: by its side the rope turned it over.
- **Hauled up it stops under the rail,** its handle some 55 cm below the top when standing upright. Further, its handle came up against the cap and it was turned on its side and emptied. Stopped like the end of a tied rope.
- **It goes up no faster than 1.6 m/s.** A quick pull jerked it up past its own rope at 4.6, and it came down on its side: of 8 litres 0 to 2 came up, standing upright, and now 4.5.
- **The side of the boat is solid down to the water** (v0.64.0). Before, there was nothing below the edge of the deck: what hung there swung in under it, caught on it on the way up and was flung off. Now 7 of 8 litres
  come up when leaning out. The rope and all else overboard meet the side too.
- **Some water is always lost:** most in the first pull out of the sea standing upright, and if it is dragged low over the rail instead of looking up with it.
- **The full bucket does not clear the deck** in a hand that has the rope and looks level: it sags by its weight, and is dragged. Looking up lifts it.
- **Turned down after trying:** letting the tied piece pass through the rail as the one in the hand does, and steadying the bucket by its water as in a hand. Neither kept more water in it.

## How it is put together

Asked for by the user (2027-01-02, v0.62.3): the rope is to know nothing of hands, pocket and body, nothing is to stand in both hauling and paying out, and another rope is
to be data.

- **A rope is a row of `ROPES`** in `src/config/rope.js`: a fishing line or a lashing is another one, and no code. How much goes in or out at a time is 60 cm, in however many
  pieces that is. `npm run test:ropes` adds a line of 20 thin pieces and plays with it.
- **Hauling and paying out are one thing in two directions,** `src/interaction/handOverHand.js`: whose turn it is, when the free hand takes hold, when it lets go. `haul.js` and `payout.js`
  say only where they differ. What both ask of the rope, which side lies ahead above all, is in `ropeInHands.js`.
- **The hand leads and the rope follows** in `src/physics/handLead.js`, for whatever brings a rope along.
- **A knot is a thing of its own** (the user, v0.64.3): `src/physics/knots.js` joins any piece that can be tied to any tying place, and knows of no hand, gesture, bucket or bollard. What it has to say
  it tells as `untied`. How a hand makes and undoes one is `src/interaction/tying.js`; where a place is and what hangs together, `src/physics/chain.js`.
- **A tying place is a row of `TYING_PLACES`** in `src/config/knots.js`, on the boat or on anything loose, and no code. Where a bollard differs from a handle is in its row: how steeply the end comes in
  (`rise`), whether it lies in among posts (`posts`), what the knot looks like (`look`). `npm run test:tieables` adds one on the crate, the chair and the boat, and ties the rope and a thin line to each.
- **What a place must be like:** clear of what is solid. Inside the chair's top rail the wood kept the end 10 cm away and it never tied; 2 cm above it, it does.
- **Where a point on a piece is, and how far a joint stands open,** is asked of `src/physics/pieces.js` by tying, hauling and the taut rope alike.

### What still knows too much

Left as it is at v0.64.3, each with the reason:

- **Tying and the taut rope ask whether a place is on something loose** (`place.prop`, in `tying.js` and `tether.js`): that comes along with the hand, and the boat does not. True of any loose thing, so a new one needs no code. But a heavy one, or a
  dragged one as the chair, counts as coming along too, and a rope tied to it has no end to a pull. Not tried in play; expected is that it slips from the hand, as with any heavy load.
- **The pull that is to undo a knot is kept on the tying place** (`pulled`, `by`, `pulledAt`, `turn`), though it belongs to the hand. The gesture it was tied in has to outlast the hold, or letting go and taking hold again within it would undo it.
- **Untying and hauling share `handState.overHand.began`,** to tell a pull that began on the tied end from one that began as hauling.
- **The ring is built by the tying place's row** (`ring`), as only the hull knows where the wood is. A bollard is built by itself.
- **A hauled load stops 60 cm under the rail and rises at 1.6 m/s at most** (`TETHER`), for all loads alike. Both were measured with the bucket; a taller load may need its own.
- **Only ropes have ends:** what ties must be in pieces (`prop.whole`). A single thing with a hook on it could be a tying place, not an end.
- **The rest of the game does not know of any of it.** A hand sent to another depth tells `sent`, and one about to act on what it holds tells `carry` (`src/state/events.js`). The figure looks at fields
  that any hold has: `atHip`, `reachTime`, `exact`.

### To fix with the second rope: one way for all ropes

Known from reading the code (v0.62.3), not yet seen in play nor fixed: it cannot happen while the game has one rope. The user asked for it to be written down (2027-01-02).

- **What is wrong:** which way the rope goes is kept once, in `handState.overHand` (`way`, `faced`, `stood`), and forgotten only when neither hand has any rope. But `way` is a direction along
  one rope, to its first or its last end, and says nothing about another.
- **What the player would see:** with a rope in one hand and a line in the other, pull the rope in, let go of it and go on with the line. That starts with the rope's way, so the free hand may take the
  piece on the wrong side, until the player turns round or walks half a metre.
- **Wanted:** each rope keeps its own. Settled by the first pull or push on that rope, changed by turning, walking or taking hold as now, and forgotten when no hand has that rope any more, whatever
  the other hand holds. With one rope nothing changes.
- **How:** `way`, `faced` and `stood` move to the rope's record in `worldState.ropes`, which its pieces then have to lead to (now `prop.whole` is only the list of them). `settleWay()` and `hasTurned()`
  take the hold, as `wayAhead()` does, and `updateHandOverHand()` forgets rope by rope. What belongs to the gesture stays in `handState.overHand`: `turn`, `past`, the wheel, `notes`; so does `at`, as
  only one hand can be waiting. The pinch recorder and the tests (`getHaul().way`) read the way of the rope in the hand.
- **Not enough:** to allow no hauling with two ropes in the hands. The fault comes after one is let go, so that would not cure it.
- **To test,** in `npm run test:ropes`: the case above, with the two lying in opposite directions; each hauls and pays out by its own side. And the haul and payout suites unchanged.

## Hauling

Built, `npm run test:haul`; `src/interaction/haul.js`, settings in `src/config/handOverHand.js`. Asked for by the user: the least intrusive way, with no
say in other systems.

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
- **It takes both hands** (the user, 2027-01-01, v0.61.0), and so does paying out. With the other one busy the rope stays at the hip, and comes in no further until that
  hand is free; then it takes the next segment. Before that the same hand let go and took hold again.
- **One spread is one pull.** The rest of it does nothing: the next pull needs a new one. On a PC the wheel has to rest for a quarter of a second.
- **Half a pull stays where it is** and can be pushed out again. At the end of the rope there is no next segment, and the hand keeps the end.
- **The hand leads and the rope follows** (`src/physics/handLead.js`). At first only the place it went to was the pocket's, and the hand trailed after whatever the
  rope did: up, then across, catching on the rail, never quite at the hip. The user, leaning over the rail in third person: "it looks rough". Now
  the hand makes the pocket's one smooth stroke, and the piece in it, jointed to the hand, passes the rail as a pocketed thing does. The rest of
  the rope still meets the rail.
- **Pushed out again it goes as a thing from the pocket does,** low over the rail. What a hand lifts over it is raised until all of it is clear;
  the piece counted as a stiff 60 cm, the hand went up by the face and the shoulder rolled over after it (the user's video, v0.56.1). A rope
  bends: only the hand has to clear.
- **On a PC a click takes the rope and another lets it go,** as with things from a pocket: with a button held down there is never a second hand. An
  object the rope is tied to stays in the hand the same way while the other hand has the rope, or it could not be untied.
- **The load slows the hand:** how far the rope's joints are pulled open there tells how hard it pulls. 9 kg comes up as surely as nothing.
- **Something too heavy or caught** stays where it is, and the rope slips from the hand in the end.
- **Let go with both hands,** and it runs out until something stops it, the knot at its other end or nothing.
- **Walking off with it:** a loose thing drags along and slows the player as a crate does. Tied fast, it slows them to a stop, then slips from the hand. It
  never pulls the player or moves the view.

## Paying out

Built, `npm run test:payout`; `src/interaction/payout.js`, settings in `src/config/handOverHand.js`. Asked for by the user (2027-01-01) as the opposite of hauling, which was not to
change for it, nor was throwing. It uses hauling's push and its way ahead as they are.

- **One pinch is one push:** the rope goes out from the hip by the pocket's way until the arm is straight. Half a push stays where it is, and the next pinch goes on with it.
- **With the arm straight the free hand takes the next segment,** 60 cm back. The next pinch is that hand's, and the outer one lets go.
- **It waits on the pocket's way, in front of the hip,** as far in as the rope between the hands reaches: 40 to 50 cm ahead of the feet. Between the hip and a straight arm are 85 cm.
  Turned down: taking hold 90 cm back, to be right at the hip, and a push that ends with the arm bent. The user: the pocket's arc exactly, made with care for every posture.
- **The figure's hand is right on the rope there,** not before the face as with other things held that close: that took it 22 cm off the rope, and off the pocket's way.
- **Too far in, both hands pull at the rope until it slips from them.** So the place is worked out beforehand, from where the other hand is going as well as from where it is.
  If the rope gets taut all the same, the hand that waits gives way to it (v0.62.1): held back as in hauling, it stopped short of its place, and after a quick push the rope slipped.
- **Out is within 8 cm of straight** (v0.62.1). Fingers that lift spread a little and draw the arm back by up to 3.5 cm. It had to be straight to the millimetre, so the next pinch
  only straightened it again: on the user's phone more than half of their pinches did nothing (recorded with `?pinches=1`).
- **If the arm is out already,** as on taking the rope, the first pinch only brings the other hand.
- **The side ahead goes out,** as hauling sees it; across, nothing. The very end in hand goes out too if all the rest lies behind: the way to begin over the rail.
- **Turned round at the end, that end goes out the other way** (the user, v0.62.2), by the same rule, whether the rest lies on deck or hangs overboard. Paying out used to go on
  asking for the side it had gone to, and said it was the end of the rope.
- **After any turn the outer arm comes round first, and then the free hand takes hold.** Taking hold at once, it went to the hip while the other was still on its way to the front,
  and between them the rope slipped.
- **A spread hauls,** at any time: the outer hand pulls, the one that waits lets go.
- **Leaning out, a push throws a loop of rope up to 60 cm above the eyes.** It did before; the user: leave it.

## Drawing water

- **It works as it is:** the user gets water into the bucket on the rope without more being built (v0.64.2). Tipping a floating one by jerking the rope, as planned at first, is dropped. Nothing fills by itself.
- **The rope does not bring it over the rail.** Hauled up it hangs outside, and the free hand lifts it over by the handle.

## Overboard

- The rope and what is tied to it are one chain. Nothing on it is lost while any of it is held, tied to the boat or lying aboard. All of it in the
  sea, it comes back as anything does: each to its own place, untied, the rope coiled.
- **Keep this loose: coming back by itself is to be taken out of the game later** (the user, 2026-12-31). The rope only answers whether something is
  secured aboard (`src/physics/chain.js`, built in v0.64.0); `lostAtSea()` in `src/physics/floating.js` asks it, and the rope hears `respawn` like anyone else. No timers and no way back of its own, and it must
  work as well for things that stay in the sea for good.

## Sound

Built (v0.67.0), `npm run test:ropesounds`. Heard and approved by the user (2027-01-02), the rubbing as it is coiled included.

- **It creaks under load,** when a heavy one comes on, is hauled or swings; an empty bucket never does. One rule for all of it: what hangs from the rope has to pull harder by 15 N than it did at its least
  (`src/audio/ropeSounds.js`). The heavier, the lower and louder. Hanging still it is as good as silent; trembling against the hull a full bucket creaks now and then.
- **As recorded it sounded like hauling a piano** (the user; it held a ferry): the bucket must sound a lot lighter. So only short pieces of it are left, half as high again, their lows taken out.
- How far its joints stand open says nothing of the load: as much with an empty bucket as with a full one. Leaning against the hull does not count as set down, only lying on something does.
- **It rubs while it is dragged,** over the deck or the rail: the fabric drag, softer and higher, with one voice for all of it. The same as it runs into the hand or out of it, coiled up or loosened.
- Tying, untying, landing: the thumps there are already, pitched.

## Order of building

Each step a version of its own, to try on the phone.

1. **Loose rope: built,** `npm run test:rope`. 
2. **Hauling: built,** `npm run test:haul`. **Paying out: built,** `npm run test:payout`.
3. **Tying to the boat: built,** `npm run test:tying`. **To the bucket: built,** `npm run test:bucket`.
4. **The coil: built,** `npm run test:coil`. Thrown with one end kept: built (v0.66.0).
5. **Sounds: built,** `npm run test:ropesounds`. **Stress cases: played,** S39 to S42 in `docs/stress-cases.md`.

## Turned down

- A tap further along moving the slack hand there: no new grabbing.
- Rope passing through doors and loose things.
- Marked places to grab it by.
