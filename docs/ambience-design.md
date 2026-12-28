# Ambience Design

Gulls, and how events change the ambient sounds. Agreed 2026-12-28. No event exists yet.

## Gulls

- Heard, never seen, so always far enough off that nobody looks for the bird.
- A call of one to four cries put together at random, 45 to 150 s apart. One cry alone is half a second,
  too short to be the rule, and a fixed recording would be recognised.
- Each call comes from one bird at a fixed spot over the water, muffled in the cabin like the harbour.

## Cues

How to write one is in the header of `src/audio/ambienceCues.js`.

- All ambient sounds share it, not only the gulls. Knocks from footsteps and things landing stay out:
  they answer something the player did, and silencing them would feel broken.
- An amount instead of on or off: loudness for the harbour, engine and water, how often for creaks and gulls.
- Cues multiply, up to 4 times normal. Turned down: the latest one wins, since a storm ending at night would
  bring the gulls back.
- Loudness fades, 3 s unless the event says otherwise. A cry or creak being heard is never cut off; the rest of
  a gull's call is dropped. Turned on again, gulls wait 5 to 20 s.
- A reload starts with everything normal.
- An event that makes a gull call at a chosen moment was not asked for. `startGullCall()` is there for the debug panel.
