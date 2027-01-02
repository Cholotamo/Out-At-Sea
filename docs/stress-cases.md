# Stress cases

Agreed 2026-12-27. Status: **all 24 run against v0.32.0, where 13 failed. v0.32.1 fixes S1, S2, S3, S5, S9, S11 and S12, and v0.32.2 S4;
S20, S21 and S23 are accepted as they are; S6, S13 and S25 (found later) are left for now.**
Words are defined in [CONTEXT.md](../CONTEXT.md). Numbers are never reused or changed; new cases go at the end.

## What fluid means

Where a design note says otherwise, the note wins.

1. **Hands and body are independent.** Sitting, peeking and walking never cancel what a hand is doing, or the other way round.
2. **What is held or pocketed is never lost.** It leaves the hand only when let go, thrown, or pulled out by something solid.
3. **Any motion can be interrupted at any moment,** without a jump.
4. **Arms bend like arms** (since v0.32.3): no shoulder is turned further than one goes for longer than 0.1 s, and no elbow leaps.
5. **Afterwards nothing is left over:** no stuck pose, nothing that cannot be taken, nothing where it cannot be.

The worst failure is something stuck or lost for good, then a jump of the view, then of a held thing, then what only
looks wrong. Between equals, what happens more easily in normal play on the phone.

## Rules for this list

- **Failures are reported first.** No new gestures, and no special case for one combination: a fix goes where the cause is.
- Reading the notebook, with a hand full, seated, in the swell, knocked away or half way into the pocket: `npm run test:book`.
- S1 to S12 are tested by `npm run test:stress` (`-- S3 S6` for some of them): the real main loop, with fingers on
  a phone-sized screen. It is not part of `test:parity`.
- **What makes sense for a real person in an awkward spot is accepted,** even where it breaks a rule above.
- The rest have no test. "Measured" means played by script, with the same fingers on the same screen; how it feels is still for the phone.
- Unless it says otherwise: phone, swell, thing in the right hand. *Pull in* is spreading two fingers, *push off* pinching them.

## Results

| Case | On v0.32.0 | Now |
| --- | --- | --- |
| S1 Up from the chair at the rail | No leaning out at all until you have walked off | Fixed |
| S2 Pocketing while leaning out | Refused at the bow and stern | Fixed, with S3 and S9 |
| S3 Back from the rail | Small things stay 30 to 40 cm too far out, for good | Fixed |
| S4 Chair pushed right in | Only the short tug | Fixed |
| S5 Two quick things | The first tap is lost | Fixed |
| S6 Compass before the eyes | Strays for up to half a second coming back from the rail | Left: brief, and it comes back |
| S7 Sitting with a hand full | Fine | |
| S8 A phone call halfway | Fine | |
| S9 Out of the pocket over the sea | The wrench ends up in the wood of the high rail | Fixed |
| S10 Anything at any moment | Fine, four runs of 90 actions | |
| S11 Pocketing while seated | Goes in beside the ribs | Fixed |
| S12 Pocketing at full walk | Refused | Fixed |
| S13 Something left on the seat | Mug and can stay, inside the player | Left: only looks wrong |
| S14 to S19, S22, S24 | Fine, measured | |
| S20 Something in the drawer as it shuts | The mug is shut in, still held, then lost | Accepted |
| S21 Compass out of the drawer | Hidden behind the front from 0.9 m | Accepted: a blind spot is natural |
| S23 The crate to the bow | Torn from the hands at the very bow | Accepted: an awkward place to be |
| S25 Leaning out quickly with the compass up | Caught behind the high rail, 15 of 42 times | Left: benign |

Coffee and tea, all found on v0.50.2 (2026-12-30) and tested by `npm run test:drinks`:

