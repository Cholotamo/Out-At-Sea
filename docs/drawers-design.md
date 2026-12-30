# The drawers and what is in them

The drawers, using things, the lantern, lighter, oil bottle and compass, and the glass sounds. Agreed 2026-12-26, built and accepted on the phone.
How the lighter, the bottle and the hook draw things together: [special-interactions.md](special-interactions.md).

## Drawers

- For the feel of opening, shutting and rummaging first, with a little
  discovery. One hand, held at the exact point tapped anywhere on the front. Light
  wooden drag; heavier contents make it slower.
  - A latch keeps it shut. Open, it stays put by friction in the swell, and slides
    in rough waves. It stops with about three quarters showing (some 35 cm) and
    cannot be taken out.
  - Contents are real loose objects; anything that fits can be put in, and they
    soon come to rest in a shut drawer. Whatever sticks out stops it closing.
  - The throw gesture pushes away from you, so it slams the drawer shut; a quick pull
    flings it open. Either tumbles the contents.
  - Walking against its front pushes it shut; from the side it blocks you.
  - Sounds from what we have: the wood drag bed made lighter, the latch click, and
    a crate knock pitched up for the slam, until a real recording turns up.
  - Top: lighter and compass. Middle: notebook and pen. Bottom: oil bottle, lying down so
    it rolls when the drawer is opened.
- **Things before the drawer (agreed 2026-12-28, v0.34.1):** a tap inside an open drawer takes the thing nearest the finger, within
  90 px (a click: 45). The drawer is taken by its front. In px, not as bigger boxes round the things: from where you stand a box
  big enough for a finger would cover its neighbours and the front.
- **Notebook:** it opens held up, its pages turn, and the pen beside it writes in it: [book-design.md](book-design.md).

## Using a held thing

- One tap on a held object sets off its own special function. It waits
  about 0.3 s for a second tap, which lets go instead, and only on objects that
  have a use. On desktop, F uses the object in the active hand.

## Lantern

- **Oil and flame:** it starts lit and full. Use puts it out; so do
  running out of oil and the sea. Two levels only, full and low, then out, each
  change a hard step, never a fade (2026-12-26); low for its last quarter. A full
  lantern lasts 7 minutes (accepted 2026-12-26). Overboard it goes out, sinks, and comes
  back to its hook dark, with the oil it had.
- An old storm lantern in worn brass: round base, glass, wire cage, hoop handle.
  About 30 cm tall and 1.2 kg.
- Warm light with a slow, barely noticeable flicker, steady under reduced motion.
  The light shafts must still show beside it.
- Its light behaves as expected: it casts real shadows, and walls, furniture and
  loose things block it, wherever it is.
- The light falls off in four flat bands with dots only where two meet, at the
  middle of three strengths tried. Dots all over and bigger dots were not chosen.
- The same dots are used everywhere light meets shade: narrow dotted edges on
  every sun shadow, sun patch and lantern shadow, and between the light shafts'
  bands. Wide edges lost thin shadows; stepping the sun's brightness only covered
  flat walls in an even grid of dots.
- The player's body casts a lantern shadow. Of the lantern itself only the base
  does, as a small dark spot below it, drawn smaller than a real one, which
  would darken the whole table. The cage throws no stripes.
- If the game runs slowly, shadows give way first: cheaper dotted edges, then a
  coarser lantern shadow map, then redrawing it a few sides at a time. Never the
  smoothness of the game.
- The hook is over the table, not at the centre of the roof.
- Always held by its handle in one hand, swinging freely below it; the rotate
  gesture turns it. Not pocketable.
- On the hook it swings gently with the boat and its light moves with it. Bumps
  and thrown things set it swinging but never knock it off; only the hand does.
- The magnet helps from about 35 cm, only while it is in the hand, with a small
  metal click. Once pulled off, it has to be moved away before it is drawn back.
- Dropped or thrown it clanks, rolls or falls over, never breaks, and stays lit.
  It can stand on the table or floor. Sounds are the small metal clanks, pitched a
  little lower than the mug's.

## Lighter

