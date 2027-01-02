# Sounds

All 103 files are mono 44.1 kHz MP3 (converted from Cholo's cut OGG files on
2026-12-23 for universal iOS/Safari, Android, and desktop Web Audio support).
- `ambience/` (3 long loops): mono MP3, 44.1 kHz, 48 kbps (`libmp3lame`).
- All other folders (100 short clips/loops): mono MP3, 44.1 kHz, 64 kbps (`libmp3lame`), but `galley/burner_loop.mp3` 48 kbps.

Import files from here so Vite inlines them as base64 data URIs into the
single-file build (decoded via `atob` -> `ArrayBuffer`, zero `fetch()` calls).
The fabric and bedding clips are cut (2026-12-24) from Cholo's upload
`554561__dynamique__fabric-rubbing-pulling.wav`; source and licence still to be confirmed.
Agents cannot hear these files: this table is the description of each one.
Numbered files (`_01`, `_02`, `_03`) are variants of the same event: pick
randomly, never the same variant twice in a row, vary pitch/volume slightly.

## ambience/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `ambience_main_loop.mp3` | Harbour ambience bed | loop, ~65 s | The main bed (mean -31.5 dB, peak -11.8 dB). Start quiet under everything; muffled inside the cabin. |
| `ambience_engine_loop.mp3` | Engine/idling machinery bed | loop, ~73 s | Midship deckhouse/funnel bed (mean -37.7 dB, peak -19.2 dB), warmer inside the cabin and leaking out the open door. |
| `water_lap_loop.mp3` | Water lapping against hull | loop, ~134 s | Spatial near rails (mean -34.4 dB, peak -8.4 dB): louder & panned near hull edges, subtle look-down boost, softer under `seaCalm`. |

## gulls/

Cut (2026-12-28) from freesound.org 683400, `seagull1.mp3` by Joker313 (CC0), with its hum below
500 Hz taken out. Played by `gulls.js`; what a cry and a call are: `CONTEXT.md`.

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `gull_cry_01..05.mp3` | A full cry | one-shot variants, 0.4-0.6 s | mean about `-15 dB`. From 0.13, 1.01, 2.13, 3.07 and 3.93 s. `_02` is the longest and breaks in two at its end. |
| `gull_cry_soft_01..02.mp3` | A soft cry | one-shot variants, 0.4 s | mean about `-22 dB`. From 2.68 and 3.57 s. Only ever after a full one. |

## boat/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `hull_creak_strong_rocking.mp3` | Hull creak, strong roll | one-shot, ~2.2 s | Mean `-30.4 dB`, peak `-13.4 dB`. Sparse trigger on peak rolls / weight shifts (`~18–30 s` cooldown). |
| `hull_creak_weak_rocking.mp3` | Hull creak, gentle roll | one-shot, ~6.9 s | Mean `-36.9 dB`, peak `-16.2 dB`. Soft breathing creak for calm swells (`~12–25 s` cooldown). |
| `hull_creak_weak_impact.mp3` | Hull creak on a knock | one-shot, ~1.0 s | Mean `-45.5 dB`, peak `-16.1 dB`. Occasional footsteps (~15%, boosted carrying crate) & prop deck landings (`~1.5 s` cooldown). |

## door-hatch/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `door_hinge_creak.mp3` | Cabin door / fore hatch swinging | loop while swinging, ~1.96 s | mean `-29.5 dB`. Rate/gain follow swing speed; hatch pitched heavier (~`0.66–1.08x`); door stays crisp at threshold. |
| `door_latch_click.mp3` | Door latch engaging | two one-shots in one ~1.9 s file | very hot (peaks clip). `0.29–0.74 s` plays as the unlatch (grab, or pushed open), `0.80–1.30 s` as the latch catching (a hard slam replaces it). Hatch pitched `0.86x`, drawers `1.3x`. |
| `door_slam.mp3` | Cabin door slamming | one-shot, ~0.5 s | mean `-13.9 dB`, peak `0.0 dB`. Scales close thud → slam; softer open-stop bang; unmuffled threshold. |
| `hatch_slam.mp3` | Fore hatch slamming | one-shot, ~0.5 s | mean `-25.3 dB`, peak `-9.1 dB`. Pitched `0.90x`; layers subtle hull knock on hard closes. |

