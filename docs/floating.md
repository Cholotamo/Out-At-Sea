# Floating

Agreed 2026-12-30. Settings and how to choose a material: header of `src/config/floating.js`. How it works: `src/physics/floating.js`.

- **Nothing is marked as floating.** Water pushes up with the weight of what a thing pushes aside: the room its material takes, and the air in it. Lighter than that, it
  floats, and as deep as it is heavy. The push acts at points spread over the shape, so that things lie flat, right themselves or tip over by themselves.
- **Every object says what it is made of,** or the game does not start; a new one also needs its expected outcome in `tests/floating.mjs`. So that whoever adds one has
  thought about it (asked for by the user).
- **Shut tins of powder float; the can of food just sinks.** Mug, bucket and kettle float while they hold air.
- **The bucket is counted in its own litres,** 8 to the brim though it is drawn larger, or a full one could never sink.
- **The mug is tippy, as a real one is:** no hidden help to keep it upright.
- **Back aboard** after 15 s afloat, or 2 s after going under, long enough to watch it.
- Turned down: marks for floating and sinking with a depth set by hand, as it was until v0.52.0.
- Left out: soaking (Wet cloth in [later.md](later.md)); the level rising in the bucket as something goes in, about 1 cm for a mug.
