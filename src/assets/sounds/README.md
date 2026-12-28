# Sounds

All 67 files are mono 44.1 kHz MP3 (converted from Cholo's cut OGG files on
2026-12-23 for universal iOS/Safari, Android, and desktop Web Audio support).
- `ambience/` (3 long loops): mono MP3, 44.1 kHz, 48 kbps (`libmp3lame`).
- All other folders (64 short clips/loops): mono MP3, 44.1 kHz, 64 kbps (`libmp3lame`).

Import files from here so Vite inlines them as base64 data URIs into the
single-file build (decoded via `atob` -> `ArrayBuffer`, zero `fetch()` calls).
The fabric and bedding clips are cut (2026-12-24) from Cholo's upload
`554561__dynamique__fabric-rubbing-pulling.wav`; source and licence still to be confirmed.
Agents cannot hear these files: this table is the description of each one.
Numbered files (`_01`, `_02`, `_03`) are variants of the same event: pick
randomly, never the same variant twice in a row, vary pitch/volume slightly.

## ambience/ — loops, slice 1 (main ambience — implemented)

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `ambience_main_loop.mp3` | Harbour ambience bed | loop, ~65 s | The main bed (mean -31.5 dB, peak -11.8 dB). Start quiet under everything; muffled inside the cabin. |
| `ambience_engine_loop.mp3` | Engine/idling machinery bed | loop, ~73 s | Midship deckhouse/funnel bed (mean -37.7 dB, peak -19.2 dB), warmer inside the cabin and leaking out the open door. |
| `water_lap_loop.mp3` | Water lapping against hull | loop, ~134 s | Spatial near rails (mean -34.4 dB, peak -8.4 dB): louder & panned near hull edges, subtle look-down boost, softer under `seaCalm`. |

## boat/ — roll-reactive, slice 2 (implemented)

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `hull_creak_strong_rocking.mp3` | Hull creak, strong roll | one-shot, ~2.2 s | Mean `-30.4 dB`, peak `-13.4 dB`. Sparse trigger on peak rolls / weight shifts (`~18–30 s` cooldown). |
| `hull_creak_weak_rocking.mp3` | Hull creak, gentle roll | one-shot, ~6.9 s | Mean `-36.9 dB`, peak `-16.2 dB`. Soft breathing creak for calm swells (`~12–25 s` cooldown). |
| `hull_creak_weak_impact.mp3` | Hull creak on a knock | one-shot, ~1.0 s | Mean `-45.5 dB`, peak `-16.1 dB`. Occasional footsteps (~15%, boosted carrying crate) & prop deck landings (`~1.5 s` cooldown). |

## door-hatch/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `door_hinge_creak.mp3` | Cabin door / fore hatch swinging | loop while swinging, ~1.96 s | **Slice 4**: mean `-29.5 dB`. Rate/gain follow swing speed; hatch pitched heavier (~`0.66–1.08x`); door stays crisp at threshold. |
| `door_latch_click.mp3` | Door latch engaging | two one-shots in one ~1.9 s file | **Slice 5**: very hot (peaks clip). `0.29–0.74 s` plays as the unlatch (grab, or pushed open), `0.80–1.30 s` as the latch catching (a hard slam replaces it). Hatch pitched `0.86x`, drawers `1.3x`. |
| `door_slam.mp3` | Cabin door slamming | one-shot, ~0.5 s | **Slice 3**: mean `-13.9 dB`, peak `0.0 dB`. Scales close thud → slam; softer open-stop bang; unmuffled threshold. |
| `hatch_slam.mp3` | Fore hatch slamming | one-shot, ~0.5 s | **Slice 3**: mean `-25.3 dB`, peak `-9.1 dB`. Pitched `0.90x`; layers subtle hull knock on hard closes. |

## player/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `footstep_metal_01..03.mp3` | Footsteps on metal | one-shot variants | Unused, so not in the build: nothing you can walk on is metal yet. A metal floor also needs footsteps to read the material label of the floor underfoot (they always play wood now), and dragging sounds follow the object, not the floor. |
| `footsteps_metal_loud_echo_01..03.mp3` | Footsteps, loud echoing metal | one-shot variants | Interior / hold surfaces later. |
| `footsteps_wood_01..03.mp3` | Footsteps on wood | one-shot variants | **Slice 5**: the deck and cabin, which are both wooden planks. One per footfall while walking, louder with pace, heavier carrying weight. `0.14–0.22 s` of leading silence, skipped at load. |
| `cloth_rustle_01.mp3` | Clothing movement | one-shot | **Slice 5**: when a tool goes into or comes out of a pocket (out pitched higher), and on sitting down and standing up; sitting down also plays the hull's deck knock, pitched up, for the chair's wood. Keep quiet. |
| `page_turn_01..03.mp3` | A page of the notebook | one-shot variants, 0.6-0.75 s | `playerSounds.js`, `playBookSound()`: turned, falling back (softer), and slower as the book opens. Shut, it thumps like a dropped one (`notifyBookShut`). Cut from freesound.org 513779 (CC0), at 0.10, 4.50 and 8.35 s. |
| `pen_writing.mp3` | The pen on the page | loop, 6 s | `continuous.js`, voice `write`: louder the faster the finger draws. Cut from freesound.org 337087 (CC0), from 0.6 s. |

## props/

