# The player's figure

The player's own body, seen only as the shadow it casts and in the body view (`?body=1`). Always aboard. Built and accepted; the code is
`src/player/figure/`, `src/character/` and `PLAYER_FIGURE` in `src/config/figure.js`. Words: [CONTEXT.md](../CONTEXT.md).
The physical figure (`?figure=1`) is another one, and paused: [npc.md](npc.md).

## Adding a pose or action

- All of an arm is in `arm.js`: say where the hand goes (`hand.grip`), as `restOnThigh()` does. The elbow then follows by itself,
  within what a shoulder allows and out of walls. Setting an arm's angles directly skips all that.
- Shoulder and elbow are `joints.js`: it takes the hand's place and the way the elbow would like to point, and does the rest in the right order.
- Bending or moving the body is a step in `poseBody()` (`pose.js`), done with `trunk.js`: that keeps hips, chest and head joined.
- If the elbow should point some way of its own, say so in `elbowWish()`, **from the chest**, not the world (`elbowHeld` is an example).
- `npm run test:arms` tries thousands of places for a hand around the body in each posture: look there first whether a new one is asking for trouble. It also holds book, pen, compass and mug up close
  while the head goes down and up. An arm is measured in one place, `arm()` in `tests/stressKit.js`, apart from `joints.js` on purpose.
- Only elbows are looked after. Knees, neck, wrists and spine have no such limit: look at them with `?body=1`.
- Add a case to `tests/stress.mjs`. Both arms are checked in it by themselves, but only in what the cases play.
- Where a hand goes belongs to something: see the next section. Run `npm run test:arms`, `test:postures`, `test:stress`, `test:body` and `test:edge`.

## Places, the pocket and the face

- **Every place an animation goes to belongs to something, and is measured from that** (agreed 2026-12-28, v0.37.0; `npm run test:postures`).
  A place taken from the camera, or from the floor under the player, only fits someone standing upright.

  | Place | Belongs to |
  | --- | --- |
  | The pocket, and the way in and out | its hips (`places.js`) |
  | What is held close, for its hand and shadow | its face (`nearFace.js`) |
  | Carrying, throwing, what can be reached | the camera: that is how the player aims |
  | Doors, drawers, the rail, the page under the pen, the fuse | that thing |

- **There is one pocket, on its hip** (v0.37.0), in first person as well. It used to be at a fixed height under the camera: 25 cm off
  the hip peeking into a drawer, up to 49 holding one; before that up in view, which had the shadow pocketing into its chest. The body never bends towards its own pocket, or it would run after it.
  On the way there a thing held before its face goes over to where it really is. An empty hand that hangs further from the pocket takes longer to reach it.
  Things slide out of sight past the lower edge of the view, shrinking to a third as they go in.
- **Pocketing:** the hand takes the thing to the hip, slides it in as it shrinks and comes back empty; taking it
  out is the reverse. It follows the fingers, pausing and turning back with them.
- **What is held close is before its own face, not before the camera** (agreed 2026-12-28, v0.36.0, `nearFace.js`). Holding a
  low drawer its head is up to 90 cm from the camera, which stays up, and a book read then went through it. Only the hand,
  the shadow and the body view have it there, so its shadow can be half a metre from where the thing really is.
  Not the lantern: the light would leave its shadow. Carried further off (from 75 cm), all is where it really is.
  **It goes by what is measured, never by what the body is doing** (agreed 2026-12-29, v0.38.15): how far the head is off the camera, and how far the
  thing is from the eyes. It used to be off during a peek, down to its last trace: taking hold of a drawer while leaning into it, the body
  went down for the drawer as the lean faded, and a compass or book sat in the face for a second, then jumped out up to half a metre. A new pose needs nothing here.

## The camera

