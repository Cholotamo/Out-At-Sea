# Peeking

Agreed 2026-12-26. Status: **finished and liked: the rail (v0.27.0) and the drawers (v0.30.0).** Words are defined in [CONTEXT.md](../CONTEXT.md).

Inspired by the lean in Thief Gold, but without its button: the game tells from the gaze that you want to look
over something.

## What brings it on and ends it

- **The gaze alone.** No button, no timer. The further down you look, the further you lean. Look up, turn or step
  away, and you come back.
- **The rail: over the sea or down at your feet?** You lean out only when your gaze came down across the sea to the
  rail. If it was already on the deck, you stay upright, also when you then walk up or turn to the rail. To see
  your feet after leaning out: look up or step back, then down again.
- **Drawers (simplified 2026-12-27):** the middle of the view on the inside of a drawer that is pulled right
  out, from close by, in front or beside it. Its front, the case top and the floor beside it do nothing. It starts at 90% open
  and lasts until it is less than 60% open, so that a little sliding in the swell does not matter.
- **Not round corners.** Looking at a door frame does not say whether you want to see past it.

## How far

- **Amidships** (rail 1.0 m high) until you can look straight down the hull. You can never fall in.
- **The bow** (1.5 m): up on your toes, chin over the rail; a bit more of the near water. In between, in between.
- **The stern** as at the bow, its rail being as high. Until v0.28.0 you could not get within a metre of it.
- **Not right over the stem,** where the forestay would be in your face. A step to either side it works.
- **In a drawer** one lean, forward and down, from the hips and without crouching; further down for a lower
  drawer. First agreed were two, over the front and low in under the case, but measured, one shows nearly all of the floor.

## How it feels

- Looking stays instant. The eyes follow with some weight, about 0.4 s for all of it. With reduced motion it is
  slower and still works.
- Along the rail you walk at half speed, still leaning out. Walking away is not slowed.

- **Over a drawer the eyes also go down with the nod of the head** (2026-12-28, v0.36.1), up to 17 cm further, as they do standing.
  Without it the figure's face was 20 cm under the camera, and a compass or book held close was nearly in it.

## Hands and body

- **What you hold comes along,** the crate too. Reach is measured from the eyes, wherever they are. A held thing
  goes over the rail, not through it, both ways.
- **No peek while dragging the chair,** or while holding a door, a hatch or a drawer; into a drawer, also not with
  something in both hands, such as the crate.
- **Taking hold of a drawer ends the lean over it** (2026-12-27; peeking while still pulling was dropped as needless).
  Coming up must not move the hand, or it would pull the drawer along: a held drawer is measured from where the eyes were
  when it was taken, and "away" is from the feet to the drawer, the view being nearly straight down (`awayTurn()`, `eyesMark()`).
- **You grab only what you can see and reach** from where your eyes are.
- **The player's figure does the same:** bent at the hips, its head where the eyes are.
- **A lifted chair is no dragged chair:** it goes out over the rail like anything carried, and can only be set down
  over the deck (v0.30.1). A low hand out there used to count as setting it down, and it fell into the sea still held.
- **Nothing rests on a drawer;** the arms just hang.
- **Only an empty hand rests on the rail's edge.** With one hand full the other rests; with both full neither does.
  The further out you lean, the nearer the rail's outer edge it holds on (2026-12-26). Along the rail the hands go one after
  the other, each staying put in between.
- **The solid body stays upright** at the feet, or it would snag on the rail and push drawers shut.

## Where not

Nothing else gets it (decided 2026-12-27): the fore hatch, the bunk, the table and the cupboards do not need it.

## Learned while building

- **Lean by the angle of the gaze between two fixed angles,** not by what it takes to see past the rail. It starts a
  little before the cap would come in the way, and stays smooth; what is needed for a clear view jumps.
- **An arm on the rail: angles first, lengths after** (v0.29.3). Limbs may stretch, unnatural angles may not. Looking
  straight out, both hands are planted on the cap, palms down, thumbs towards each other, elbows towards the deck.
- **Looking aside, the two arms do different things,** as the user described it: looking left, the left hand reaches
  left along the cap, and the right arm goes over the outer edge and hangs there, inner arm and palm against the
  ship, thumb up, its hand grabbing further left. Tucked in on top, that arm clipped through the chest; with both
  elbows over the edge and the hands reaching back, neither arm was possible. Not at the high rail: the shoulders do
  not get past it. The head turns, and the chest stays nearly square to the rail.
- **The body lies on the rail, it does not go through it** (v0.29.5, `player/figure/rail.js`). Points on the front of
  the trunk are kept out of the cap and the bulwark: bent over a low rail the body is lifted onto it, its heels
  coming up; at the high rail it stays on this side. Leaning for a held thing used to push it down into the wood:
  out over the rail only the arm does that now.
- **A held thing goes where an arm reaches, not the arm where the thing is** (v0.29.6, `overTheRail()` in `interaction/handPlace.js`). Following
  the gaze it was carried so far down outside that arms grew to twice their length, bent sharply at the edge. Now it
  stays within reach of the shoulder, the arm over the cap: low down amidships, just past the edge at the high rail. What
  is too big for that, a crate at the high rail, is held above the cap, in front of the face. Upper arm and forearm
  always stretch alike. A crate in both hands may be a little further off, or it fills the view.
- **The cap goes up in steps towards the bow.** Whether a rail counts as high is taken from a stretch of it, or the
  body jumps at each step.
- **Tiptoes need heels.** Raising only the eyes just stretched the legs. The feet now tip up over the ball, and the back
  stays nearly straight; stooped, it did not look like reaching up.
- **When filming the figure, let the player walk to the rail.** Put a little inside it every frame, the push back out counts as
  walking, and the head bobs.
- **The sway of the boat is left out** of that angle, or a gaze held still would rock the eyes in and out.
- **Coming back in, a held thing would be stuck behind the bulwark** and slip from the hand, so the hand goes up
  first, then across (`overTheRail()`).
- **Pointing is not having** (2026-12-29). Leaning out, the hand's place is up to 53 cm from its aim (at the stern; 19 amidships).
  Whatever took the one for the other went wrong only there: the pocket (S2 and S9 in [stress-cases.md](stress-cases.md)), the
  compass's face (50 degrees off at the stern until v0.38.5; it still hangs shut there, 40 cm from the eyes). So `handPlace()` is the one to ask, and `handAim()` only for what is about the pointing.
