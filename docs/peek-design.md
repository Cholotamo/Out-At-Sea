# Peeking

Agreed 2026-12-26. Status: **slice 1, the rail, built (v0.27.0), awaiting the phone verdict.** Slice 2, the
drawers, is not built. Words are defined in [CONTEXT.md](../CONTEXT.md).

Inspired by the lean in Thief Gold, but without its button: the game tells from the gaze that you want to look
over something.

## What brings it on and ends it

- **The gaze alone.** No button, no timer. The further down you look, the further you lean. Look up, turn or step
  away, and you come back.
- **The rail: over the sea or down at your feet?** You lean out only when your gaze came down across the sea to the
  rail. If it was already on the deck, you stay upright, also when you then walk up or turn to the rail. To see
  your feet after leaning out: look up or step back, then down again.
- **Drawers (slice 2):** looking into an open drawer from close by is enough, since you already look down at one as
  you open it. Its front, the case top and the floor beside it do nothing. If it shuts, you come back up.
- **Not round corners.** Looking at a door frame does not say whether you want to see past it.

## How far

- **Amidships** (rail 1.0 m high) until you can look straight down the hull. You can never fall in.
- **The bow** (1.5 m): up on your toes, chin over the rail; a bit more of the near water. In between, in between.
- **The stern** as at the bow, its rail being as high. Until v0.28.0 you could not get within a metre of it.
- **Not right over the stem,** where the forestay would be in your face. A step to either side it works.
- **In a drawer (slice 2)** two things hide what is in it. Look at the near part and you lean over the front; look
  at the back and you bend low to see in under the case.

## How it feels

- Looking stays instant. The eyes follow with some weight, about 0.4 s for all of it. With reduced motion it is
  slower and still works.
- Along the rail you walk at half speed, still leaning out. Walking away is not slowed.

## Hands and body

- **What you hold comes along,** the crate too. Reach is measured from the eyes, wherever they are. A held thing
  goes over the rail, not through it, both ways.
- **No peek while dragging the chair,** or, in slice 1, while holding a door, a hatch or a drawer.
- **In slice 2 a drawer in the hand may be peeked into while it opens.** Then the pull must be measured from where the eyes
  would be upright, so that the lean never moves the drawer, whether it is pulled by pinching or by looking down.
- **You grab only what you can see and reach** from where your eyes are.
- **The player's figure does the same:** bent at the hips, its head where the eyes are.
- **Only an empty hand rests on the edge.** With one hand full the other rests; with both full neither does.
  The further out you lean, the nearer the rail's outer edge it holds on (2026-12-26). Along the rail the hands go one after
  the other, each staying put in between.
- **The solid body stays upright** at the feet, or it would snag on the rail and push drawers shut.

## Slices

1. The rail: view, hands and figure together.
2. The drawers, both blind spots.
3. Later, if it is liked: the open fore hatch, the bunk, the table, the cupboards.

## Learned while building

- **Lean by the angle of the gaze between two fixed angles,** not by what it takes to see past the rail. It starts a
  little before the cap would come in the way, and stays smooth; what is needed for a clear view jumps.
- **An arm on the rail: angles first, lengths after** (v0.29.1). Limbs may stretch, unnatural angles may not. The elbow
  bends inboard, a little outwards and down, and is kept just over the cap, out of walls and inboard of its hand; the
  bones fit themselves to that. Placed by height, or solved as two bones of fixed length, it flipped over or stuck out
  over the sea as a hand passed under its shoulder. There the hand now also goes round in front, or the arm would fold flat.
- **Looking aside, the head turns and the chest stays nearly square to the rail.** Both hands step along towards the
  look, the one behind right across in front of the chest; left where it was, its shoulder came down on it.
- **Palms are flat on the cap,** so the thumbs point at each other, and ahead on an arm stretched out to its side.
- **Tiptoes need heels.** Raising only the eyes just stretched the legs. The feet now tip up over the ball, and the back
  stays nearly straight; stooped, it did not look like reaching up.
- **When filming the figure, let the player walk to the rail.** Put a little inside it every frame, the push back out counts as
  walking, and the head bobs.
- **The sway of the boat is left out** of that angle, or a gaze held still would rock the eyes in and out.
- **Coming back in, a held thing would be stuck behind the bulwark** and slip from the hand, so the hand goes up
  first, then across (`overTheRail()`).