- **The camera hangs on the neck, not on the body** (agreed 2026-12-28, v0.35.0, `player/neck.js`). It is where the painted
  eyes are and swings round the neck joint looking up and down: 40° down about 7 cm ahead and 9 lower, 69° down 7 and 17.
  Level, nothing changed. Before, it turned on the spot, 3 cm inside the head, and up to 25 cm above it looking down.
  - Hanging it on the animated head was turned down: grabbing a low drawer would drop the view 70 cm, every lean would sway
    it, and the body follows what is held, which follows the camera. Camera movement stays deliberate.
  - Looking up, only half of it: the back bends for the rest, or the eyes would go into the wall behind.
  - Over the rail the bending back moves the eyes instead; over a drawer they still go down with the nod. A held door or drawer does not notice it.
  - Sitting and the rail peek are not taken out of the hold on a door or drawer (agreed 2026-12-29). They cannot begin while one is
    held, and standing up with one raised the hand's goal 45 cm (drawer) and 76 cm (door): both moved only as far as was walked.
- **The bob of walking is the camera's alone;** the hands go by steady eyes, so what is held does not bob along (`player/eyes.js`).
- **You can look down as far as up (83°),** no longer only 55°. Bowed to look at its own feet, its hips and
  feet shift back under a head that stays near the camera, so a thing held there hangs in front of it.
- **Leaning takes its head off the camera.** With the head pinned there, bending forward could only push the hips
  back and never bring a shoulder closer.

## What it is

- **It is only seen as a shadow** showing what the player does and holds.
- **It is posed, not simulated:** placed each frame from where the player is and what they hold. Physical
  limbs chasing the player were planned first and dropped.
- **First person changes nothing for it:** every reach, hold and throw stays as it is, and the shadow makes do.
  Its body leans, turns a shoulder and bends its knees towards what is held or reached for, and the arm
  stretches for what is left, further for doors and the hatch.
- **It collides with nothing,** arms included. What stops the player is still only the player's own round footprint.
- **Everything casts in lamplight too,** the hand and arm holding the lantern included.
  Only a part the flame is actually inside is left out, or the room would go black.
- **In lamplight the body casts by its front faces only.** From inside a limb the flame sees none, so just that
  limb lets the light out. This replaced hiding the whole body whenever the lantern was near.
- **On a tilting deck it stands upright,** a foot flat on the slope each, leaning a little against the roll.

## Arms and hands

- **The hand goes on an object's natural spot** when one is near where it was tapped (mug, bucket, wrench, chair, door lever,
  hatch bar; the lantern's handle), else right where it was tapped. A spot is only a place for the shadow's hand, never a pull.
- **An elbow only goes where a shoulder allows (v0.32.3, `joints.js`).** With shoulder and hand in place, the elbow can
  still swing round the line between them. Each game action only wishes for a direction; how far the upper arm is
  then rolled about its length decides what is possible: about 90° with the forearm inwards, 65° outwards, some more
  leaning on the rail. The elbow travels there through what is possible, never in one frame. New actions
  get this by themselves. Holding something it points back and down **from the chest**: from the world, bent over the
  rail, "down" was in front of the chest, and pocketing there folded the arm backwards. `npm run test:stress` checks
  both arms in every frame of every case.
- **An elbow never goes into the chest** (agreed 2026-12-29, v0.38.9, `joints.js`). What a shoulder allows did not see to that. The chest now
  counts as a wall does, for the elbow, the arm on both sides of it and an empty hand; if there is no way round, the shoulder keeps its limit and the bones
  stretch: **a stretched arm shows less than an elbow in the chest.** Nearly all of it was empty arms, letting go or hanging beside a chest that turned.
  A rule, not physics: arms that push off a body would jitter. A forearm that must cross the chest to the hand still may.
- **Out over the rail the elbow points out to the side of the chest** (v0.38.12, `elbowOverRail`), and turns with it. It used to point out and up from the
  rail; looking to the other side that was behind the arm, as far one way round as the other, so the elbow flipped over the top, up by the face, and back.
  Turned down: letting it hang with the rail as an obstacle. Bent over, down is inboard, into the cap, and it flipped more.
- **An elbow that can get there neither way round stays where it can be** (v0.38.11, `swing()` in `joints.js`). Something held out over the low rail, looking down
  and to the other side: it pushed against the shoulder's limit every frame and hung there twisted, up to 143°. Neck and head count as in the way
  too (`head`), for the elbow's choice only: the place it wanted was at the throat, and so were most elbows across the chest with book and pen.