## player/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `footstep_metal_01..03.mp3` | Footsteps on metal | one-shot variants | Unused, so not in the build: nothing you can walk on is metal yet. A metal floor also needs footsteps to read the material label of the floor underfoot (they always play wood now), and dragging sounds follow the object, not the floor. |
| `footsteps_metal_loud_echo_01..03.mp3` | Footsteps, loud echoing metal | one-shot variants | Interior / hold surfaces later. |
| `footsteps_wood_01..03.mp3` | Footsteps on wood | one-shot variants | the deck and cabin, which are both wooden planks. One per footfall while walking, louder with pace, heavier carrying weight. `0.14–0.22 s` of leading silence, skipped at load. |
| `cloth_rustle_01.mp3` | Clothing movement | one-shot | when a tool goes into or comes out of a pocket (out pitched higher), and on sitting down and standing up; sitting down also plays the hull's deck knock, pitched up, for the chair's wood. Keep quiet. |
| `page_turn_01..03.mp3` | A page of the notebook | one-shot variants, 0.6-0.75 s | `playerSounds.js`, on the event `page`: turned, falling back (softer), and slower as the book opens. Shut, it thumps like a dropped one (`bookShut`). Cut from freesound.org 513779 (CC0), at 0.10, 4.50 and 8.35 s. |
| `pen_writing.mp3` | The pen on the page | many short strokes, 6 s | `continuous.js`, voice `write`: its strokes are cut out and blended into a drag bed at load; louder the faster the finger draws. Cut from freesound.org 337087 (CC0), from 0.6 s. |

## props/

The `dragging_*` files are **scrapes**: single strokes with a quiet start and end.
Never loop one directly (it pulses); `src/audio/dragBed.js` blends each
material's three into a steady **drag bed** (terms in `CONTEXT.md`).

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `crate_impact_01..03.mp3` | Wooden crate hitting deck | one-shot variants | scaled by impact strength; metal accent on hard metal hits. Pitched up for a drawer slamming (`1.4x`) and meeting its open stop (`1.7x`, soft), and under the notebook's thump (`2x`, soft). |
| `metal_clank_big_01..03.mp3` | Big metal impact (bucket) | one-shot variants | medium/hard bucket impacts; paired with wrench/crate on prop hits. |
| `metal_clank_small_01..03.mp3` | Small metal impact | one-shot variants | light bucket taps, wrench on metal, the mug and can (lighter, `1.2x`), the kettle, its lid (rattling as it boils, put back, or dropped) and the tap's lever (`impacts.js`), the lantern (`1.02x`) and its hook (`_01` trimmed `0.35x` to match `_02`/`_03`). |
| `wrench_drop_01..03.mp3` | Wrench dropped | one-shot variants | wood/deck drops. |
| `dragging_metal_01..03.mp3` | Metal prop scraping deck | scrapes, ~1.5-1.9 s | bucket slide/skid; blended into one steady drag bed at load; gain (and slightly rate) follow tangent speed. |
| `dragging_wood_01..03.mp3` | Wooden prop scraping deck | scrapes, ~0.9-1.1 s | crate drag, and drawers sliding (`1.25x`, lows cut); blended into one steady drag bed at load; gain (and slightly rate) follow tangent speed. |
| `dragging_small_01..03.mp3` | Small/light prop scraping | scrapes, ~0.6-0.9 s | wrench, tins and the notebook on all surfaces; blended into a drag bed like the others. |
| `dragging_fabric_01..03.mp3` | Anything sliding on bedding | scrapes, ~0.75-0.9 s | Fabric rubs; blended into a drag bed that replaces the prop's own scrape or roll on the bunk or the pillow, and is the only sliding sound of the pillow and the figure. Softer and higher (`ROPE_RUB`), a rope dragged or coiled. |
| `bedding_thump_01..03.mp3` | Anything landing on bedding | one-shot variants, 0.4 s | **Thump** on the bunk mattress or the pillow, and the pillow or a limb of the figure landing on anything (`0.6x`); mids boosted for phone speakers; heavier props play lower and louder. The notebook landing on anything (`1.35x`). |
| `rope_creak_01..04.mp3` | A rope under load | one-shot variants, 0.6-0.7 s | `ropeCreak`, by `audio/ropeSounds.js`: lower and louder the heavier. Short pieces at 1.5 times the pitch, all below 520 Hz taken out, as the recording sounds far heavier than a bucket. Cut (2026-12-31, and shorter 2027-01-02) from freesound.org 145721, `Mooring Rope.wav` by Rmutt (CC0), at 32.7, 38.7, 55.9 and 59.4 s. |
| `lighter_click_01..03.mp3` | Flip lighter's lid and wheel | one-shot variants, 0.1 s | The lighter opening, striking and shutting, its only sound (`lighter` in `config/oneShots.js`). At `0.72x`, the compass's lid (`compassLid`). Cut from freesound.org 850369 (CC0), at 0.51, 2.85 and 5.17 s. Knocked, the lighter uses the small metal clanks at `1.34x`. |
| `glass_tink_01..03.mp3` | Oil bottle on anything | one-shot variants, 0.4 s | `impacts.js`; also softly as it rolls (`glassRoll`). Cut from freesound.org 272216 (CC0), at 9.06, 10.79 and 13.22 s. |
| `window_tink_01..03.mp3` | Something hard on a porthole or the door's pane | one-shot variants, 0.4 s | On top of what hit it, pitched down the bigger it is (`WINDOW_HIT`). Cut from freesound.org 545567 (CC0), at 0.74, 5.22 and 14.62 s. |
| `glass_rolling.mp3` | Oil bottle rolling | loop, 4 s | `continuous.js`. The low body (220 to 1500 Hz) of freesound.org 789462 (CC0), blended into a steady bed. |
| `oil_pouring.mp3` | Oil bottle filling the lantern | loop, 12 s | `continuous.js`, very quiet; louder and at `1.2x`, water spilling from any vessel, lower from a wide one, and the kettle pouring into the mug. From freesound.org 272216 (CC0): 0.8 s pieces of 0.8 to 7.4 s, evened out, overlapped in random order so no phrase repeats, low-passed at 3.5 kHz. Its ends blend over 0.6 s. |
| `metal_rolling.mp3` | Bucket rolling on rim | loop, ~2.46 s | mean `-44.0 dB`. Tipped bucket rolling, and the can at `1.6x`; blends with `dragging_metal` when skidding. |