- Closed and dark until near the lantern, then it sparks, burns, and the
  lantern catches after about a second at its fuse, coming up low, then full.
  An empty lantern never catches. Works wherever the lantern is, the other hand included.
  The lighter alone is drawn to
  one place, the fuse: a pale wick on the tank's shoulder. It leans in there, lid behind the
  flame where it can. Being near, or touching the lantern elsewhere, does not light it
  (2026-12-26; a slighter pull, and any part of the base, were tried first). Only a dark lantern, or the unlit stove ([galley-design.md](galley-design.md)), opens it, only in the
  hand; it stays open beside the one it lit until taken away or let go.
  - Its only sound is its click. The lantern catching or going out is silent.
    Knocked, it clinks like the compass, a small metal clank pitched up.
  - Its flame is a few bright flat shapes with a dotted halo, and tints things within
    about 25 cm in two dotted bands. It casts no shadows. Check with `?perf=1`.

## Oil bottle

- Glass, no cap, never runs dry. Near the lantern a magnet draws its
  mouth to the lantern's base and tips it by itself; it pours until the lantern is full, then
  goes back to the hand, and pours again only once a tenth has burned (2026-12-26). The mouth always goes to the one filler, a small brass neck on the
  tank's shoulder, whichever side the bottle comes from (2026-12-26; pouring anywhere round
  the base felt wrong).
  A thin, slow trickle, full in about 8 s, and
  very quiet. Filling never
  lights a dark lantern; the oil is like a
  bar, never shown: each second of pouring adds an eighth of a full lantern's time, up
  to full, and it burns bright again once past a quarter (2026-12-26). Nothing comes out anywhere else.

## Compass

- A brass case
  8 cm across, in the top drawer. Carried, it is level and shut.
  - Pulled right in, it is **held up**: it rises and turns with the fingers, to 20 cm from the
    eye and just below the middle of the view. Pulled on past that it goes in the pocket,
    like everything else.
  - Facing you is a suggestion, part of being pulled in. Turned with the rotate mode it stays as
    turned, until it is lowered and pulled in again.
  - The lid works by itself: open within 28 cm of the eye and 35 degrees of facing it, shut
    beyond 33 cm or 50 degrees, and when let go or pocketed. Its hinge is at the N. It opens
    105 degrees; at 120, as first agreed, its near edge loomed as large as the dial.
  - The needle is read as if the compass lay flat: the top of the dial is the way you look.
    It swings lazily, overshoots, and a turning case drags it a little.
  - North is 30 degrees to port of the bow, so that it tells you something the boat does not,
    and the sun is then at late morning.
  - Its lid is the lighter's click pitched lower; knocked, it is a small metal clank.
  - Held up it is carried with the head (`applyHandForce()`): on the hand's spring alone it
    came to 10 cm from the eye whenever you set off or stopped. Only the head's motion is
    carried like that, never the fingers' (v0.26.1): carried too, a swipe threw it about at
    seven times its speed out in front. Close up a swipe also moves it less (`wipeScale()`),
    and it turns after the eye by only half.

## Glass sounds

- Glass never breaks. Rolling is a low body with soft tinks. A tink for the oil bottle on anything, and for
  anything hard on a porthole or the door window; soft things thump; the lantern keeps
  its clank. A crate on a window is its usual knock plus a tink pitched well down.
  Clips from freesound.org, all CC0, measured but not heard by an agent:

  | Clip | Cut from it |
  | --- | --- |
  | 545567 shot glasses | about 20 clean bright tinks, 0.1 s each (loud: 0.74, 5.22, 14.62 s; light: 1.58, 7.36, 8.95 s) |
  | 272216 pouring | pouring 0.4 to 3.3 s; deeper tinks at 9.06, 10.79 and 13.22 s, which suit the bottle best |
  | 789462 bottle rolling | uneven and quiet. Keep only its low body (220 to 1500 Hz) and never level it up: that brings up hiss that sounds like dragging |
  | 235247 metal bottle set down | four dull knocks; not used |
  | 850369 lighter | six clean clicks at 0.51, 2.85, 4.69, 5.17, 8.03, 10.89 s, 0.1 s each |
