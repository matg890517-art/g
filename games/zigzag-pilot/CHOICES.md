# Zigzag Pilot — choices made in the build (v1.0.0, patch notes for 1.0.1 at the end)

The requirements doc is the source of truth. Its proposed choices C1–C12 are built exactly as written. Below is everything the doc did not decide, or where the build had to pick between two readings. Each item can be changed; tell us which.

## Needs the owner's answer

1. **Test case 18 conflicts with the doc's own formula.** The case says that after a 40% best is paid, a clear "pays the remaining 80". By the Economy formula, a 40% best on level 5 has already paid floor(40 × 120 / 100) = **48**, so the clear pays **72**. The build follows the formula. The test asserts 72, never 120 again, and a total of exactly 120 per level. If 80 is wanted, the formula has to change instead (for example, paying 1 coin per whole %).
2. **Practice attempts.** "Attempts left: 3" counts the current try. A crash with 1 left ends Practice, which matches test 21. The doc's sentence "at 0 attempts, the next crash ends Practice" is read the same way.
3. **Practice out of attempts** goes back to Classic on the same level, from the start and waiting for a press, with the message "No practice attempts left". It does not open Practice Complete, the Classic best is unchanged, and no coins are paid.

## Physics and levels

4. **Hitbox:** a diamond with radius 0.25 tiles at the ship's centre, inside the body. The ship is drawn 1.5 tiles long. Outside the level rows, above and below, counts as solid.
5. **Ramps, in detail.** A ship flying straight at a ramp through the air (perpendicular to it) crashes: tests 10 and 8 for walls. A ship that is already on a surface rides the ramp instead. That covers sliding along a floor into a rising ramp, riding a ramp and then flipping the input, and flying parallel and touching. Flat floors and ceilings are always slid on (tests 4 and 5).
6. **Levels** are original, from our path-first generator (`tools/gen-levels.ts`). Each has a reference path that the tests replay through the real physics. Lengths run from 48 tiles (Level 1, about 8 s) to 180 tiles (Level 18, about 30 s). Corridor clearance goes from about 2.2–3 tiles (Level 1) down to about 0.6–0.95 (Level 18). Level names such as "First Flight" are stored in the JSON but not shown, because there is no design for them.
7. **Endless:** a new random world every run. The first 40 m are open and hazard-free. Thorn wheels appear from 150 m, gears from 300 m, floating blocks from 600 m and wall spikes from 900 m. It reaches full difficulty at 2,400 m.
8. **Endless coins:** floor(new best / 10) − floor(old best / 10). That gives 24 for 1,000 → 1,240 m, as in test 27, and never pays the same 10 m twice.

## Flow and controls

9. **After a Practice respawn or "Return to checkpoint"** the ship waits for the next press, the same as at the start and after Resume (C9).
10. **Checkpoint** is refused within 0.2 tiles of a hazard, with the message "Can't place a checkpoint here".
11. **The Pause → Practice button** is greyed out in Endless and in Practice. Practice is only for a Classic level.
12. **Wait cues:** "Hold to go up" on Classic Level 1 (C8), "Hold to start" on other runs, and "Hold to continue" after Resume or a respawn.
13. **Level Complete → Next** on a level that was already cleared goes to the next level. After Level 18 it goes to Select Level.
14. **Shop:** both orientations use the same card button: ✓ Equipped / Equip / coin + price / coin + price + 🔒 Locked. Tapping the price buys at once, with no confirm step, and does not equip (C11). The portrait design's "Equip" on unowned ships is not used, because the doc says no Equip on a ship that isn't owned or affordable.
15. **Extras:** Esc or P pauses. Outside DareHop, a hidden browser tab also pauses.
16. **Camera:**
   - Landscape: 100 px per tile, ship 30% from the left.
   - Portrait: zoom 0.85 (about 1.6 s of look-ahead), ship 25% from the left, whole level height visible.
   - The ship is never allowed under the HUD.
   - After a crash, the camera slides the wreck beside the popup so the burst stays visible (doc: Crash popup).
17. **Screen size:** the game canvas stretches to the window's shape. Landscape goes from 1920×1080 up to 2592×1080 on wide phones; portrait from 1080×1920 up to 1080×2560. The design layout is centred, the HUD is anchored to the top and the Practice buttons to the bottom.

## Art and sound (drawn or made by us, in the sheets' style)