## galley/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `valve_wheel_loop.mp3` | The stove's red wheel turning | loop, 5.6 s | `continuous.js`: louder and a little higher the faster it turns. Cut from freesound.org 559470 (CC0), 3.2 to 8.8 s, past its one knock. |
| `burner_catch.mp3` | The stove's burner catching | one-shot, 1 s | **Whoomp**, `burner` in `config/oneShots.js`. Cut from freesound.org 687010 (CC0), from 0.3 s, without the click before it. |
| `burner_loop.mp3` | The stove's fire | loop, 12 s | Quiet rumble, `continuous.js`: softer and lower on low. Cut from freesound.org 611001 (CC0), 2 to 14 s; most of it lies at 100 to 300 Hz, so 450 Hz is raised for phone speakers. Nothing above 800 Hz, so it has its own `wall`. |
| `tap_running_loop.mp3` | The tap running into the metal sink | loop, 4.6 s | `continuous.js`, voice `tap`; softer while a kettle takes the water. Cut from freesound.org 503566 (CC0), 2 to 6.6 s, evened out. |
| `kettle_filling_loop.mp3` | The kettle, or any vessel, filling at the tap | loop, 3.4 s | `continuous.js`, voice `fill`: higher the fuller it is. Cut from freesound.org 503559 (CC0), 1.6 to 5 s. |
| `kettle_boiling_loop.mp3` | Water about to boil, and boiling | loop, 12 s | `continuous.js`, voice `boil`. Cut from freesound.org 519123 (CC0), 8 to 20 s; nearly all of it lies at 270 Hz, so 900 Hz is raised for phone speakers. |
| `kettle_whistle_loop.mp3` | The kettle's whistle | loop, 5.4 s | `continuous.js`, voice `whistle`: starts and dies away lower and softer. Heard through the shut cabin (`WHISTLE_THROUGH`). Cut from freesound.org 264475 (CC0), 54.3 to 59.7 s. |
| `powder_01..06.mp3` | A scoop of coffee or tea landing | one-shot variants, 0.8-0.95 s | `splashes.js`, as the first of it lands, in a dry mug, a wet one or beside it. All CC0, evened out in loudness: `_01..04` freesound.org 788303 (coffee into a mug) at 0.15, 3.72, 7.14 and 9.86 s; `_05` 447993 (instant coffee, raised 24 dB) at 3.27 s; `_06` 539298 (spices on a dish) at 2.47 s. |

## water/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `splash_small_01.mp3` | Small item enters water | one-shot | wrench overboard entry, muffled from shut cabin. |
| `splash_big_01..02.mp3` | Big item enters water | one-shot variants | crate (`1.0x`) & bucket (`0.8x`, `1.10x` rate), muffled from shut cabin. |
| `slosh_01..05.mp3` | Water slapping about in the bucket | one-shot variants, 0.3-0.5 s | `splashes.js`: as it swings, louder the harder, lower the fuller. Cut from Cholo's upload, freesound.org 165197 (CC0), at 18.53, 24.57, 25.58, 26.37 and 11.39 s, lows below 170 Hz taken out. |
| `spill_splash_01..07.mp3` | Spilled water landing | one-shot variants, 0.6-0.85 s | `splashes.js`, from any vessel, again while more falls. All seven for any size: the more water, the louder, lower (`1.6x` to `0.82x`) and longer. Cut from Cholo's uploads, all CC0, lows below 120 Hz taken out: `_01..04` freesound.org 403500 (on porcelain) at 0.13, 1.46, 4.32 and 2.85 s; `_05..07` 770039 (on the ground) at 11.9, 20.19 and 23.44 s. Chosen by ear; shorter dribbles from 770039 were turned down, too much like calm pouring into a vessel. |
| `plop_01.mp3` | Small plop | one-shot | Fishing bobber later. |

Retro feel comes from a gentle lowpass on the
master bus in code (`~6.5 kHz`), not baked-in bit-crush.
