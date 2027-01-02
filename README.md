# Out-At-Sea

Live alone at sea on your little boat.

A first-person physics prototype aboard a small retired harbour tug, built with Three.js and Rapier. Retro PS1-style rendering, a buoyancy-driven rocking hull on animated coastal swells, two active hands, exact-point grabbing, pocketing, hinged hatch and cabin door, a sunken cabin to step down into, and Amnesia-inspired physical interaction.

Open `index.html` in a browser, or enable GitHub Pages for this repository to play it from a link.

## Phone controls

- Joystick: walk
- Drag: look
- Double-tap an object: grab that exact point
- Double-tap inside an open drawer: grab the thing nearest your finger. The drawer itself is taken by its front
- Double-tap a held item: release that hand
- Tap the chair while holding it: sit down on it, at the table if it stands close to it and faces it. Move the stick to stand up
- Tap the lit lantern while holding it: put it out
- Tap the rope while holding it: coil it up; tap the coil while holding it: make it loose. Not while an end is tied. Throw the coil: it goes out loose, and the hand keeps an end
- Turn the stove's red wheel: grab its rim and go round with two fingers, anticlockwise to open. Then hold the lighter to the ring; closing the wheel puts the fire out
- Spread / pinch: pull in / push out
- Rope pulled right in: a free hand takes it further on. Spread again: that hand pulls and the first reaches ahead. Pinch: it goes out again, and with the arm straight a free hand takes the next piece; pinch again and that hand pushes. Turn round, or take hold on the other side, to haul the other way
- Rope end in the hand: look at a bollard, an iron ring inside the rail, or the top of the bucket's handle, and it ties itself. To untie it, take that end and spread
- Swipe with two fingers together: move the held item in its grab mode (window-wipe at first / table-wipe / rotate)
- Pull a small item to your hip and keep spreading: pocket it
- Pull the compass right in: it comes up before your eyes and opens; keep spreading to pocket it
- Pull the notebook right in: it opens before your eyes. Swipe with one finger from beside it to turn the page, left for the next one; pinch to shut it, or lift your fingers and spread again to pocket it. Until then nothing else listens
- With the pen in the other hand, write in it: scribble in the pad in the corner of the screen, and it lands small on the page where the pen is, which then goes on. Swipe over the book to move the pen. Two fingers tapped twice: draw on the page itself, and again to go back
- Pinch with that hand empty: pull it back out
- Two-finger double-tap empty space: switch or select hand
- Two-finger double-tap with a held item between the fingers: change its grab mode. Only the point midway between the fingers has to be on the item, so a small one need not be covered
- Pull close, then push far quickly: throw
- At the rail, look down over it: you lean out (the same on PC)
- Look into a drawer pulled right out: you lean over it (the same on PC)

## PC controls

- WASD or arrows: walk
- Mouse: look
- Hold click: grab, release to let go (click a thing taken from a pocket to let go of it).
  Rope scrolled right in: a free hand takes it further on; stop scrolling for a moment, then scroll again and that hand pulls. Scroll the other way to let it out, hand over hand in the same way
  Rope, coiled or not, stays in the hand: click it once to take it, again to let go, so that the other hand can take it further along
  Rope end in the hand: look at a bollard, a ring or the bucket's handle to tie it; scroll it in to untie it
- Scroll down / up: pull in / push out; on past the hip pockets it, and up with that hand empty takes it out
- Pull in, then scroll up fast: throw
- The notebook scrolled right in opens, and stays in the hand without the button: drag from beside it to turn pages, scroll up to shut it, down once more to pocket it. Keys do nothing meanwhile, unless the pen is in the other hand: scribble in the pad with the mouse, move the pen with the arrow keys or Space, and press Tab to draw on the page itself and back
- Q / E: switch or select hand
- T: change grab mode (window-wipe / table-wipe / rotate)
- F: use the held item: sit down on the chair (walk to stand up), put the lantern out, coil the rope up or loosen it
- R + mouse: move the held item in its grab mode
- M: mute / unmute audio

The NPC, a ragdoll that stands, walks and holds what hurts, is not part of normal play yet. Append
`?figure=1` to the URL to have it aboard: grab and throw it like anything else, or tap (click) it with
empty hands and it comes to you; again, and it stays.

Append `?audioDebug=1` to the URL during phone or desktop testing for a live
collapsible mix tuner panel (hidden in normal play), `?body=1` for the body view, a small picture of the body that
casts your shadow (phone: swipe, pinch, tap to shrink; PC: hold V and move the mouse, scroll,
click for the next part of the body, tap V to shrink), `?roughwaves=1` for waves 2.5 times as high and a little
quicker (even with reduced motion on, which otherwise keeps the sea flat), or `?perf=1` for a speed
readout: frames per second, longest frame, the game's own work per frame, draw
calls and shadow quality.

`?pinches=1` records pinches with the rope in the hand: after each one it says at the top of the screen whether it paid the rope out, and if not, why. Tap
MISSED after one that should have; COPY or SAVE gives all of them as text. Nothing is sent anywhere by itself.

`?knots=1` says at the top of the screen, while a rope is in the hand, why its end does not tie, and marks the nearest tying place: the dot, where the hand is aimed,
has to be in the ring. Grey is aimed elsewhere, orange is something in the way, green is on its way or tied. Press MISSED when it should have tied; COPY and SAVE as above.

## Development

Source modules live under `src/` and compile into the single self-contained
root `index.html` (Three.js, Rapier3D + WASM, CSS, app JS, and active audio
assets inlined as classic scripts — no CDN, works via `file://` and GitHub Pages).

```sh
npm install
npm run dev          # local Vite dev server
npm run build        # rebuild self-contained ./index.html
npm run test:parity  # Playwright build, offline file://, dev server, smoke & version check
```

There is a test per subject, such as `npm run test:book`; `package.json` lists them, and each file in `tests/` says at its top what it
checks. The full rules are in [AGENTS.md](AGENTS.md), and where things are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Credits

The figure moves after recordings: the data used in this project was obtained from
[mocap.cs.cmu.edu](http://mocap.cs.cmu.edu). The database was created with funding from NSF EIA-0196217.
