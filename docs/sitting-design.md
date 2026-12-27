# Sitting

Agreed 2026-12-27. Status: **done: slice 1 (v0.31.0) and slice 2 (v0.32.0), both accepted.** Words are defined in [CONTEXT.md](../CONTEXT.md).
Numbers are starting points, to be tuned on the phone.

## What brings it on

- **One tap on the held chair** (F on a keyboard): it is the chair's Use, in `src/interaction/use.js`.
- **Anywhere level,** cabin or deck, but not on the companionway or the door sill. A lifted chair is set down first.
  Lying down or wedged under the door handle, the tap does nothing.
- No hint on screen; it is listed with the README's controls.

## Sitting down

One fluid motion of about 2 s, not a chain of separate steps:

1. The hand pulls the chair back to make room.
2. The player goes round its side to the front of the seat.
3. The view sinks onto the seat (eyes about 1.2 m above the floor, from 1.65 m).
4. The player pulls the chair in.

- **The chair decides which way you face;** the view swings round to its front if you held it from elsewhere.
- **At the table** if the seat is within about 60 cm of a side and turned within 45° of it. Always the side it already
  stands at and faces, never another: being carried round the table would take control away. Along a side, you sit
  where the chair was put, clear of the corners.
- **Pushed right in under the table** counts too: it is pulled out first, which takes a little longer.
- **In the open** otherwise, also when that side of the table is blocked: only a small tug and settle, about 10 cm.
- **In the way:** small things are nudged aside. If something heavy or fixed leaves no room, nothing starts but a
  short tug and a knock.

## Cancelling

- **It can turn round at any point,** from exactly where it is and without a jump, like the lean of a peek.
- Sitting down, moving the stick brings you back up. So does turning the view a lot: the view is the player's head.
  Small looks round do not. A lot is about 60° by your own turning, away from where the motion takes the view.
- Standing up, letting go of the stick before halfway sinks you back into the seat; past halfway you finish.
- The chair stays where it had got to. If the hand still had it, it keeps it, as if never tapped.

## Seated

- **Both hands are free** and work as ever: grab, use, pocket, throw. What the other hand held stays in it.
  The pockets are on the hips, so they come down with them.
- Looking down at the table leans you forward a little, so its far edge is within reach.
- **The view turns freely, up to where a neck would look wrong:** past about 120° to a side you stand up at once. No
  timer and no stop, so that nothing feels held back. From about 90° the eyes shift to that side, as shoulders turn.
- **The chair stays a physics object** with the player's weight on it. It may slide, and the player with it, and small
  tilts tip the view.
- **Knocked over** (past about 25°), the sit is simply cancelled: the player stands up. No fall, no lying down.
- The chair you sit on cannot be grabbed, scooted or turned.

## Standing up

- **The stick decides the way out.** Aside: out past that side in one movement. Back: past the side with more room.
  Ahead: to the table's edge, or straight off in the open. After turning too far: beside the chair, on that side.
- **The legs push the chair back with real force,** about 35 to 50 cm at the table and 15 cm in the open, scraping,
  and upright unless it catches on something. It is not pushed in again.
- **If the chair cannot go back,** it and the player's body ignore each other until they are clear, as with a thing
  just let go of (`releaseGrace`). This is for the chair only.
- **The table stays solid to the player,** who must never float through or over it. So do walls and all other furniture.

## Sound

Sounds the game already has: the scrape, a soft wooden creak or knock as the weight lands, a rustle. New recordings
only if those disappoint on the phone.

## Slices

1. Sitting down, seated, standing up, cancelling. **Built (v0.31.0).**
2. The player's figure sits too, in its shadow and in the body view. **Built (v0.32.0).**

## Learned while building

- **The eyes follow on a spring, the motion only says how far down they should be.** That is why it can turn round
  anywhere without a jump.
- **The way round the chair is measured from the chair as it is, not from where it should be,** so stepping back as it
  is pulled comes by itself, and it still ends on the seat if the chair could not get all the way.
- **The body gets slimmer as it sits** (0.30 to 0.15 m) and wider again standing up. The table then pushes it out
  gently, so it is solid without a special case.
- **The weight comes on only once the chair has arrived.** On a chair still moving it became momentum, and slid it
  20 cm too far.
- **A stick held since before the tap does not count** until it has been let go, or walking up and tapping would call it off.

## The figure, seated (slice 2)

- It follows `player.sit` alone, so it turns round halfway along with the player, with no motion of its own to undo.
- **Hips are put on the seat, not hung from the eyes** as when standing; the trunk bends as far as brings the head near
  the camera: 10 to 20 cm off, as its trunk is taller than the seated view (1.2 m)
  and it bends further over the table than the view does. Only the shadow shows it; agreed to leave it so. They are over the seat well before they are down on it, or they pass through the chair's back.
- **Feet** step to in front of the seat by the ordinary small steps, under a table too, where they could not stand.
- **A look aside** turns the neck and partly the chest; hips and feet stay as the seat faces.
- **Empty hands** rest on the table, or on the thighs in the open. A full hand holds as it does standing.
- **The chair's place is partly under the table,** so lost overboard it is set straight down there. Dropped from 30 cm
  up like other things, its seat came out inside the tabletop and it landed on its side.
