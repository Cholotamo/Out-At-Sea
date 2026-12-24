# Special interactions

Design notes. Status: **in design, nothing built yet.** Words are defined in
[CONTEXT.md](../CONTEXT.md).

## Agreed (2026-12-24)

- **Two separate ideas.** A hold style is how an object behaves in the hand
  (free, gripped, two-handed, dragged). A special interaction is what an object
  does to something else, and it can outlast the hold. Never merge the two.
- **Leave the hold styles where they are for now.** Their rules are spread over
  `src/interaction/` and `src/physics/` (`holdClass`, `grip`, `twoHanded`,
  `isDragged()`). Special interactions are built first, without touching them.
  Gather them into one place only when a fifth hold style is wanted, as its own
  change with no difference in feel.
- **Nothing existing moves in.** Pocketing, the door and hatch latches, and
  bedding sounds stay as they are.
- **Each special interaction says**: which object, which spot it fits, when it
  takes hold, what it does, and what releases it. Expected next users: mug and
  lantern on hooks (cabin slice 3).

## First one: chair wedged against the cabin door

- Deck side only. The door opens outward and stays that way: inside, the steps
  start right behind it and the handle is 1.26m above the cabin floor, too high
  for the 1.05m chair. On deck the handle is 0.91m up.
- The connection feels like a magnet between the door handle and the top rail
  of the chair's back.
- It blocks the door very strongly, but a hard enough yank or crash knocks the
  chair loose.
- Moving the chair away from the door undoes it, against the magnet's pull.

## Open

How the magnet behaves in the hand, which door positions count, what is hard
enough to break it, and its sounds.