The `dragging_*` files are **scrapes**: single strokes with a quiet start and end.
Never loop one directly (it pulses); `src/audio/dragBed.js` blends each
material's three into a steady **drag bed** (terms in `CONTEXT.md`).

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `crate_impact_01..03.mp3` | Wooden crate hitting deck | one-shot variants | **Slice 3**: scaled by impact strength; softened on rope coil; metal accent on hard metal hits. Pitched up for a drawer slamming (`1.4x`) and meeting its open stop (`1.7x`, soft), and under the notebook's thump (`2x`, soft). |
| `metal_clank_big_01..03.mp3` | Big metal impact (bucket) | one-shot variants | **Slice 3**: medium/hard bucket impacts; paired with wrench/crate on prop hits. |
| `metal_clank_small_01..03.mp3` | Small metal impact | one-shot variants | **Slice 3**: light bucket taps, wrench on metal, the mug and can (lighter, `1.2x`), the lantern (`1.02x`) and its hook (`_01` trimmed `0.35x` to match `_02`/`_03`). |
| `wrench_drop_01..03.mp3` | Wrench dropped | one-shot variants | **Slice 3**: wood/deck drops (softened on rope coil). |
| `dragging_metal_01..03.mp3` | Metal prop scraping deck | scrapes, ~1.5-1.9 s | **Slice 4**: bucket slide/skid; blended into one steady drag bed at load; gain (and slightly rate) follow tangent speed. |
| `dragging_wood_01..03.mp3` | Wooden prop scraping deck | scrapes, ~0.9-1.1 s | **Slice 4**: crate drag, and drawers sliding (`1.25x`, lows cut); blended into one steady drag bed at load; gain (and slightly rate) follow tangent speed. |
| `dragging_small_01..03.mp3` | Small/light prop scraping | scrapes, ~0.6-0.9 s | **Slice 4** (renamed from `dragging_soft_*`): wrench, tins and the notebook on all surfaces; blended into a drag bed like the others. |
| `dragging_fabric_01..03.mp3` | Anything sliding on bedding | scrapes, ~0.75-0.9 s | Fabric rubs; blended into a drag bed that replaces the prop's own scrape or roll on the bunk or the pillow, and is the only sliding sound of the pillow and the figure. |
| `bedding_thump_01..03.mp3` | Anything landing on bedding | one-shot variants, 0.4 s | **Thump** on the bunk mattress or the pillow, and the pillow or a limb of the figure landing on anything (`0.6x`); mids boosted for phone speakers; heavier props play lower and louder. The notebook landing on anything (`1.35x`). |
| `lighter_click_01..03.mp3` | Flip lighter's lid and wheel | one-shot variants, 0.1 s | The lighter opening, striking and shutting, its only sound (`impacts.js`, `notifyLighterClick`). At `0.72x`, the compass's lid (`notifyCompassLid`). Cut from freesound.org 850369 (CC0), at 0.51, 2.85 and 5.17 s. Knocked, the lighter uses the small metal clanks at `1.34x`. |
| `glass_tink_01..03.mp3` | Oil bottle on anything | one-shot variants, 0.4 s | `impacts.js`; also softly as it rolls (`notifyGlassRoll`). Cut from freesound.org 272216 (CC0), at 9.06, 10.79 and 13.22 s. |
| `window_tink_01..03.mp3` | Something hard on a porthole or the door's pane | one-shot variants, 0.4 s | On top of what hit it, pitched down the bigger it is (`WINDOW_HIT`). Cut from freesound.org 545567 (CC0), at 0.74, 5.22 and 14.62 s. |
| `glass_rolling.mp3` | Oil bottle rolling | loop, 4 s | `continuous.js`. The low body (220 to 1500 Hz) of freesound.org 789462 (CC0), blended into a steady bed. |
| `oil_pouring.mp3` | Oil bottle filling the lantern | loop, 12 s | `continuous.js`, very quiet. From freesound.org 272216 (CC0): 0.8 s pieces of 0.8 to 7.4 s, evened out, overlapped in random order so no phrase repeats, low-passed at 3.5 kHz. Its ends blend over 0.6 s. |
| `metal_rolling.mp3` | Bucket rolling on rim | loop, ~2.46 s | **Slice 4**: mean `-44.0 dB`. Tipped bucket rolling, and the can at `1.6x`; blends with `dragging_metal` when skidding. |

## water/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `splash_small_01.mp3` | Small item enters water | one-shot | **Slice 3**: wrench overboard entry, muffled from shut cabin. |
| `splash_big_01..02.mp3` | Big item enters water | one-shot variants | **Slice 3**: crate (`1.0x`) & bucket (`0.8x`, `1.10x` rate), muffled from shut cabin. |
| `plop_01.mp3` | Small plop | one-shot | Fishing bobber later. |

## Implementation order (agreed 2026-12-23)

1. Ambience bed (foundation: audio unlock on first tap, mixer, inlining, spatial surroundings, cabin/door muffling) — **implemented**.
2. Roll-reactive layer (creaks, lap swell/dip pan, occasional footsteps & prop deck-impact knocks) — **implemented**.
3. Impacts by material and strength (surface-aware & prop-paired impacts, held bumps, door/hatch slams, water splashes, cross-door muffling) — **implemented**.
4. Continuous voices (crate/bucket/wrench drag beds; pre-baked seamless loops: tipped bucket roll/skid blend, door & hatch hinge creaks) — **implemented**.
5. Player and gestures (footsteps, pocket rustles, latch) — **implemented**.

Phone test between slices. Retro feel comes from a gentle lowpass on the
master bus in code (`~6.5 kHz`), not baked-in bit-crush.