- **A shoulder slides after its hand,** up to 8 cm up and forward, like a real one (agreed 2026-12-29, v0.38.10, `slideShoulder()`). It begins a little before
  the arm is straight, and fades out for a hand on the other side: there it folded the upper arm across the chest. Only of an arm that holds or throws: hands on the rail were tuned by eye and stay as they are. What is held still goes by the unslid
  shoulder, so first person does not notice, and hand and shoulder do not run after each other. The top of the sleeve stays on the chest, or the arm comes off the jacket.
  So looking down with something held out the elbow stays bent, about 45°; over the rail up to 90°, as the hand is lifted to clear the edge ([peek-design.md](peek-design.md)). Seen and left so (2026-12-29).
- **Letting go, a hand comes down in front of its shoulder,** not through it, and the elbow eases to where it swings.
- **With its hand up before its face the elbow goes out and forward, not back** (v0.37.1, `elbowUp`). An elbow that wants down and
  back is right for carrying, but up there that is the way away from the hand: what was left of it put the upper arm across the
  chest and, looking up with the compass, behind its neck. Compass, book, pen and lighter are tested in every posture (`npm run test:postures`).
- **Empty hands swing and hang;** they reach only to grab, hold, pocket and throw.
- **Taking something, the body aims for where it was,** then for where it is held; the hand meets it on the way.
  An arm grows only to 1.2 of its length for what is still flying in, so it never shoots out across the deck.
- **Picking up from afar or off the floor** stays instant: it catches the thing on its way up. Holding
  something low, it crouches for as long as that lasts, a foot forward at the furthest reach.
- **What is let go of over your own body** still passes through you until you are clear of it, as before.
- **A thrown door is followed only if it goes away from the player;** flung open towards them, the hand just lets go.
- **A door may be held from further than an arm is long.** The arm then strains towards it, up to 0.75 m short.
  Agreed to leave: first person keeps its reach.

## Leaning and crouching

- **Leaning stops at walls and rails;** the arm stretches for the rest. Only in a peek it bends out over the rail,
  empty hands on the cap, or over an open drawer, empty arms hanging ([peek-design.md](peek-design.md)).
- **Hips first, then bending, and only as far as the thing is low.** Bending lowers the shoulders, so stooping
  for something at chest height or above takes the arm further from it.
- **The body never wants more than it can do.** Aiming for the full distance, it dropped in four frames and then
  stayed down, stuck at its limit.

## Walking

- **The hips turn towards where it walks** while the chest stays with the view; backwards plays the walk in
  reverse; turning on the spot, the feet stay planted, then step round.
- **At a full walk ahead the head bob and footsteps stay as they are** and the figure's walk is stretched to match:
  1 m a step, about two a second, each foot landing on its sound. Slower, sideways or backwards the steps get
  shorter, sound and bob too (v0.16.1): a metre there made it lunge about. Its arms swing wider to match its legs. The small steps of turning on the spot are silent.
- **Setting off, the first footfall comes after half a stride.** It used to come anywhere within a whole one,
  and the foot it stood on was left far behind.
- **One metre a step is as far as its legs go.** The foot behind goes up on its toes and leaves early when out
  of reach, and the hips sink a few centimetres.
- **The companionway is felt and heard tread by tread.** At full speed that would rattle, so the player goes
  at most 1.2 m/s there; the bob is full going down and half going up. The camera keeps its smooth slope,
  which runs up to 10 cm above the real treads, so its hips sink to reach them.
- **Edge cases (v0.18.2, `npm run test:edge`):** a free arm and any elbow are kept out of walls, a foot in the air
  comes along once its leg is long enough, and the arms change over gradually between forwards and backwards.
  A leg up to 1.2 of its length is normal: ordinary walking has that at the ends of a stride.
- **In rough waves too (v0.19.0, `?roughwaves=1`):** nine of the edge cases also run there, with the boat well over.
  Nothing needed changing. Standing still, the player drifts about 1.5 m in 90 s, against 0.4 m in the normal swell.

## Faults left as they are

