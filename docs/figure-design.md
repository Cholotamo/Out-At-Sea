# The figure: design notes

Status: **paused on 2026-12-25 and unused: it is only aboard with `?figure=1` in the address**, so other
features can go first. Built and approved: slices 1 to 4, redone from recorded motion, with getting up,
wriggling loose, hits, falls and pain (v0.15.1). Not built: grunts (the user picks the recordings) and
slice 5, which became the player's figure (last section). Words are defined in
[CONTEXT.md](../CONTEXT.md). Everything up to that section is about the NPC, called just "the figure" there.

## Intent (agreed 2026-12-24)

- An active ragdoll: jointed limbs, and later muscles that push them towards a
  pose. Since the redo of slice 4, recorded human motion gives that pose, and
  physics always has the last word.
- First a separate thing you handle; **later the player's own body.** Then the
  body follows the player: walking, camera and hands stay as they are and stay in
  charge, and the limbs chase them.
- So it takes simple orders (go this way, look there, reach here) without knowing
  who gives them: a script first, the player later.
- Grounded and believable, slightly clumsy.

## Agreed

- **Size:** its eyes are at the player's eye height, 1.65m. The shadow figure is
  not a reference. 45kg, the weight the boat gives the player.
- **Thirteen limbs:** head, chest, pelvis, and two each of upper arm, forearm with
  a mitten hand, thigh, shin and foot. Separate feet, for balancing later.
- **Look:** a plain mannequin with no face. The player's own look is decided later.
- **Limp:** loose, but joints bend only the right way and drag a little, so it
  settles instead of flapping. Nearing the end of its range a joint pushes back
  more and more, instead of clacking into a stop. With nothing pulling on it, it
  eases into a slightly bent pose, far too weakly to hold a limb up.
- **Hands on it have a real strength.** One hand lifts a limb or drags it all, but
  cannot lift it. Two together heave it up slowly, enough to tip it over the
  rail. Held at the exact spot tapped. No pocketing, and a throw is only a shove.
- **Walking into it:** limbs give way; the torso stops you but slowly shifts, so
  it can never trap you.
- **Solid everywhere:** door, steps, furniture, props and its own limbs. No special
  interactions (sitting, gripping) for now.
- **Sound:** thumps and a cloth brush, from the existing recordings. No voice.
- **Start:** lying on the aft deck near the player's start. Overboard it floats a
  few seconds, then is back there, but never vanishes from a hand holding it.

## Slices

Each has its own phone check before the next.

1. **Built.** Limp: grab, drag, haul, shove, tip overboard.
2. **Built.** Hauled upright with its feet under it, it takes its own weight and balances on
   the rolling deck. A hard knock makes it limp again. The joints do the visible
   work, plus a hidden steadying push of limited strength that goes when it is
   knocked over or its feet leave the floor.
3. **Built.** Shoved, it staggers and either recovers or goes limp.
4. **Built.** It gets up by itself about two seconds after a fall, and walks to simple
   orders. The first order, agreed as a stand-in for testing: one tap on it with empty
   hands and it comes to you and stops at arm's length, a second tap and it stays.
   It walks straight and waits if something is in the way; finding a way round, or
   through the cabin door, is not planned yet. Until first handled or called it
   lies where it started, and hung over the rail it stays hung.
5. It becomes the player's body. Its own design session first, after the redo below.

## Recorded motion (agreed 2026-12-24)

Slice 4's walk and getting up, made from rules alone, looked rough. The aim is the
feel of GTA IV: heavy, with real starts, stops and turns.

- **Recordings guide the muscles** for standing, starting, walking, turning, stopping
  and getting up. The figure stays a physical body throughout.
- **It walks like a sailor:** slower, feet wider, weight rolling from side to side. No
  recording is one, so the user picked the nearest on a page made for it (gone since; in git history as `compare/walks.html`) and how far
  to push it: **walk A (swagger, 104_44) at 40%**.
- **Getting up** takes about 3 s, from separate recordings for lying on its back,
  front and side.
