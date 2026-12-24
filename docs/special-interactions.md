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
- **The magnet is a force with a limited strength, and the chair stays an
  ordinary physics object.** Anything that moves the chair hard enough parts
  them: pulling it away by hand, shoving it with your body, throwing something
  at it. No list of allowed breakers, no per-object rules.
- Only the chair can break it. While connected the door cannot open at all:
  pulling or flinging its handle only rattles it.
- When it parts, nothing scripted happens: the chair falls, slides or stands as
  physics has it, and the door is free.
- It connects only while the chair is in the hand, then holds after letting go,
  so a loose chair can never wedge the door by itself.
- Only with the door shut, and with the chair's back facing it within about
  45 degrees. The pull starts around 25cm and leans the chair back to the handle.
- Rolling seas alone should never part them.
- Feedback: the tug and the lean, a wooden knock with a small metal click made
  from existing sounds, and the rattle. No glow.

## Open

Nothing for the chair. Pull strength and distances are to be tuned on a phone.