- **Looked for and left as it is** (agreed 2026-12-28, v0.37.1). Everything aboard, in either hand, in every posture and on the way
  between them: few faults, and all only seen in the shadow. `npm run test:postures` prints them as known, and fails if one gets clearly worse.
  - The hand does not turn with a thing that is turned in it. That looks fine.
  - The arms may pass through each other while the lantern in the other hand is lit or filled, looking down or up.
  - The crate held overhead stretches one arm to 1.1 m (an arm is 0.63).
  - Going out over the low rail with a mug held close, hand and mug dip 3 to 4 cm into the cap for about 0.13 s (v0.38.15; left, agreed 2026-12-29).
  - Found by the wider test (v0.37.2): looking up
    while wiping something about or with both hands up close take an arm across the chest; and taking
    out with the left hand, or carrying the lantern in it, while the right holds a low drawer brings it 11 cm from the face.

## The body view

- **`?body=1`, the body view** (agreed 2026-12-26), for testing only: a small picture at the bottom right shows the body
  where it really stands, with what it holds. It replaced a copy standing a few steps ahead, which held and leaned on nothing.
  - Its camera follows you but keeps its direction over the boat when you turn, or the angle just chosen would be lost.
  - Walls never move it; what is between it and the body is left out of the picture instead (v0.29.4). It used to come
    closer, but then it jumped about, and leaning over the rail could not be seen from the sea, facing the hull.
  - Touches that start in it never reach the game. Pinching goes to the part of the body between the fingers.
  - It draws everything twice, so the game is slower with it, and shadow quality may step down.

## Its look

A retro low-poly likeness of the user, from a photo they sent. The photo itself stays out of the repository.

- **In play the player never sees their own body.** A choice of style, not a limit: the only signs of it are its
  shadow and, later, a flat pixel-art sprite in mirrors. No arms or legs in first person, no third person.
- **It looks like the photo:** late-PS1 detail (about 700 to 1,000 triangles), dark parted
  hair, a loose black jacket lifted to charcoal with a tall open collar, a navy high-neck, straight black trousers,
  dark chunky boots. No backpack. Height and joints stay, so posing and its edge cases still hold.
- **A character model is defined as** the thirteen named limbs, where each joint sits, and a texture per slot. The
  first is built in code. An importer would turn a file into the same definition; valid means complete and of a size
  the game can pose. Limbs stay separate, overlapping parts: elbows and knees do not bend as one skin.
- **Textures are small PNG files** in `src/assets/`, built into the single file: one slot per part (face, hair,
  jacket, trousers, boots), each able to list several named ones. Only the player's figure uses this at first.
- **The face is pixel art** drawn for it, not the photo shrunk.
- **Stylised beats accurate.** A smoother, truer face (128-pixel texture, painted shading, more hair: v0.21.1) was turned
  down for the blocky v0.21.0 one with its 64-pixel face. Likeness comes from which features are drawn and from moving
  corners that are already there: arched level brows, a broad nose, fuller lips, a square jaw, stubble on the chin and none on the lip, hair in curtains from a middle
  parting. No finer textures, no painted shading. The expression is stern: mouth closed and level.
- **Black clothes vanish** on the dark backdrop and in the shade: the jacket, trousers and boots are three charcoals.
- **The skirt of the jacket belongs to the pelvis, the rest to the chest.** They overlap at the waist, so bowing and
  leaning open no gap.
- **The NPC stays a plain mannequin,** so the two kinds of figure no longer share one shape.
- **Mirrors come later,** with a design round of their own.

## The start menu and its screens

- **The start menu** is the title and three buttons: Step inside, Character, Controls.
- **The Character screen only looks, for now:** the figure on a plain dark backdrop, turned any way by dragging
  (from right above to right below; no rolling), zoomed from full body to face. Choosing clothes is not in it. Later it may import other valid character models.
- **On the Character screen it stands with its hands in its jacket pockets,** as in the photo, swaying slightly.
  The shadow in play keeps standing as before.
- **Hands go in the pockets by going into the jacket.** The hand is placed well inside the skirt of the jacket, so the
  sleeve ends at the painted pocket. There is no opening.
- **The Controls screen** pairs each action with its input in short groups, for phone or PC only, whichever is in use,
  each line tried in the game first. Tips go below. Not reachable during play until there is a pause menu.