- **It never gives up its movement because something touches it.** It keeps at it against
  steady forces: held by one arm it strains on, slowed; two hands can stop or drag
  it; pulled off balance it staggers, and falls only if the pull goes on.
- **Hits, staggering and falling come from physics, not recordings**, so each answers
  where, how hard and from which side. The stagger and fall limits of slice 3 stay.

  How it responds to each strength of hit is under "Pain", which replaced the first table here.
  A hit on the head snaps it back, on the belly folds it, on a leg can buckle the knee.
- After a medium or strong hit it **looks towards where it came from** for about a second.
  Off once it is the player's body.
- **Order of work**, a phone check after each: the comparison page (built); standing and
  walking (built); getting up (built); hits and falls (built); pain (built).
- **Built from seven recordings:** standing (139_02), the walk, and turning on the spot each
  way (69_16, 69_18). Setting off and stopping are blends between them with a lean, not
  recordings of their own. Getting up: 140_01 (front), 140_08 (back), 140_03 (side), each
  about 3 s and mirrored for the other side. 

**Source:** the [CMU motion capture database](http://mocap.cs.cmu.edu), as BVH files by
Bruce Hahne ([copy](https://github.com/una-dinosauria/cmu-mocap)). Free for research and
commercial use; it asks for this text: "The data used in this project was obtained from
mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."
Getting up: 140_01 and 140_02 (face down), 140_03 and 140_04 (side), 140_08 and 140_09
(back). Turning on the spot: 69_16 to 69_19. Idle: 139_02 (shifting weight), 111_28.
It has no one being shoved and catching themselves.
Not usable: GTA's code or Euphoria (proprietary), Ubisoft's LAFAN1 (no commercial use or
changed versions).

## Wriggling (agreed 2026-12-24)

Seen in other ragdolls: lying awkwardly, it kicks left and right until it rolls onto its
belly. Ours looks first, so that it does not kick itself overboard.

- **Only when it cannot get up where it lies:** wedged, on top of something, or a get-up
  just failed. On open deck it gets up as recorded, straight away.
- **It aims for the nearest clear, flat bit of deck**, and then prefers the push-up from its belly.
- **Deadly is:** the sea, an open hatch, a drop of more than waist height (the cabin roof).
  It never goes that way, and stops if it slides that way.
- **Over the rail:** with at least 60% of its weight inboard it pulls itself in. Else it
  keeps still, for you to haul in.
- **Real kicks, no recording:** it draws a leg and an arm back, swings them over, rests, and
  again harder. A small hidden push helps on the way over only.
- After four kicks that got it nowhere it tries the next best way; after three ways it lies still
  until moved, held or called.

## Learned while building

- **Every limb is an ordinary loose prop**, joined to its neighbours, rather than
  one prop with pieces like the pillow, whose hands can only hold one piece.
- Rapier's ball joints do have limits and motors on each axis, but only through
  the joint set underneath (`joint.rawSet`).
- Those limits go wrong near half a turn from zero, so arms measure their angles
  from straight ahead, not from hanging down.
- Continuous collision (CCD) pulls joints apart: it stops one limb short while the
  others fly on. It is off for the figure.
- Damping near a joint's stop calms it more than a stiffer push does. Over the
  same ten falls: 361 sharp knocks at the stops without either, 268 with both.

- **Standing is mostly judged by the hips.** A limp chest flops forward even when
  the figure hangs straight, and straightening it is the muscles' job.
- **Shoulders and neck turn by the shortest way** when braced (`reach`), not axis by
  axis: hauled by its arms they can be twisted half round, where the angles of
  single axes point the wrong way.
- **Braced arms pass through its own body.** Otherwise about one haul in ten left an
  arm hooked behind its head or across its chest. Limp, they are solid again.
- One blow is spread over several steps and limbs, so blows add up before they are
  compared with `FIGURE_BRACE.knock` (it falls) and `floor` (limp at once). A loose object's blow is capped by its own
  weight and speed: contact forces overshoot when thin walls dig in, and a tossed
  bucket once counted for five times what it carried.
- **It steps where its weight is heading**, 0.3 s of its own speed ahead, not where it
  is. Shoved for 0.2 s it catches itself up to about 75 N·s, may fall at 90, and
  falls at 110. After seven steps without settling its legs give way.
- **Legs aim as if the hips were level.** Aimed from the hips as they are, nothing
  brings tilted hips back, and it leaned and stepped for ever.
- **A foot carries weight behind the middle of the sole.** Balanced over the middle it crept
  forward and kept stepping. It was 4.5cm; following the recorded posture 3cm fits better.
- The hidden push's damping has to stay low for a limb as light as the hips, or it
  overcorrects every step and they tremble.
- A stiffer hidden push made it a statue: a hard-thrown crate did nothing and it
  slid along when walked into. It is now soft enough to sway about 8° at sea.
- **Getting up starts by finding the likeliest moment.** Of each recording, its mirror image and
  its first second, it takes the pose most like how it lies, lined up along its spine.
- **The recorded person's hips do not fit the figure's body.** Baked, the figure's own lowest
  point is put on the floor and whatever touches the floor stops sliding.
- **It must be over its feet and still before it stands by itself.** Handed over with its
  hips swinging sideways at 0.6 m/s it staggered nearly every time. The hidden push now aims
  its weight over where its feet really are, with a lot of damping, and waits for it.
- **What just failed is not tried again at once**, or it kept failing against the stern.
- **By the sea it must not rock back:** that first swing outward threw it over the rail. There it
  skips it, pulls harder, and heads straight away from the danger, not for the nearest spot.
- **A get-up travels up to a metre**, back onto the hatch it had just rolled off. It now drifts
  towards flat deck on the way. Waiting until every limb was off the hatch made that worse,
  not better (11 falls in 144 instead of 6). Those 6, mostly by the hatch, still trip over its
  edge just after rising, and get up again.
- **Dropping it in random poses near walls tests nothing:** limbs start inside them and stay stuck.
- The deck stopped 17 cm short of the stern wall (until v0.28.0), so "is there floor around it" also counts a
  bulwark in between as safe. Before, it never got up from there at sea.
- **Its own weight on the deck looks like a blow** while it lies there, so getting up
  only counts blows from loose objects.
- **A walk is one long fall if you judge it by the feet.** Its weight passes well ahead of
  them every stride, so walking it only catches itself when it is off from where the
  recording has it. Speed and sway it means to have are left out as well.
- **The foot it stands on keeps the time.** Played at a fixed rate, the recording and the
  body drifted apart until it tripped. Now it steps sooner or later by where that foot is,
  and planted feet do not slide.
- **Standing still must be nearly still.** The recorded person shifts about: at 35% of the
  sway, but all of the hips' bobbing, its knees bounced once a second (v0.9.0 to v0.11.0) and
  it looked fidgety. Now 20% of both, 1.6 times slower.
- **A hit is over before anything can react to it.** By the time the contact is known, stiff
  joints have spread it over the whole body. So the part hit lets go for a moment and gets a
  small kick of its own, by where it was hit: head back, belly folded, shoulder turned.
- **Go by where the thing is, not by the limb it touched.** A bucket is as wide as a body and
  brushes whatever sticks out first; hits on the belly counted as hits on the chest.
- **What rolls between its legs is not the floor.** Its hips seemed to be too low, and it went
  limp at the touch of a bucket. Its height now also counts from the feet it stands on.
- **Falling forwards needs stiff knees and loose ankles**, or it sits down where it stands.
  Backwards and sideways loose legs look right.
- **Film from recorded poses.** Drawing frames in between physics steps changed the outcome.
- **Hauled up by its arms, it must not throw them out at once.** They are still twisted, and
  flinging them toppled it. It waits until it has stood steady, and until then may take twice
  as many steps, as it may while you pull it along.
- **Known slip:** in about one walk in twelve the foot it stands on rises onto its toes and
  skids for 0.4 s, making one long stride. Pinning that foot cured most of them but made it
  stumble instead (5 walks in 330, from 1), so it is left as it is.
- **The foot in the air has to be helped.** In the recording it clears the floor by a
  centimetre; the joints alone let it scuff. It is aimed at its recorded place, 3.5cm higher.
- **Limbs weigh next to nothing about their own length.** Turning an arm as hard that way
  as the others made it spin at 30 rad/s and pull the chest over. Hauled up by the arms it
  does need that strength, to untwist them, so it is only held back once undisturbed.
- **Standing feet need a memory.** Legs aimed at wherever the feet were let every sway shift
  them; and a foot is tidied beside the other one, not under a body that sways.
- A lone tap is only known once no second one follows, so an order starts half a
  second after the tap.
- **Known, not solved: a limb may twitch for good** (0.2 to 0.35 m/s) as it lies in a heap after being hauled up. It depends on
  the moment it is dropped and on what else is aboard, however far off: 1 of 24 drops in v0.33.0 (3 with the mug taken out),
  4 in v0.34.0 (2 with the new pen taken out). `npm run test:figure` drops it at
  one moment only, so it passes or fails there by chance.
- **`npm run test:figure` is parked while the NPC is paused** (agreed 2026-12-28): not run, not kept passing. Such small changes flip its checks (v0.37.1
  fails at "holds what aches"), and it stops at the first failure. Taking the NPC up again starts with letting every group report.

## Pain (agreed 2026-12-25)

v0.12.0 felt too resistant: it had been tuned with crates at 7 to 10 m/s, and the game throws
one at 5.6 at most. Now hits **hurt**, apart from how hard they push, and it holds the sore spot.

| Hardest real throw | Response |
|---|---|
| Mug to the head | Flinches, a quick touch of the spot (0.8 s) |
| Bucket | Steps back, holds it bent over for 1 to 3 s, seldom falls |
| Wrench to the head | Very painful: both hands on its head, staggers, sometimes falls |
| Crate to the body | Staggers, holds it over 3 s, falls about one time in three |
| Crate to the head | Falls, holding its head |
| Bucket or wrench on the shin, hard | Goes down and holds the shin with both hands, knee to its chest |
| Far beyond a throw | Limp at once, feels nothing |

- **It holds the spot itself:** head one hand, both if it is bad; belly both arms, bent over;
  chest and arm the other hand; the lower back a hand if one can get there. A shin is out of
  reach standing, so it limps.
- **The worst spots get its hands** (changed in v0.15.0; it was the newest first). See below.
- **Staying up comes before nursing:** staggering, one hand keeps to the spot and the other
  balances; falling, both go to the deck. Called, it gets its balance first, then comes slower.
- **Lying it curls up:** into a ball on its side for the belly, a little for the rest. Then it gets up as usual.
- **Hard hits go on aching, for up to five minutes.** All hits on a spot add up. A mug leaves nothing, a
  bucket about a minute, a crate two to four. Until it wears off it stands a little bent, walks slower, and
  keeps one hand there, letting go now and then as it eases; a sore shin makes it limp.
- **It gets up holding it too:** one hand on what aches, the other pushes.
- Sound is a later step, with recordings the user picks.

What building it taught:

- **The hand is drawn to the spot (the user's idea).** Aimed by the joints alone it hovered 15 to
  35 cm off. Palm and spot now pull at each other from 25 cm, equally, so nothing else moves: about 5 cm.
- **Swing an arm and roll it separately.** Turned the shortest way at once, it whirled about its own length.
- **Something that hits its head falls past its legs.** Each brush is a new place but the same hit.
- **It steps back because it hurts,** not only when it has to. Left to balance alone it stood like a post or fell.
- **In trouble it stops nursing:** bent over it could not find its balance again, even standing still. Aching
  it now stops, straightens up and goes on: it falls in under 1 walk in 100 (none in 144 without an ache).
- **Do not set off while staggering:** walking keeps it from ever being steady, and it ran out of steps.

### Calmer hands, natural arms, hard floors (agreed 2026-12-25, v0.15.0)

With three or more sore spots its hands flitted between them: it chose again every step, and each new
pain or fading ache reshuffled both.

- **The worst first.** A hand leaves its spot only for one a third worse, and not within 1.5 s unless that is
  twice as bad. What only aches counts half. It lets go, moves over, then holds; hands never swap. Only
  one hand at a time rests from an ache. Spots without a hand still make it stoop or limp.
- **It reaches as people do.** The other hand goes across the chest to the front of an arm, and over the top to
  the back of a shoulder; the hand on that side to the lower back or the back of the head. The
  middle of its back it cannot reach, so it arches and rolls its shoulders.
- **No arm goes far behind its back,** limp or not: elbow and hand are pushed out from there. Each joint's
  own stops could not do that, as it takes three turns at once to get there.
- **The floor hurts,** and so do walls, rails and steps, by how fast each part was stopped:

| Fall | Response |
|---|---|
| Ordinary, caught with its hands | Nothing, or a quick rub |
| Its head hits the deck | Holds its head; the ache goes on for a minute or more |
| Down the cabin steps, or off the roof | Mostly its head, sometimes an arm or hip too |
| Its head stopped from 9 m/s or more | Out cold for 7 s, then gets up holding its head |

- **Tumbling, it only gathers pain,** and holds the worst once it lies still. Carried, dragged, wriggling,
  getting up or lying where it started, the floor does not hurt.

What building it taught: a push that starts at full strength at some line makes a hanging arm kick, so it
comes in over 8 cm; and arms held up overhead must be left out of it.

## How it fits in (agreed 2026-12-25)

- **Unused means absent.** Without `?figure=1` nothing of it is built, drawn or simulated, and the rest of
  the game moves exactly as it does without this feature. Only its recordings and code (about 0.25 MB) come along.
- **One way in.** The rest of the game uses only `src/physics/figure/index.js`. Inside, files use only those
  listed above them there, never in a circle.
- **What other things could use too is a setting of the prop,** not a special case: `prop.whole` for several
  props jointed together, and `tuning` for grip, load and sounds.
- **Tidying must not change how it moves.** The same scripted hits, walks and falls were recorded before
  and after, with clock and chance fixed, and matched to the last bit.
- **What it costs aboard:** most of it is Rapier solving thirteen jointed bodies, which stays as it is.

## Reference

Lincoln Margison, [Improving ragdolls forever](https://youtu.be/yY6vck8SuCY), given
by the user on 2026-12-24. Only its chapter list could be read, not the video, so
what follows is our reading of the chapter titles.

- *Hard limits vs soft limits* and *The Neutral Body Posture*: in slice 1's joints.
  The resting angles approximate the posture people take when weightless; they are
  not taken from a published table.
- *Thrown down the stairs*, *Explosions*: a hard fall is the way to judge limpness.
- *Self-balancing Active Ragdolls*: slice 2, designed on its own from the title alone.

## The player's figure (agreed 2026-12-25)

Built in three slices:

1. **Built (v0.16.1).** Standing, walking, turning, the companionway, looking straight down.
2. **Built (v0.17.0).** Holding: arms on what is held, one hand or two, dragging the chair, doors, leaning,
   crouching for what is held low, the lantern's light.
3. **Built (v0.18.0).** Actions: reaching out to grab, pocketing, throwing with a follow-through.

Agreed:

- **Two kinds of figure** (at first one shape, no longer). The NPC keeps today's behaviour, unchanged and only aboard with
  `?figure=1`. The player's figure replaces the plain column that casts the player's shadow, always on.
- **It is only seen as a shadow** showing what the player does and holds. The camera is never attached to it.
- **It is posed, not simulated:** placed each frame from where the player is and what they hold. This
  replaces the plan above for physical limbs to chase the player.
- **First person changes nothing for it:** every reach, hold and throw stays as it is, and the shadow makes do.
  Its body leans, turns a shoulder and bends its knees towards what is held or reached for, and the arm
  stretches for what is left, further for doors and the hatch.
- **It collides with nothing,** arms included. What stops the player is still only the player's own round footprint.
- **The hand goes on an object's natural spot** when one is near where it was tapped (mug, bucket, wrench, chair, door lever,
  hatch bar; the lantern's handle), else right where it was tapped. A spot is only a place for the shadow's hand, never a pull.
- **Pocketing:** the hand takes the thing to the hip, slides it in as it shrinks and comes back empty; taking it
  out is the reverse. It follows the fingers, pausing and turning back with them.
- **The hips turn towards where it walks** while the chest stays with the view; backwards plays the walk in
  reverse; turning on the spot, the feet stay planted, then step round.
- **At a full walk ahead the head bob and footsteps stay as they are** and the figure's walk is stretched to match:
  1 m a step, about two a second, each foot landing on its sound. Slower, sideways or backwards the steps get
  shorter, sound and bob too (v0.16.1): a metre there made it lunge about. Its arms swing wider to match its legs. The small steps of turning on the spot are silent.
- **Empty hands swing and hang;** they reach only to grab, hold, pocket and throw.
- **Everything casts in lamplight too,** the hand and arm holding the lantern included.
  Only a part the flame is actually inside is left out, or the room would go black.
- **On a tilting deck it stands upright,** a foot flat on the slope each, leaning a little against the roll.
- **You can look down as far as up (83°),** no longer only 55°. Bowed to look at its own feet, its hips and
  feet shift back under a head that stays near the camera, so a thing held there hangs in front of it.
- **The companionway is felt and heard tread by tread.** At full speed that would rattle, so the player goes
  at most 1.2 m/s there; the bob is full going down and half going up. The camera keeps its smooth slope,
  which runs up to 10 cm above the real treads, so its hips sink to reach them.
- **Picking up from afar or off the floor** stays instant: it catches the thing on its way up. Holding
  something low, it crouches for as long as that lasts, a foot forward at the furthest reach.
- **Leaning stops at walls and rails;** the arm stretches for the rest. Only in a peek it bends out over the rail,
  empty hands on the cap, or over an open drawer, empty arms hanging ([peek-design.md](peek-design.md)).
- **What is let go of over your own body** still passes through you until you are clear of it, as before.
- **Its outline** was the NPC's mannequin; since v0.21.0 it has the player's own look (last section).
- **The camera hangs on the neck, not on the body** (agreed 2026-12-28, v0.35.0, `player/neck.js`). It is where the painted
  eyes are and swings round the neck joint looking up and down: 40° down about 7 cm ahead and 9 lower, 69° down 7 and 17.
  Level, nothing changed. Before, it turned on the spot, 3 cm inside the head, and up to 25 cm above it looking down.
  - Hanging it on the animated head was turned down: grabbing a low drawer would drop the view 70 cm, every lean would sway
    it, and the body follows what is held, which follows the camera. Camera movement stays deliberate.
  - Looking up, only half of it: the back bends for the rest, or the eyes would go into the wall behind.
  - Over the rail the bending back moves the eyes instead; over a drawer they still go down with the nod. A held door or drawer does not notice it.
- **Every place an animation goes to belongs to something, and is measured from that** (agreed 2026-12-28, v0.37.0; `npm run test:postures`).
  A place taken from the camera, or from the floor under the player, only fits someone standing upright.

  | Place | Belongs to |
  | --- | --- |
  | The pocket, and the way in and out | its hips (`places.js`) |
  | What is held close, for its hand and shadow | its face (`nearFace.js`) |
  | Carrying, throwing, what can be reached | the camera: that is how the player aims |
  | Doors, drawers, the rail, the page under the pen, the fuse | that thing |

- **With its hand up before its face the elbow goes out and forward, not back** (v0.37.1, `elbowUp`). An elbow that wants down and
  back is right for carrying, but up there that is the way away from the hand: what was left of it put the upper arm across the
  chest and, looking up with the compass, behind its neck. Compass, book, pen and lighter are tested in every posture (`npm run test:postures`).
- **Looked for and left as it is** (agreed 2026-12-28, v0.37.1). Everything aboard, in either hand, in every posture and on the way
  between them: few faults, and all only seen in the shadow. `npm run test:postures` prints them as known, and fails if one gets clearly worse.
  - The hand does not turn with a thing that is turned in it. That looks fine.
  - The arms may pass through each other while the lantern in the other hand is lit or filled, looking down or up.
  - The crate held overhead stretches one arm to 1.1 m (an arm is 0.63).
  - Found by the wider test (v0.37.2), not decided yet: coming back over the rail, the hand with the bucket passes 8 cm from the face; looking up
    while wiping something about or with both hands up close, and book left and pen right looking up or bent over a drawer, take an arm across the chest; and taking
    out with the left hand, or carrying the lantern in it, while the right holds a low drawer brings it 11 cm from the face.
- **There is one pocket, on its hip** (v0.37.0), in first person as well. It used to be at a fixed height under the camera: 25 cm off
  the hip peeking into a drawer, up to 49 holding one. The body never bends towards its own pocket, or it would run after it.
  On the way there a thing held before its face goes over to where it really is. An empty hand that hangs further from the pocket takes longer to reach it.
- **What is held close is before its own face, not before the camera** (agreed 2026-12-28, v0.36.0, `nearFace.js`). Holding a
  low drawer its head is up to 90 cm from the camera, which stays up, and a book read then went through it. Only the hand,
  the shadow and the body view have it there, so its shadow can be half a metre from where the thing really is.
  Not the lantern: the light would leave its shadow. Carried further off (from 75 cm), all is where it really is.
- **`?body=1`, the body view** (agreed 2026-12-26), for testing only: a small picture at the bottom right shows the body
  where it really stands, with what it holds. It replaced a copy standing a few steps ahead, which held and leaned on nothing.
  - Its camera follows you but keeps its direction over the boat when you turn, or the angle just chosen would be lost.
  - Walls never move it; what is between it and the body is left out of the picture instead (v0.29.4). It used to come
    closer, but then it jumped about, and leaning over the rail could not be seen from the sea, facing the hull.
  - Touches that start in it never reach the game. Pinching goes to the part of the body between the fingers.
  - It draws everything twice, so the game is slower with it, and shadow quality may step down.

Learned while building:

- **Setting off, the first footfall comes after half a stride.** It used to come anywhere within a whole one,
  and the foot it stood on was left far behind.
- **One metre a step is as far as its legs go.** The foot behind goes up on its toes and leaves early when out
  of reach, and the hips sink a few centimetres.
- **Leaning takes its head off the camera.** With the head pinned there, bending forward could only push the hips
  back and never bring a shoulder closer.
- **Hips first, then bending, and only as far as the thing is low.** Bending lowers the shoulders, so stooping
  for something at chest height or above takes the arm further from it.
- **In lamplight the body casts by its front faces only.** From inside a limb the flame sees none, so just that
  limb lets the light out. This replaced hiding the whole body whenever the lantern was near.
- **Taking something, the body aims for where it was,** then for where it is held; the hand meets it on the way.
  An arm grows only to 1.2 of its length for what is still flying in, so it never shoots out across the deck.
- **The body never wants more than it can do.** Aiming for the full distance, it dropped in four frames and then
  stayed down, stuck at its limit.
- **The pocket is on the hip in first person as well (v0.18.1),** 0.92 m up. It used to be 1.24 m up and ahead,
  in view, which had the shadow pocketing into its chest. Things now slide out of sight past the lower edge of
  the view, shrinking to a third as they go in. The pinch and its distances are as before.
- **A thrown door is followed only if it goes away from the player;** flung open towards them, the hand just lets go.
- **Edge cases (v0.18.2, `npm run test:edge`):** a free arm and any elbow are kept out of walls, a foot in the air
  comes along once its leg is long enough, and the arms change over gradually between forwards and backwards.
  A leg up to 1.2 of its length is normal: ordinary walking has that at the ends of a stride.
- **An elbow only goes where a shoulder allows (v0.32.3, `joints.js`).** With shoulder and hand in place, the elbow can
  still swing round the line between them. Each game action only wishes for a direction; how far the upper arm is
  then rolled about its length decides what is possible: about 90° with the forearm inwards, 65° outwards, some more
  leaning on the rail. The elbow travels there through what is possible, never in one frame. New actions
  get this by themselves. Holding something it points back and down **from the chest**: from the world, bent over the
  rail, "down" was in front of the chest, and pocketing there folded the arm backwards. `npm run test:stress` checks
  both arms in every frame of every case.
- **Adding a pose or action to the player's figure:**
  - Say only where the hand goes (`hand.grip` in `hands.js`). The elbow then follows by itself, within the limit above
    and out of walls. Setting an arm's angles directly skips all that.
  - If the elbow should point some way of its own, give that **from the chest**, not the world (`elbowHeld` is an example).
  - Only elbows are looked after. Knees, neck, wrists and spine have no such limit: look at them with `?body=1`.
  - Add a case to `tests/stress.mjs`. Both arms are checked in it by themselves, but only in what the cases play.
- **A door may be held from further than an arm is long.** The arm then strains towards it, up to 0.75 m short.
  Agreed to leave: first person keeps its reach.
- **In rough waves too (v0.19.0, `?roughwaves=1`):** nine of the edge cases also run there, with the boat well over.
  Nothing needed changing. Standing still, the player drifts about 1.5 m in 90 s, against 0.4 m in the normal swell.

## The player's own look (agreed 2026-12-25)

A retro low-poly likeness of the user, from a photo they sent. The photo itself stays out of the repository.

Slices, each with its own phone check:

1. **Built (v0.20.0).** The start menu and the Controls screen.
2. **Built (v0.21.0).** The model, its textures and their slots, the Character screen, and the new shadow in play.
3. **Built (v0.21.2), accepted (2026-12-26).** Likeness: features redrawn from a second, closer photo.

- **In play the player never sees their own body.** A choice of style, not a limit: the only signs of it are its
  shadow and, later, a flat pixel-art sprite in mirrors. No arms or legs in first person, no third person.
- **It looks like the photo:** late-PS1 detail (about 700 to 1,000 triangles), dark parted
  hair, a loose black jacket lifted to charcoal with a tall open collar, a navy high-neck, straight black trousers,
  dark chunky boots. No backpack. Height and joints stay, so posing and its edge cases still hold.
- **The NPC stays a plain mannequin,** so the two kinds of figure no longer share one shape.
- **The start menu** is the title and three buttons: Step inside, Character, Controls.
- **The Character screen only looks, for now:** the figure on a plain dark backdrop, turned any way by dragging
  (from right above to right below; no rolling), zoomed from full body to face. Choosing clothes is not in it. Later it may import other valid character models.
- **Textures are small PNG files** in `src/assets/`, built into the single file: one slot per part (face, hair,
  jacket, trousers, boots), each able to list several named ones. Only the player's figure uses this at first.
- **The face is pixel art** drawn for it, not the photo shrunk.
- **The Controls screen** pairs each action with its input in short groups, for phone or PC only, whichever is in use,
  each line tried in the game first. Tips go below. Not reachable during play until there is a pause menu.
- **A character model is defined as** the thirteen named limbs, where each joint sits, and a texture per slot. The
  first is built in code. An importer would turn a file into the same definition; valid means complete and of a size
  the game can pose. Limbs stay separate, overlapping parts: elbows and knees do not bend as one skin.
- **On the Character screen it stands with its hands in its jacket pockets,** as in the photo, swaying slightly.
  The shadow in play keeps standing as before.
- **Mirrors come later,** with a design round of their own.

Learned while building:

- **Hands go in the pockets by going into the jacket.** The hand is placed well inside the skirt of the jacket, so the
  sleeve ends at the painted pocket. There is no opening.
- **The skirt of the jacket belongs to the pelvis, the rest to the chest.** They overlap at the waist, so bowing and
  leaning open no gap.
- **Stylised beats accurate.** A smoother, truer face (128-pixel texture, painted shading, more hair: v0.21.1) was turned
  down for the blocky v0.21.0 one with its 64-pixel face. Likeness comes from which features are drawn and from moving
  corners that are already there: arched level brows, a broad nose, fuller lips, a square jaw, stubble on the chin and none on the lip, hair in curtains from a middle
  parting. No finer textures, no painted shading. The expression is stern: mouth closed and level.
- **Black clothes vanish** on the dark backdrop and in the shade: the jacket, trousers and boots are three charcoals.
