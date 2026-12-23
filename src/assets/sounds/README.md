# Sounds

All files are mono OGG, cut and chosen by Cholo (2026-12-23). Total ~2.5 MB.
Import them from here so Vite inlines them into the single-file build.
Agents cannot hear these files: this table is the description of each one.
Numbered files (`_01`, `_02`, `_03`) are variants of the same event: pick
randomly, never the same variant twice in a row, vary pitch/volume slightly.

## ambience/ — loops, slice 1 (main ambience)

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `ambience_main_loop.ogg` | Harbour ambience bed | loop, ~65 s | The main bed. Start quiet under everything. |
| `ambience_engine_loop.ogg` | Engine/idling machinery bed | loop, ~73 s | Layer under main bed at low volume. |
| `water_lap_loop.ogg` | Water lapping against hull | loop, ~134 s | Positional: louder near the rail / leaning over. |

## boat/ — roll-reactive

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `hull_creak_strong_rocking.ogg` | Hull creak, strong roll | one-shot, ~2.2 s | Trigger near roll extremes when roll rate is high. |
| `hull_creak_weak_rocking.ogg` | Hull creak, gentle roll | one-shot, ~6.9 s | Long soft creak for calm rocking. |
| `hull_creak_weak_impact.ogg` | Hull creak on a knock | one-shot, ~1.0 s | Something bumps the boat / hard landing on deck. |

## door-hatch/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `door_hinge_creak.ogg` | Cabin door swinging | loop while swinging, ~1.9 s | Playback rate/volume follow swing speed; silent when still. |
| `door_latch_click.ogg` | Door latch engaging | one-shot, ~1.9 s | Auto-latch near shut; also unlatch on grab. |
| `door_slam.ogg` | Cabin door slamming | one-shot, ~0.5 s | Fast close impact. |
| `hatch_slam.ogg` | Fore hatch slamming | one-shot, ~0.5 s | Heavier than door; pitch down further if needed. |

## player/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `footstep_metal_01..03.ogg` | Footsteps on metal deck | one-shot variants | Normal deck surface. |
| `footsteps_metal_loud_echo_01..03.ogg` | Footsteps, loud echoing metal | one-shot variants | Interior / hold surfaces later. |
| `footsteps_wood_01..03.ogg` | Footsteps on wood | one-shot variants | Wooden surfaces. |
| `cloth_rustle_01.ogg` | Clothing movement | one-shot | Pocket in/out, grabbing, turning. Keep quiet. |

## props/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `crate_impact_01..03.ogg` | Wooden crate hitting deck | one-shot variants | Scale volume by impact strength. |
| `metal_clank_big_01..03.ogg` | Big metal impact (bucket) | one-shot variants | Hard bucket impacts. |
| `metal_clank_small_01..03.ogg` | Small metal impact | one-shot variants | Light taps, wrench on metal. |
| `wrench_drop_01..03.ogg` | Wrench dropped | one-shot variants | |
| `dragging_metal_01..03.ogg` | Metal prop scraping deck | loop variants, ~1.5-1.9 s | One voice per prop; volume/rate follow slide speed. |
| `dragging_wood_01..03.ogg` | Wooden prop scraping deck | loop variants, ~0.9-1.1 s | Crate drag. |
| `dragging_soft_01..03.ogg` | Soft prop scraping | loop variants, ~0.5-0.9 s | Rope coil and similar. |
| `metal_rolling.ogg` | Bucket rolling on rim | loop, ~2.4 s | Uneven rim clank; rate follows roll speed. |

## water/

| File | Event | Type | Notes |
| --- | --- | --- | --- |
| `splash_small_01.ogg` | Small item enters water | one-shot | Wrench-sized. |
| `splash_big_01..02.ogg` | Big item enters water | one-shot variants | Crate/bucket-sized; pair with splash sprite. |
| `plop_01.ogg` | Small plop | one-shot | Fishing bobber later. |

## Implementation order (agreed 2026-12-23)

1. Ambience bed (foundation: audio unlock on first tap, mixer, inlining).
2. Roll-reactive layer (creaks, lap volume).
3. Impacts by material and strength.
4. Continuous voices (drag, roll, hinge).
5. Player and gestures (footsteps, cloth, latch, slam, splash).

Phone test between slices. Retro feel comes from a gentle lowpass on the
master bus in code, not baked-in bit-crush.