| Case | On v0.50.2 | Now |
| --- | --- | --- |
| S26 A tin pulled across the mug | A scoop unasked, 2 of 12 times | Fixed, v0.50.3: a weaker pull |
| S27 A tin taken away or set down by the mug | Clings: parts 20 degrees off, cannot be set down within 18 cm | Fixed, v0.50.3: 8 degrees, 12 cm |
| S28 Kettle or tin in the other hand, the mug at the mouth | Drawn to it, 27 cm from the eyes | Fixed, v0.50.3: the mug is left alone there |
| S29 Letting go of a tin as it tips | Its lid snaps shut in a frame | Fixed, v0.50.3 |
| S30 Dry powder: into the pocket, or tipped over the bucket | Gone | Fixed, v0.50.3: not pocketed; falls where it falls |
| S31 The tap overfills a mug with powder afloat | The powder never runs over | Fixed, v0.50.3 |
| S32 Head right back, then a quick look down | 8 to 34 ml past the mouth | Fixed, v0.51.0: the mug waits for the lips |
| S33 Turning fast while drinking | About 25 ml on the floor | Fixed, v0.51.0 |
| S34 Cold coffee, or powder on cold water | Cannot be warmed | Fixed, v0.51.0: on the stove's ring |
| S35 Half drunk and the rest thrown out; mostly spilled and the last sip drunk | Counts as nothing; as a whole one | Fixed, v0.51.0: by the amount |
| S36 A mug put in the full bucket and pulled out | Comes out empty | Fixed, v0.52.0: full (`npm run test:vessels`) |
| S37 A mug in a bucket that is itself afloat | Would have filled from the sea through the bucket | Stays dry (`npm run test:floating`), v0.54.0 |
| S38 Pocketing right by the cabin door in rough waves | - | Left (found with v0.54.14): the roll carries you to the wall, which keeps a wrench from the hip, so nothing happens until you step off |
| S39 Sitting down with the coiled rope in the other hand | Only the short tug: the coil in your own hand counted as in the way | Fixed, v0.67.1 (`npm run test:coil`) |
| S40 Tapping the rope again while it still runs in or out | The next tap lets go of it | Fixed, v0.67.1: it stays in the hand |
| S41 The coil and the loose rope, otherwise | Fine, measured on v0.67.0 | |
| S42 The rope tied | Fine, measured on v0.67.1 | |

S1 to S24: "found" and "measured" below tell how it was on v0.32.0.

## Tested

### S1. Up from the chair at the rail, then look over
- **Setup:** on deck, the chair 40 cm from the rail amidships, facing the sea. Sit.
- **Do:** push the stick ahead for half a second and let go. Look out to sea, then slowly down over the rail.
- **Fluid:** you stand at the rail and lean out as always.
- **Failure:** you stand there bolt upright, however often you look up and down again.
- **Found:** a peek of 0.00 instead of 1.00, also 5 s later. Up again you still stand where the chair is, and until you
  have stepped clear of it (`player.sit.phase` "clear") the game counts you as sitting, which forbids both peeks. By
  the code the same must happen at the drawers.
- **Fixed:** over the chair but up again counts as standing, for both peeks (`sittingOn()`).

### S2. Pocket something while leaning out
- **Setup:** wrench, mug or compass in the hand; at the rail amidships, at the bow and at the stern, looking right down.
- **Do:** pull it in to the hip, and on into the pocket.
- **Fluid:** it goes in, as it does standing on the deck.
- **Failure:** it stops short, and pulling on does nothing.
- **Found:** amidships all three go in; at the bow and stern none does. The arm holds a thing where it can reach over
  the rail (`overTheRail()`), but the pocket waits for it at the plain place in front of the eyes
  (`pocketReadyAtHip()`), where it never comes.
