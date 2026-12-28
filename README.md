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
- Spread / pinch: pull in / push out
- Swipe with two fingers together: move the held item in its grab mode (window-wipe at first / table-wipe / rotate)
- Pull a small item to your hip and keep spreading: pocket it
- Pull the compass right in: it comes up before your eyes and opens; keep spreading to pocket it
- Pull the notebook right in: it opens before your eyes. Swipe a bottom outer corner to turn the page; pinch to shut it, or lift your fingers and spread again to pocket it. Until then nothing else listens
- With the pen in the other hand, write in it: draw capital letters anywhere on the screen, one at a time; they are typed small where the pen is. One stroke to the left is a backspace, to the right a space (twice: full stop), down and then left a new line, straight up a capital next; two fingers tapped twice lock capitals. Tap in the text, or drag two fingers, to move the pen
- Pinch with that hand empty: pull it back out
- Two-finger double-tap empty space: switch or select hand
- Two-finger double-tap with a held item between the fingers: change its grab mode. Only the point midway between the fingers has to be on the item, so a small one need not be covered
- Pull close, then push far quickly: throw
- At the rail, look down over it: you lean out (the same on PC)
- Look into a drawer pulled right out: you lean over it (the same on PC)

## PC controls

- WASD or arrows: walk
- Mouse: look
- Hold click: grab, release to let go (click a thing taken from a pocket to let go of it)
- Scroll down / up: pull in / push out; on past the hip pockets it, and up with that hand empty takes it out
- Pull in, then scroll up fast: throw
- The notebook scrolled right in opens, and stays in the hand without the button: drag its bottom outer corners to turn pages, scroll up to shut it, down once more to pocket it. Keys do nothing meanwhile, unless the pen is in the other hand: then you type in it
- Q / E: switch or select hand
- T: change grab mode (window-wipe / table-wipe / rotate)
- F: use the held item: sit down on the chair (walk to stand up), put the lantern out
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

## Development

Source modules live under `src/` and compile into the single self-contained
root `index.html` (Three.js, Rapier3D + WASM, CSS, app JS, and active audio
assets inlined as classic scripts — no CDN, works via `file://` and GitHub Pages).

```sh
npm install
npm run dev          # local Vite dev server
npm run build        # rebuild self-contained ./index.html
npm run test:parity  # Playwright build, offline file://, dev server, smoke & version check
npm run test:menu    # Playwright start menu checks: screens by key and touch, every PC control on the Controls screen tried
npm run test:character # Playwright character checks: the model fits, textures swap, turning, tilting turning & zooming zooming on the Character screen, one shadow draw
npm run test:boat    # Playwright buoyancy, swell, sea-legs, wet-deck, rolling bucket & overboard checks
npm run test:push    # Playwright weight-tiered prop push, rolling-bucket resistance & knockback checks
npm run test:tunnel  # Playwright anti-tunneling (doors/walls/bulwarks), hex bucket containment & timing checks
npm run test:door    # Playwright cabin door push & blocking checks
npm run test:chair   # Playwright chair checks: upright drag, steps, standing up, lift & set-down
npm run test:sit     # Playwright sitting checks: every side of the table, in the open, calling it off, hands, standing up, being knocked over
npm run test:stress  # Playwright stress cases (docs/stress-cases.md): several systems at once, by touch
npm run test:small   # Playwright mug and can checks: rest, reach, level hold, pocketing, rolling, hard throws
npm run test:bodyview # Playwright body view checks: drawn where it should be, swipe, pinch, tap, captured mouse, nothing in front of the body from any side, absent in normal play
npm run test:peek    # Playwright peek checks: over the rail by gaze, from the deck not, high rails, walking along, held things out and back, resting hands
npm run test:compass # Playwright compass checks: held up, lid, north, steady while walking, turned away, pocketing
npm run test:book # Playwright reading checks: the notebook opening and its stop, turning pages, everything else off, shut, pocketed, knocked away, dot for dot, by touch and mouse
npm run test:writing # Playwright writing checks: pen and notebook out of the drawer, letters drawn, strokes that are no letters, moving the pen, full pages, interruptions, the figure's hand on the pen, typing
npm run test:oil # Playwright oil bottle checks: rolling, pull, tipping, filling, glass & window sounds
npm run test:lighter # Playwright lantern oil, use gesture & lighter checks: burning down, tap/F, lighting, pull, sea
npm run test:drawers # Playwright drawer checks: slide, latch, stop, slam, walking shut, jams, swell, notebook, sounds, leaning over one
npm run test:pillow  # Playwright pillow checks: limp hold, spring back, bedding, hard throws, floating & return
npm run test:figure  # PARKED while the NPC is paused, some checks fail by chance. Playwright NPC checks: lying still, limb grabs, dragging, hauling, shoving, over the rail & return, door, resting pose, standing, knocks & staggering, hit reactions & falling, holding where it hurts and aches, no arm behind its back, hard landings, getting up, wriggling loose, coming when tapped, walking as recorded
npm run test:magnets # Playwright special-interaction checks: chair wedged against the cabin door
npm run test:body    # Playwright checks of the player's own shadow figure: footfalls, treads, turning, looking down, holding, grabbing, pocketing, throwing
npm run test:postures # Playwright checks of every place an animation takes, in every posture and with either hand: everything aboard carried, the ways from one posture to another, wiping, hand to hand, lighting and filling a lantern (about a minute and a half, `-- motion` for those), the pocket on the hip, compass, book, pen and lighter before the eyes and the face with the arm bent like an arm, hands and things clear of face and trunk, no leaps (`-- table` for all numbers, `-- both` for everything in both hands)
npm run test:edge    # Playwright edge cases of that figure and the hip pocket: walls, steps, sudden turns, normal swell, rough waves, few frames
npm run test:shadows # Playwright merged-shadow checks: nothing leaves its shadow behind, draw counts, speed readout
npm run test:lantern # Playwright lantern checks: hook, hand, throws, overboard, where the light reaches
npm run test:cabin   # Playwright cabin, companionway, furniture, porthole & muffling checks
npm run test:carry   # Playwright carried-object facing stabilization checks
npm run test:pocket  # Playwright pocket smoothness & abort handoff checks
npm run test:manip   # Playwright compact manipulation, reel-in, pocket & throw checks
npm run test:audio   # Playwright audio decoding, ambience, creaks, impacts/slams/splashes, drag/roll/hinge, footsteps/rustles/latch & tuner checks
npm run test:touch   # Playwright mobile touch gesture checks (drawing off)
npm run test:joystick # Playwright joystick touch-area checks
npm run test:recovery # Playwright lost-touch recovery checks (drawing off)
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the module map and state ownership.

## Credits

The figure moves after recordings: the data used in this project was obtained from
[mocap.cs.cmu.edu](http://mocap.cs.cmu.edu). The database was created with funding from NSF EIA-0196217.