18. **Hold and crashed poses:**
   - Hold = the normal ship tilted 45°, as the doc prefers.
   - Crashed = the normal ship tinted red, with the crash burst and sparks.
   - The sheet's separate hold and crashed frames are not used.
19. **Drawn in code**, either because the sheet versions look soft when scaled (the doc asks to fix them) or because the sheets don't have them:
   - floor, ceiling and ramp tiles, pink spikes, the neon edge strips;
   - the How to Play pictures (built from our sprites);
   - the green check circle;
   - the grey unused arrow;
   - the dark "Best" and coin pills;
   - the Home level preview;
   - the Loading bar (the sheets are not loaded yet at that point);
   - confetti bits.
20. **Logo grey fringe:** the half-transparent grey edge pixels are recoloured to the purple glow.
21. **Portrait level cards:** the sheet card is stretched only in its middle, so the corners and the check badge keep their shape and the pill gets longer.
22. **Sounds and music** are synthesised with WebAudio: our own click, crash, place, pop, chime, finish jingle, buy, equip and deny sounds, plus two loops (menu 96 bpm, play 126 bpm). No audio files.

## DareHop

23. **Coins** live in our own save JSON. They are not sent as DareHop `coinsDelta`, because they are an in-game currency and need no DareHop economy grant.
24. **No DareHop rounds** (1.5.0: DareHop dropped rounds and scores; play time comes from gameplayStart/Stop). They never sent a score, because the doc defines none. Analytics events are `run_start`, `run_end`, `level_clear`, `ship_buy`, `ship_equip` and `how_to_play_open`, with the fields listed in the doc.
25. **Slow devices:** if the frame rate drops very low, the game slows down rather than skipping ahead (Phaser's frame-time cap). That way the ship never tunnels through a wall.
26. **Local test switches** (`?autoplay`, `?speed=N`, `window.__zp`) only work on localhost or 127.0.0.1.

---

## 1.0.1: art v2 (visual-only patch)

### Unchanged
Gameplay, rules, physics, collision and hit sizes (`constants.ts`: HIT_R, SPIKE_HIT, WHEEL_HIT_R, GEAR_HIT_R …), the 18 level JSONs, the generator, scoring and coins, the save format, the DareHop SDK integration, audio, and every 1.0.0 test. The 57 tests are untouched and still pass; one new test file (`tests/atlas-frames.test.ts`, 4 tests) checks that every atlas frame the code uses exists. **C1–C12 are still open**; this pack confirms none of them, and no rule changed because of it. The test case 18 question (72 vs 80 coins) is still open too.

### What changed on screen
- **World:** block and ramp tiles are `tile_block` / `tile_rampLR|LL|UL|UR`; neon edges are `edge_straight` / `edge_diag` (ADD) and `edge_faint` / `edge_faint_diag`; spikes use one frame per direction (`spike_up|down|left|right`, never rotated, base-midpoint origins); thorn wheels and gears keep their size and spin, now with `hazard_aura` behind; finish gate `finish_gate` (origin 0.5, 0.963) switches to `finish_gate_lit` and pulses when you cross it.
- **Ship:** swaps frames instead of rotating or tinting: `{id}_slide` (level / sliding), `{id}_hold` (going up), `{id}_dive` (going down), `{id}_crashed`. Same on-screen size (hull 1.5 tiles). The engine glow is `trail_head` at each ship's nozzle offset from the manifest. Menus and the shop still use `{id}_normal`.
- **Effects:** `crash_burst_0..5` plays once at 20 fps, with `particle_streak` and `glow_dot` / `glow_dot_pink` sparks; `checkpoint_place_0..3` (16 fps) on placing a checkpoint and on respawn; `coin_spark_0..3` (16 fps) at the coin pill; `level_burst_0..5` (16 fps) behind Level Cleared, with `level_complete_confetti` and `confetti_rect_*` / `confetti_ribbon_*` bits; the checkpoint flag waves (`checkpoint_flag_wave_0..3`, 9 fps, origin 0.217, 0.961).
- **Trail:** pooled `trail_segment` sprites (ADD) in Play and in the Home preview; the `graphics()` trail is gone (no fallback was needed).
- **Backgrounds:** the playfield has the parallax stack `bg_far` → `starfield_tile_1024` (0.15, tileSprite) → `bg_nebula` (0.1) → `bg_mid` (0.25) → `bg_near` (0.4, bottom-anchored). Only the starfield tile wraps seamlessly; nebula, mid and near showed a hard seam when repeated, so they repeat mirrored (every other copy flipped horizontally, so each join meets its mirror image). That is a transform of the pack art, not a drawing; a seamless version of those three layers in a later pack would remove the mirroring. `bg_mid` and `bg_near` are shown at alpha 0.6 and 0.75 so their pink crystals never read as hazards. Menus use the flat `bg_full` (`bg-*.jpg`). On a slow device (below about 38 fps for 2.5 s) the playfield switches to the flat background, once per session; `?bg=flat` forces it on localhost.
- **UI:** the Loading bar is `loading_bar_track` + `loading_bar_fill` cropped by progress, with `ui_line_cyan` / `ui_line_magenta` beside the tagline; the HUD uses `logo_hud` and `ui_separator_v`; the Practice pills have `hud_pill_practice_ring`; dark pills ("Best 72%", coins earned, toasts) are `dark_pill_gold` / `dark_pill_violet`; Settings rows are `settings_row_panel`; disabled buttons use `button_*_disabled`; round buttons swap to `round_icon_button_*_pressed` and use `round_icon_button_disabled` when unavailable; How to Play shows one pack picture per page (`howto_{1..5}_L|P`) with HOLD / RELEASE drawn in Baloo 2 at the manifest anchors, `page_dot_on` / `page_dot_off`, `icon_next_arrow`, and `icon_back_arrow_dim` / `icon_next_arrow_dim` for the unused arrow; the Home preview is `home_preview_corridor_L|P` with the equipped ship (`_hold` / `_dive`) and a sprite trail flying over it; the new logo is `logo` (clean alpha, no `fix_logo`).
- **Sizing:** v2 pills, bars and ribbons have a wider transparent glow margin than the 1.0.0 cuts. The build writes each frame's visible box to `src/render/solid.json`, and `kit.hslice` sizes those frames by their visible part, so every layout keeps its 1.0.0 proportions. Ship frames are 256 px with a 180 px hull after the build, so menu ships are sized by hull width (`kit.shipImg`).

### Code draws left (all allowed)
- `ui/kit.ts` `dim()` and `scenes/common.ts` darken: full-screen dim rectangles.
- Text (Baloo 2), and invisible hit areas on buttons, cards and toggles.
- `main.ts` creates a `<canvas>` element only to test for WebGL support; it never draws.
- Not drawn, but transforms of pack frames: the mirrored parallax repeats, the Select Level portrait banner ship keeps its small -8° tilt, a locked shop ship keeps its grey tint, the Endless result's infinity icon is tinted cyan, and the wheel and gear sprites rotate.

`makeTextures()` is gone, and no code uses `add.graphics`, `make.graphics`, `generateTexture`, canvas drawing or SVG (checked with grep and by the new test).

### Atlas
4 pages of 2048 px (about 6.7 MB), MaxRects-packed; aliases share one image. Left out because nothing uses them: the `*_spin_*` loops (wheels and gears rotate the base frame at the 1.0.0 speeds), `engine_flame_*` (the flames are baked into slide, hold and dive), `trail_up` / `trail_down` / `trail_zigzag`, `spike_row_3_*`, white confetti, `glow_dot_white`, and the loose How to Play pieces (`hold_cue`, `release_cue`, `ok_badge`, `no_badge`, `dash_arrow`, `howto_frame`, `preview_card_frame`). The game's assets are about 11 MB (up from about 4 MB), mostly the How to Play pictures and the parallax layers.

### Gaps
- `bg_nebula`, `bg_mid` and `bg_near` are not seamless horizontally (see Backgrounds): mirrored repeats are used instead of painting a fix.
- Otherwise none: everything 1.0.0 drew in code has a frame in the pack. `spike_right` is wired but no level has a right-facing spike (the engine has none), so it is never on screen.

---

## 1.0.2: owner feedback (ship too big, too tight, more blocks, UI text)

### Changed
- **Ship size:** `SHIP_SCALE` is now 1.1 tiles (was 1.5); the trail is 0.7 thick (was 0.85) and the engine glow 1.2 (was 1.6). `HIT_R` and every other hit size in `constants.ts` are unchanged, so the ship now looks closer to how big it really is.
- **Room:** `tools/gen-levels.ts` adds +0.55 to `mMin`, +0.65 to `mMax`, +0.3 to `clear` and +2 to `height` for every level (my numbers; the doc gives no corridor sizes). Endless gets the same (+2 height; margins 1.85→1.1 and 2.85→1.65 over 2,400 m; clearance 1.3→0.75; opening 2.9–3.6).
- **More static blocks:** blocks start at level 8 (was 14). Chance and minimum per level: L8 0.12/2, L9 0.14/2, L10 0.16/2, L11 0.18/3, L12 0.2/3, L13 0.22/3, L14 0.28/4, L15 0.3/4, L16 0.32/5, L17 0.34/5, L18 0.36/6. The generator now tries every free height in a column (not one random height), so blocks appear where there is room. Endless: blocks from 250 m (was 600), chance 0.06→0.2. Levels 1–7 keep no blocks; levels 1–3 stay hazard-free.
- **Levels regenerated** (new seeds, see `npm run levels` output). Every level's solution is replayed by `tests/levels.test.ts`; 61/61 tests pass. Saved bests from 1.0.1 still apply by level number, though the layouts changed.
- **UI text:** `kit.hslice` / `kit.nslice` size every frame by its visible box (from `solid.json`) and offset it so the visible box is centred on the layout point; 1.0.1 sized most frames by their full image (glow included), which made the bodies about 15 % smaller than the designs and off-centre, so labels looked misplaced. Text sizes are scaled ×1.08 in landscape and ×1.3 in portrait (`TEXT_SCALE`, `TEXT_SCALE_P`), measured against the designs. Buttons, ribbons, the coin pill, the "Best" pill and the Practice attempts pill fit their labels inside 84–86 % of their width (the label shrinks; the pill grows for "New best"). Home portrait buttons are 430 × 222 (were 419 × 207) and portrait stacked labels are larger.

### Not changed
Rules, physics, scoring, save format, SDK, audio. C1–C12 and the test case 18 coin question are still open.

### Waiting
- Explosion, flame, smoke, debris, shockwave, embers and impact sparks: art request E1–E7 in `Zigzag Pilot effects art request.md`. Owner chose to wait for ChatGPT art rather than code-drawn effects.
- Portrait Shop: the design shows price + "Equip" side by side for unowned ships; ours shows one price button. Not changed in 1.0.2 (layout, not text).

---

## 1.0.3: owner feedback (turn animation, explosion, own blockers, portal)

Owner, Dec 4: "animation is not flexible (when change angle)", "the exploding should be more long and big", "you can create the blockers yourself, neon style, more beautiful than the original images", "remove the portal image ... only create a pure portal that matches the atmosphere".

### My choices
- **Turning:** the hold / dive frames are the slide frame turned 45°, so the ship now always uses `{id}_slide` and rotates. Spring: ω = 24 rad/s, damping 0.62 (settles in about 0.1 s with ~9 % overshoot); stretch up to +10 % length / −16 % width while turning fast. `{id}_hold` / `{id}_dive` stay in the atlas but are no longer shown in play. `{id}_crashed` is still used for the first 90 ms of a crash.
- **Explosion length:** 1.4 s before the result popup (was 0.65 s); Practice respawn after 1.05 s. These are UI delays only; rules, outcomes and saves are settled at the moment of the crash as before.
- **Particle counts:** fire 18 + 3 × 6–7, debris 12, embers 50 + 20, smoke ~16, lingering flame ~23. Halved on a slow device (the same fallback that switches to the flat background).
- **Own art instead of waiting for ChatGPT:** the owner asked me to make the blockers; I made the explosion pieces and the portal the same way so they match. All are drawn by `tools/draw_own_art.py` (shapes, gradients, noise and blurred glows; fixed seeds) into PNGs that are packed into the atlas like the pack art. No code draws at runtime.
- **Blockers:** only floating blocks (open space above and below) use the new art; corridor walls keep `tile_block`. The blocker's rim replaces the edge strips around it. The core pulses (alpha and scale) per block.
- **Portal:** sized to the corridor at the finish column (ring height = 94 % of it). `finish_gate` and `finish_gate_lit` are excluded from the atlas; a test checks that they're gone.

### Bug fixed
Phaser removes a game object from the scene's update list when it is added to a container. Sprites and particle emitters in containers therefore froze: since 1.0.1 the crash burst, checkpoint place, coin spark and level burst showed only their first frame, and the checkpoint flag didn't wave. `Play.keepUpdating()` puts them back.

### Not changed
Rules, physics, hit sizes, levels, scoring, save format, SDK, audio. C1–C12 and the test case 18 coin question are still open.

### How to Play page 5
The pack pictures `howto_5_L` / `howto_5_P` showed the old gate. The build (`build_assets.py`, `patch_howto_gate`) paints the gate out with the picture's own clean background column, puts the gold sparkle back (portrait reuses the landscape sparkle, which overlapped the gate there), and composites the new portal pieces in its place. The other four pages are unchanged.

---

## 1.0.4: owner feedback (card, wreck, UI sizes, live Home preview)

Owner, Dec 4: the level card "still did not fixed"; "after exploding, show the destroyed pilot and burning fire"; "all buttons and components' UI position and size are not good" (crash popup); "the first UI should show real gameplay ... not fixed to game (angle change animation)".

### Cause of the size problem
`solid.json` held each frame's box at alpha > 60, which includes the soft outer glow. The popup frame's border line sits ~18 px inside that box and buttons ~6 px, so everything drew 5–12 % small. Now alpha > 200 (the solid body). Layout numbers (already measured from the designs) are unchanged.

### My choices
- **Level cards:** drawn as a 9-slice at 86 % scale with one plain strip stretched (rows 110–135 above the pill for cleared and locked cards, rows 205–232 below it for the current card), to move the baked-in pill to the design's height. Tick position from the measured green tab (28.5 px in, 23.5 px down in source px). Title 37 px, pill text 31 px (× card scale).
- **Wreck:** stays at the crash point, tinted 0x9a86a8, drops 0.12 tile and tips ±0.35 rad; flames mostly behind the hull, small flickers in front; smoke, embers and a pulsing heat glow. Runs until the scene restarts or Practice respawns. Halved on slow devices.
- **Home preview:** levels 5–12 in a loop (spikes, wheels, gears, blocks), the next one 0.6 s after the portal; camera about 7.5 tiles tall with the ship a third from the left. Drawn into a render texture every frame; the corners are erased round to fit `preview_border`. The pack's `home_preview_corridor_*` pictures are no longer used.
- **Best pill:** "Best" / "New best" in the semibold face at 0.42 × pill height, the value bold at 0.56 ×.

### Not changed
Rules, physics, levels, scoring, save, SDK, audio. Portrait Shop still shows one price button for unowned ships (the design shows price + "Equip").

---

## 1.0.5: portals, result buttons, own neon world

Owner, Dec 4: "game start is portal and end is portal ... the pilot appear with small flash ... end is also disappear with light"; crashed menu buttons' position and size disliked ("think yourself and find best solution", same for the other result popups); "create the blockers and atmosphere yourself instead of assets, neon style".

### My choices
- **Result buttons:** main action full width (696 × 112 landscape, 782 × 140 portrait), two equal secondaries under it (each half minus a 24 / 28 px gap; 96 / 124 tall), icon and label inline everywhere. Endless gets Shop as its second secondary (it had only Retry and Home); Practice Complete gets "Practice again". Popup heights adjusted to fit (Crashed portrait 840, Endless 720 / 830).
- **Portals:** the start portal is centred on the corridor run that holds the start point; both portals are at most 5 tiles tall. Appear: 0.26 s after load, flare + 0.32 s Back.Out pop. Finish: 0.22 s shrink and fade with a flare and ring; the popup now waits 0.56 s (was 0.25 s).
- **Walls:** every non-corridor cell (empty pockets behind bands, 10 rows past the world's top and bottom, the columns before the start and after the finish) is drawn as wall; edges only where a wall faces corridor. Faint edges are gone. Wheels and gears keep the pack art.
- **Background:** `space_far_{L,P}.jpg` static; `space_stars` (×1 and ×1.6), `space_nebula` and `space_dust` (ADD) scroll at 0.06 / 0.28 / 0.14 / 0.5 of the camera. Seamless tiles from periodic noise. Total assets 8.6 MB (was 12.5 MB with the pack layers).

---

## 1.0.6: revive, more levels, start in the portal

Owner, Dec 4: "with coin, user can alive once. next death can be but coin raise"; "make more rounds"; "at start, the pilot should appear at the portal's midpoint".

### My choices
- **Revive price:** 50 coins, doubling per revive in the same run (rules.reviveCost / payRevive). Classic level rewards are 40–720 coins, so a first revive costs about one early level's reward.
- **Revive point** (run.revivePoint): 1.5–6 units behind the crash, in an open run of cells at least 2 tall nearest to the crash height, at the run's middle or 1–1.5 above its floor, no hazard within HIT_R + 0.7 (here and one unit ahead), and one unit of flight both up and down must not crash. Fallback: the start. A test checks this at 20/50/80 % of every level.
- **Settling:** the crash still settles at once (best %, coins for Classic; best distance for Endless), exactly as before; after a revive the next crash or the finish settles again, and the rules only ever pay the newly gained part, so nothing is paid twice.
- **Popup:** Revive is the main button (with a price badge); Retry, Practice / Shop and Home share the row below.
- **Levels 19–36:** names, lengths (150–230 units) and parameters in tools/gen-levels.ts; floating-block minimums 4–9. LEVEL_COUNT 36; save migration pads to 36 (new levels locked).
- **Start:** start pocket ceiling margin 3.2 (was 1.5); the spawn is lifted along a 45° line into the pocket's middle (measured at the spawn column); held0 is false and the first toggle is at the planned start. The start portal is centred on the spawn point.

### Not changed
Physics, scoring formulas, save format version, SDK. The level layouts of 1–18 changed again (start pocket); bests and clears are kept by level number.

---

## 1.0.7: launch countdown, rings and mines, smooth walls

Owner, Dec 4: "automatically launch (before count 3,2,1 start) and in 3 seconds, should survive"; "create more blockers and circles (for example, if the pilot passes a "reverse" circle then press-down and release-up)"; "the floor and ceil are messy"; "the light did not cover all wall".

### My choices
- **Countdown:** Run.autoLaunch ignores presses while waiting; Play counts 3-2-1-GO (0.62 s each, starting 0.6 s after the scene opens or 0.35 s after a respawn) and calls Run.launch(). The input held at GO drives the ship.
- **3-second rule:** the generator keeps hazards out of the first 20 columns after the start (Builder `safe`), and gen-levels only accepts a seed if 720 physics steps with no input and with the button held both survive.
- **Rings:** reverse flips the controls; boost multiplies time by 1.35 (not the step size, so every path stays on the same 0.025 grid and replays stay exact); calm resets speed. A ring triggers when the ship's centre crosses its x within 0.95 of its centre, once per run. The generator only places rings in the middle of a free diagonal (≥ 0.7 from a turn), at least 3 units apart; every reverse ring is followed by its partner 8–14 units later, every boost by a calm 12–18 later, never opened in the last 26 units. The reference solution adds an input flip at each reverse ring, so the replay tests still prove every level and Endless beatable.
- **Mines:** hit radius 0.4, drawn ~1 tile across, placed like wheels (clear of the path).
- **Walls:** surfaces are smoothed (window min/max over ±2 columns) except where the path touches them; walls are a flood fill from the path's corridor, closed 4 columns past the finish.
- **Art:** ring gates, ring pulses, mine and mine pulse are drawn by tools/draw_own_art.py (no outside art).

### Not changed
Physics of flight, scoring, save format version, SDK. All 36 level layouts were regenerated (bests and clears are kept by level number).

---

## 1.0.8: boost speed, How to Play rings

Owner, Dec 5: "upspeed is too fast"; "show all circles in how to play".

### My choices
- **Boost:** BOOST 1.15 (was 1.35). Still time-only, so level paths and replays are unchanged.
- **How to Play page 6:** drawn in code (neon panel like the other pages, the game's own ring art): three columns in landscape, three rows in portrait. Page 4 gets the mine art and "neon mines" in its line. Page dots and arrows follow the page count.

### Not changed
Levels, physics, scoring, save format, SDK.

---

## 1.0.9: steep, bonus, checkpoint and warp rings

Owner, Dec 5: "too complex. only add red, gold and green and warp pair (when movement with warp pair, give the 0.5-1 s time delay). blockers are next step". Read as: from the brainstorm, build Steep (red), Bonus (gold), Checkpoint (green) and the Warp pair; no new blockers yet.

### My choices
- **Steep:** STEEP = 2 (dy per unit forward, ≈ 63°). Paired like reverse rings. The generator plans steep sections with the path (no slides, 8–12 units, entry and exit rings on column centres where the slope changes, never at a turn), so the replay proof still holds. Riding a 45° ramp while steep works as before.
- **Bonus:** 5 coins (BONUS_COINS). Classic remembers paid ring ids per level in the save (`levels[n].bonus`, optional, old saves fine).
- **Checkpoint:** Classic only gives the free continue; spawn at the ring centre if a short flight up and down is safe there, else the nearest safe point (same check as revive). It doesn't count as a revive (the revive price doesn't rise). Practice: passing it sets the practice checkpoint.
- **Warp:** delay = clamp(0.5 + gap/40, 0.5, 1) s (gap 9–17 units → 0.73–0.93 s). Exit ring at height j + 0.25 in its cell (the planned path always sits on quarter heights), so the ship comes out exactly on the path. Toggles inside the skipped stretch are applied at once on exit (parity keeps the input right). No rings inside a skipped stretch; warps at least 30 units apart.
- **Ring art:** steep (red, steep zigzag), bonus (gold, coin with star), checkpoint (green, flag), warp entry (violet spiral), warp exit (violet burst) — own art; the signs tell them apart from Boost (gold »») and Calm (teal =).
- **Levels:** where short zigzags leave too little room, the generator may skip the reverse / boost minimum after 3000 seeds (17, 18, 23, 25–27, 31 have no reverse rings now); levels 33–36 may put rings 0.45 from a turn (else 0.7).

### Not changed
Physics of normal flight, scoring, revive prices, SDK. Blockers: next step.

---

## 1.0.10: different first and second rings of a pair

Owner, Dec 5: "warp pair and other pair should be different between first and second".

### My choices
- New ring kinds `reverseOff` (char `N`, sky blue, ↺) and `steepOff` (char `L`, silver, gentle zigzag); warp exit recoloured cyan (entry stays violet). Boost → Calm already differed.
- "On" rings set the effect, "off" rings clear it (no toggling). The generator writes on/off by order; the shipped levels were converted in place (every 2nd R → N, every 2nd T → L) and the generator reproduces them byte for byte.
- Tests check that every pair in every level and Endless alternates on → off.

### Not changed
Level layouts, physics, scoring, SDK.

---

## 1.1.0: 72 levels, timed rings, big coin, live How to Play, music

Owner, Dec 5: "add more rounds. 36 is not enough" (picked 72, no coin cap); on Reverse / Boost / Steep picked "one ring + timer"; bonus "should be fixed… it seems the game mechanism but it is not… the effect is not enough" (picked "one big coin"); "update the how to play for real game play" (picked live clips); sent the "Jumper 3D" MIDI pack: "choose from these… if there is no fully matching things and original music of you is better, report me".

### My choices
- **Timers as distance:** each effect ends seconds × 6 units after its ring (Reverse 24, Boost 18, Steep 18). Same moment as seconds at normal speed, but exact on the path grid, so the reference input (an extra flip where Reverse ends) still proves every level. Boost's own 3 s pass a little faster in real time (1.15× speed).
- **Steep sections** are planned exactly 18 units long; the slope returns to 45° where the time runs out (no ring). A second ring of the same kind would restart its timer (the generator never places one inside an active effect).
- **Big coin:** same rule as the bonus ring (5 coins; Classic once per coin per level, saved; Endless every coin; Practice none). Own coin art (`coin_big`, spins by squeezing).
- **How to Play clips:** `src/render/demos.ts` builds a small corridor per page and a scripted finger; LivePreview plays them with the real physics. Rings and hazards are placed on/beside the path the script really flies.
- **Levels 37–72:** names and flavours in `tools/gen-levels.ts` (MORE). Zigzag lengths on half units (warp exits need quarter-height paths). After 3000 seeds a level may drop the reverse/boost minimum and one warp (short-zigzag levels).
- **Music:** chose 4 of the 10 tracks; the other six (Sunny Jump, Cloud Hop, Tropical Dash, Candy Run, Sky Slide, Victory Sprint) are bright platformer moods that don't fit a neon space flyer. The pack's tracks are fuller than our old 8-second synth loops, so they replace them. Played note by note through our WebAudio voices (square, saw, lead, pad, bass, organ, keys, bell, synthesised drums) — no samples, no audio files. Assumes the owner has the rights to the pack.

### Not changed
Physics of flight, revive prices, SDK, save format (one optional field per level, as in 1.0.9).

---

## 1.2.0: DareHop Coins and Coin packs, cover image, test tools

Owner, Dec 6: "update 2 things: * the connection with darehop(coin pack enable) * cover image". Test tools follow the project rule TEST TOOLS.

### My choices
- **Which coins:** signed in with `economy.balance.read` → DareHop Coins; otherwise (guest, no grant, outside DareHop) the save keeps the coins as before. Every coin change goes out with the next save as one `coinsDelta`; the answer's balance is shown. Changes made while a save is on its way are kept on top of that balance.
- **Older saves:** coins already in a save are added to the DareHop Coins once, on the first signed-in start (`coinsMoved` in the save). Without this a returning player would lose them.
- **Coin packs** come only from DareHop (`getPackages`), so prices are set in the console. Up to four shown, one per row, in the console's order. Bought Coins show at once; coins earned but not saved yet are kept.
- **Errors:** every SDK error has its own sentence; the slow (10 s), connection and unknown errors get a Retry button; "pack not found" reloads the list. Nothing is cached between openings (the Stretchbug 1.3.8 lesson).
- **Entry points:** a small + on the coin counter (Home, Select Level, Shop, in levels) and **Get Coins** in place of Revive when the revive costs more than the player has. No other prompts to buy.
- **Cover:** 1200 × 1200 JPEG composed by `tools/make_cover.py` from the game's own atlas, logo and backdrop. Square for the portal tile; the subject is inside y 262–938 so the 16:9 crop behind the player keeps it. Also put in the zip root, so DareHop has it even if none is uploaded.
- **Test tools are off when** the SDK is present and its environment is not `preview` or `test` (also when the SDK's handshake fails). DareHop's preview keeps them, so the owner can test there. `setCoins` refuses to touch DareHop Coins outside local test mode, and `resetSave` keeps them.
- **TEST MODE** lasts until a reload (not saved), so a test session can't leak into normal play.
- **No `?seed`:** the levels are fixed files and Endless starts the same way each run.

### Not changed
Levels, physics, revive prices, coin rewards, ship prices, save format (one optional field).

---

## 1.3.0: DareHop ads

Owner, Dec 15: ads in every game (a break ad, a rewarded ad for help, a Coin ad).

### My choices
- **Break ad minimum:** a cleared level, or at least 15 s flown in the run (all its lives together). Levels last 10 to 42 s and most crashes come in the first seconds; an ad there would break the quick Retry. DareHop also keeps 2 minutes between break ads.
- **Not from:** Restart in Pause, Home, Shop, the crash window's Practice button, or the automatic return to Classic after the third Practice crash.
- **Ad revive:** beside the Coin revive, also when the player has too few coins (then next to Get Coins). With a free checkpoint continue waiting, only that one is offered.
- **Coin ad 150:** coins are worth less here than in our other games (a level pays 40 to 1,460). 150 is one clear of level 6 or 7, or the first revive of three runs.

### Not changed
Physics, revive and ship prices, coin rewards. The save has three optional new fields.

---

## 1.4.0: Log in, pause and mute

Owner, Dec 16: guests should be able to log in from the game; also check pause and mute.

### My choices
- **Where:** only in the Coins window, where a guest used to read "Sign in to DareHop to buy Coin packs". The button is purple, so the ad's cyan button stays the main one. Nothing asks for a login during play.
- **Which coins are guest coins:** a save with `coinsMoved` holds only a copy of the DareHop balance, so its coins are never added. Without that mark (a guest's save, or one from before 1.2) they were earned in the save and are added once.
- **Save id:** every write has an `id`, so the game can tell that a write arrived although its answer got lost.
- **After DareHop's pause** the Pause window stays until the player taps Resume, as before (C9): a one-button flyer must not start by itself.

### Not changed
Physics, levels, prices, rewards. The save has one optional new field (`id`).

## 1.6.0: login and ad rules (owner, 2026-12-19/20)

- **No Log in button** in the game (the DareHop site bar has one). A guest who opens the Coins window sees "Log in to use Coins" and Log in in place of the packs; it saves first, then opens DareHop's login; cancelled closes the window.
- **Ad revive only by ad:** when it is offered, the crash popup shows it alone, with no Coin price next to it. Later revives (and runs where no ad is offered) cost Coins as before.
- **2 minutes between reward ads**, one wait for the ad revive and the Coin ad, started only by an ad watched to the end; the button shows "Next ad in m:ss". The Coin ad keeps its 10 minutes and 5 a day.

**1.6.1 (owner, 2026-12-23):** no wait between reward ads any more. This replaces the 2-minute wait described above; Coin ads keep 5 a day and 10 minutes apart.