- **Fixed:** the pocket waits for the thing where the hand really takes it (`handPlace()`).
- **Later (v0.32.3):** the arm folded backwards on the way to the pocket; see [the player's figure](player-figure.md). And about one
  time in five the mug was still refused at the bow: the high rail held it 1 cm too far off. That no longer counts (`besideRail()`).

### S3. Lean out with something held close, and come back
- **Setup:** at the rail amidships; mug, wrench, notebook, bucket or lantern pulled in close.
- **Do:** look down over the rail, then up again. Wait. Then try to pocket it.
- **Fluid:** it comes back as close as it was, and can be pocketed.
- **Failure:** it stays out over the sea at arm's length.
- **Found:** 3 s later mug, wrench and notebook are 0.72 to 0.78 m from the eyes instead of 0.43 to 0.46, the bucket
  0.96 instead of 0.53, and none can be pocketed. The lantern does come back. A step back from the rail cures it; let go before that,
  the mug and the bucket fell into the sea.
- **Fixed:** once upright the hand is where it always is, and the way over the rail is only the way there (`overTheRail()`).

### S4. Push the chair right in under the table, then sit
- **Setup:** the chair at the aft side of the table, held by its back.
- **Do:** walk ahead gently, pushing it in under the top; stop; one tap on it.
- **Fluid:** the player pulls it back and sits down at the table.
- **Failure:** the short tug and knock of a chair with no room.
- **Found:** as it stands it works. With its middle 14 cm or more in past the table's edge it refuses. The code takes any chair whose middle is past the edge as not
  standing at the table (`atTable()`), and then finds the table in its way.
- **Fixed:** pushed in under the top, it still stands at the table. It takes a little longer to pull out. Jammed crookedly
  round a corner of the table it still refuses.

### S5. Tap a held thing and go straight on with the next
- **Setup:** lit lantern in the left hand, chair in the right.
- **Do:** tap the lantern, and 0.12 s later tap the chair; or tap either, and at once pinch.
- **Fluid:** both happen.
- **Failure:** the first tap is forgotten.
- **Found:** the lantern stays lit and the chair is not sat on. Going on with a look round is fine. A Use waits 0.3 s to
  see whether it was a double tap, and another tap elsewhere or a second finger throws the waiting one away
  (`noteTap()`, and the second finger in `pointerEvents.js`).
- **Fixed:** a waiting Use is taken back only by a second tap on the same place, not by what the fingers do next (`noteTap()`).

### S6. The compass before the eyes, whatever the body does
- **Setup:** compass held up. At the rail amidships and at the stern; and with the chair in the other hand.
- **Do:** lean right out and look up again within 0.6 s. With the chair: sit down, bend over the table, stand up.
- **Fluid:** it stays before the eyes, as it does looking up on the open deck.
- **Failure:** it strays off and drifts back.
- **Found:** sitting and standing up are fine. Coming back from the rail it strays from 0.24 to 0.46 m amidships
  for 0.3 s, and to 0.58 m at the stern for 0.5 s. It is taken up and round the rail like something still outside.

### S7. Sit down and get up with the other hand full
- **Setup:** chair in the right hand; lantern, mug, wrench or oil bottle in the left. Aft and port of the table, and in the open.
- **Do:** one tap on the chair. Once seated, the stick back.
- **Fluid:** it swings along and is still in the hand.
- **Failure:** it catches on the table or the chair's back and drops, or jerks.
- **Found:** passes, all twelve.

### S8. A phone call halfway: pocketing while sitting down
- **Setup:** chair in the right hand, wrench in the left, or in the left pocket.
- **Do:** tap the chair; early, halfway or late in sitting down start pocketing the wrench, or taking it out. Then all fingers are gone at once.
- **Fluid:** the wrench goes back where it came from, and you finish sitting down.
- **Failure:** a wrench half shrunk or not solid, a ghost finger, a sit that hangs.
- **Found:** passes at all three moments, both ways.

### S9. Out of the pocket and across to the other hand, over the sea
- **Setup:** wrench, mug or compass in the right pocket; leaning right out, amidships and at the stern.
- **Do:** pinch it out, pass it to the left hand, turn round and look back aboard.
- **Fluid:** it crosses over outside and comes back in the hand.
- **Failure:** it is caught in the rail or lost.
- **Found:** at the stern the wrench comes out inside the bulwark. Turning away tears it from the hand, and it hangs there
  in the wood, 1.3 m above the deck, also 4 s later. Measured, the bow does the same. It leaves the pocket for the plain
  place in front of the eyes, without a look at what is there. The others come back.
- **Fixed:** leaning out, things pass between hand and pocket just over the pocket, inboard, and go over the rail from there (`atHip()`).

### S10. Anything at any moment, in the swell
- **Setup:** the chair in one hand and something in the other, in the cabin or at the rail.
- **Do:** 90 things by chance, one after the other: look, lean out, walk, stop, pull, push off, sit, switch hands, grab, a phone call.
- **Fluid:** the view never jumps, and afterwards everything works: you stand, nothing is shrunk or unsolid, you can sit.
- **Failure:** anything left over.
- **Found:** passes, four different runs. By chance it did not meet S1 to S9: it only looks for jumps and for what is left at the end.

### S11. Pocket something while seated
- **Setup:** seated at the table, wrench in the hand.
- **Do:** pull it in and on into the pocket, watching the shadow.
- **Fluid:** it goes in at the hip.
- **Failure:** it vanishes beside the ribs.
- **Measured:** fails. The pocket stays 0.92 m above the floor; the seated hips are at 0.62 m. It only looks wrong.
- **Fixed:** the pocket sits on the figure's hip there too, and faces the way the seat does.
- **Later (v0.37.0):** it is on the hip in every posture, by belonging to the hips. Every other posture: `npm run test:postures`.

### S12. Pocket something at full walk
- **Setup:** open deck, wrench or mug pulled in close.
- **Do:** walk at full stick, and pull it on into the pocket.
- **Fluid:** it goes in.
- **Failure:** nothing happens until you stop.
- **Measured:** fails at full walk, fine at less than half speed. The thing trails the hand by more than the pocket allows. Takes three fingers, so rare on a phone.
- **Fixed:** trailing behind by what the walk alone gives counts as being at the hip (`pocketReadyAtHip()`). Starting to pocket also skipped
  0.1 s ahead in its first frame, always; that no longer happens.

## Tried by script, no test

### S13. Sit down on something left on the seat
- **Setup:** a mug, a can or the bucket on the seat.
- **Do:** take the chair by its back, one tap.
- **Fluid:** it is nudged aside, as [the design](sitting-design.md) says.
- **Failure:** you sit through it.
- **Measured:** the bucket falls off. Mug and can stay on the seat, inside the player. It only looks wrong.

### S14. The crate into your lap
- **Setup:** seated in the open.
- **Do:** take the crate, pull it right in, look down at it, stand up ahead with it.
- **Fluid:** it stays in both hands and does not push the chair about.
- **Failure:** the chair tips, or the crate is torn away.
- **Measured:** fine.

### S15. A drawer into your lap
- **Setup:** seated facing the drawer unit, once close and once further off.
- **Do:** double tap a drawer, pull it open, and stand up still holding it.
- **Fluid:** it stops against the chair or at its own stop; standing up lets go without yanking it.
- **Failure:** the chair and you jitter, or are pushed apart.
- **Measured:** fine. Close by it stops 16 cm out, against the chair.

### S16. Change your mind six times
- **Setup:** chair in the right hand, lantern in the left.
- **Do:** tap the chair, stick back, let go, tap it again, and so on, each time a little later.
- **Fluid:** one body going up and down, the lantern along with it.
- **Failure:** the view or the lantern jumps, or the chair ends up where it cannot be reached.
- **Measured:** fine.

### S17. Light the lantern while getting up
- **Setup:** seated at the table; dark lantern in the left hand, lighter in the right.
- **Do:** bring them together, and just as the lighter leans in to the fuse push the stick back.
- **Fluid:** the lighter stays with the fuse and lights it, or lets go gently.
- **Failure:** the two snap apart, or one drops.
- **Measured:** fine, with the lantern in the other hand and with it on its hook, getting up as the lighter opens, burns, touches the
  fuse and has just lit it. In the hand they part by up to 30 cm, come together again and it still lights. On the hook the
  lighter lets go and shuts, as you stand up away from it.

### S18. Pour oil from the chair
- **Setup:** seated at the table below the hanging lantern, half empty; oil bottle in the hand. Rough waves (testing mode).
- **Do:** look up, bring the bottle to the filler, and keep pouring while the chair slides.
- **Fluid:** it pours, or parts from the lantern by itself once too far off.
- **Failure:** the bottle is dragged through the lantern, or the hand sticks to it.
- **Measured:** fine, 25 s in ordinary swell and in rough waves. The mouth stays at the filler. With your weight on it the chair
  slides only 3 cm, so that part hardly comes up. Looking away parts them.

### S19. Off its hook from the chair
- **Setup:** seated below the lantern.
- **Do:** double tap it, look down at the table with it, bring it back up to the hook and stand up in that moment.
- **Fluid:** it is either on the hook or in the hand.
- **Failure:** it jumps from the one to the other and back, or falls.
- **Measured:** fine, from the port and aft sides, getting up at four different moments. At most it catches on the hook once and comes off
  once, as standing up lifts the hand away; it never leaves the hand.

### S20. Something in the drawer as it shuts
- **Setup:** the top drawer right out; leaning over it with the wrench or mug held low inside it.
- **Do:** take hold of the drawer with the other hand and push it shut.
- **Fluid:** the lean ends, the wrench comes up with you, or jams the drawer as something solid does.
- **Failure:** the wrench is dragged through the front, or left behind shut in, still held.
- **Measured:** fails for the mug. Pushed shut at once, the drawer closes with the mug inside and the hand still holding it, through
  the front; looking up then tears it from the hand. Pushed shut half a second later the mug jams it 10 cm open, and is torn
  away just the same. It is not lost for good: it lies in the drawer. The wrench jams the drawer 6 cm open and stays in the
  hand. The can, lighter and oil bottle did not get inside it in the script, so they show nothing.

### S21. Compass out of the drawer and straight up
- **Setup:** the top drawer pulled right out in one go, leaning over it.
- **Do:** double tap the compass, pull it right in, and look up while it is still on its way.
- **Fluid:** it meets your eyes as they come up.
- **Failure:** it catches on the drawer or the case, or trails behind.
- **Measured:** once taken it is fine: never more than 0.21 m from the eyes on the way up. But from 0.9 m off the drawer unit it cannot be
  taken at all. Pulled open in one go, the compass and the lighter slide up against the front, and leaning in as far as it goes
  the front still hides both. From 0.8 m or closer they are in view.

### S22. The chair in the way of the door
- **Setup:** on deck, seated sideways to the shut cabin door, one step off. Something in the hand.
- **Do:** turn, take the door by its handle and pull it open against yourself; then throw it shut.
- **Fluid:** the door stops at the chair, or tips you off it and you stand.
- **Failure:** it goes through you, or you and the chair part.
- **Measured:** fine, seated sideways, at six places. The door stops at the chair, neither moves on, and it swings shut again; the mug in the
  other hand stays. With your back straight to the door its handle is further round than a seated player can turn, so you stand up.

### S23. The crate along the rail to the bow
- **Setup:** amidships, the crate in both hands, leaning right out. Ordinary swell, then rough waves (testing mode).
- **Do:** walk along the rail to the bow, where it gets higher, always looking down.
- **Fluid:** the crate rises from outside the rail to above it, smoothly.
- **Failure:** it catches on a step in the cap, or is torn away.
- **Measured:** along the rail it is fine: it rises over the higher bow smoothly, at most 5 cm in a frame. But at the very bow, still leaning right
  out, the crate stays caught behind the hands by more than a metre and is torn away after a second or so, mostly into the sea:
  every time in rough waves (all 5 runs that got there), and in the one run in ordinary swell. On flat water it held.

### S24. Overboard and straight back
- **Setup:** on deck close to the rail, chair in the right hand, mug in the left pocket.
- **Do:** lift the chair out over the rail, tap it, let it go into the sea, take out the mug at once, go in to the table and sit.
- **Fluid:** the tap gives at most a tug; the chair is back in its place and can be sat on; the mug is in the hand.
- **Failure:** the tap sits you down on nothing, or something of the old sit is left on the chair.
- **Measured:** fine, with one tap and with three quick ones. The chair is back in its place some 6 s later and can be sat on, with the mug in
  the other hand. The walk in to the table was skipped: the script put the player there.

### S25. Lean out quickly with the compass held up
- **Setup:** compass pulled right in; at the bow and at the stern.
- **Do:** look from level to right down in 0.4 to 1.8 s.
- **Fluid:** it goes over the rail and stays before the eyes.
- **Failure:** it stays behind the rail, pressed against the wood and turned away.
- **Found** (v0.38.3, 2026-12-29): 6 of 21 times at the bow and 9 of 21 at the stern; never amidships. The place it belongs at is
  right beside the eyes and barely over the cap, so it is not taken up and across (`overTheRail()`). Leaning out slowly it does
  go over, but looking right down it is then above the view, at the end of the arm.
- **Left** (agreed 2026-12-29): benign. If it ever matters: keep a held-up thing before the face, above the cap, not out over the rail.

### S39. Sit down with the coiled rope in the other hand
- **Setup:** coil in the left hand, chair before you in the right.
- **Do:** tap the chair; stand up again. Also loosen the coil or throw it while seated.
- **Fluid:** you sit down, and the left hand keeps what it has throughout.
- **Found** (v0.67.0): never sat, at three places out of three. Anything of 2.5 kg or more near the chair counted as in the way, even in your own hand; the coil
  is the first thing that heavy you can carry in one hand. Now what is held comes along.

### S40. Tap the rope again while it still runs in or out
- **Do:** tap it every third of a second.
- **Fluid:** a tap while it runs does nothing, or it changes again. It stays in the hand.
- **Found** (v0.67.0): as the rope did not answer, that tap counted as one on nothing, and the one after it as a double tap, which lets go.

### S41. The coil and the loose rope, otherwise
- **Do:** carried, loosened, thrown and coiled up leaning right out over the rail; coiled up hanging in the sea, and lying under the crate; in and out of the pocket; thrown at the cabin door from close by;
  let go, or the phone rings, halfway; a minute of rough waves lying on deck; four runs of 110 actions at random.
- **Measured:** fine. Never in the world twice or not at all, never in the deck, and no joint open. The crate stays where it is as the rope goes from under it.

### S42. The rope tied
- **Do:** sit down with its end in the other hand, and haul on it seated; a full bucket on it over the rail, its other end on a ring, a minute of rough waves, then haul; throw the free end, and the bucket while it is tied;
  through the cabin door, and shut the door on it; the bucket or the rope put back in its place; four runs of 110 actions at random.
- **Measured:** fine. No knot is lost or doubled, and no joint opens by more than 19 cm, for a moment. Taut, the rope slips from the hand; the door stops against the rope.
