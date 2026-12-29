# Voxel Volley (Tank Fury lane, session 1) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/voxel-volley-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/voxel-volley-chatgpt-prompts.md, claude/tank-fury-reference-analysis.md. Requirements: https://claude.ai/artifact/SCsuqnmwo5GjRSzdUyBW7i

Our own 3D voxel tank duel. Three.js + TypeScript + Vite. 25 missions in 7 worlds, bosses at 5, 10, 15, 20 and 25, 2 special shells (Rocket, Cluster), wind from mission 6, daily chest. Still to come from the requirements: Mega bomb, seeded endless mode. Test site: https://matg890517-art.github.io/g/play.html?g=voxel-volley

**Owner rule (7 Dec): Roblox-style — everything except the UI is 3D.** No 2D sprites in the world (effects, aim line, markers). UI follows the design images in `art/store` (4-home, 5-hud-option-a, 6-hangar, 6-victory). The tank follows the owner's voxel tank reference image.

## 0.29.0 — 28 Dec 2026 (Versus screens and practice duel)
- Screens `src/ui/versus.ts` (built only from the game's own art), 3D scene `HomeView` mode "versus", arenas and turn time `src/core/duel.ts`, flow in `src/app.ts`.
- Placeholders until online is built: Quick Match and Join (a toast), the sample room (`sampleRoom`), `previewRoom` / `previewDuel` (design pictures). **Not ready to upload to DareHop.**
- Next: a battle seen from the right-hand tank, the room host decides hits, DareHop rooms (SDK 1.4, grant `rooms.use`); then 2 against 2. In landscape the turn clock covers the far tank while the rival aims.

## 0.28.1 — 21 Dec 2026 (owner's ad rule)
- Coin ad gives 25 Coins (was 50), so 5 a day (125) stays below the smallest pack (150); owner's ad rule of 2026-12-21.
- Checks: tests, build and DareHop's 6 checks passed.

## 0.28.0 — 20 Dec 2026 (login only from the Coin counter, ad limit)
- Login only from the Coin counter: a guest's Coins popup shows "Log in to use Coins" and Log in in place of the packs; cancelled closes it (`loginOffer`, `logIn` in `src/app.ts`).
- Tank down: the ad repair stands alone (no Coin price next to it). 2 minutes between reward ads after an ad watched to the end (`src/core/adWait.ts`), "Next ad in m:ss" on the repair and Coin ad buttons.
- Checks: `pnpm test` 171 (+26 balance, skipped), build ok. Not seen in a browser.

## 0.27.0 — 18 Dec 2026 (SDK: no rounds or scores)
- SDK: no rounds or scores; play time from gameplayStart/Stop. `roundStart/roundEnd` are gone from `src/platform/darehop.ts` and `src/app.ts`; `src/platform/darehop-sdk.d.ts` is the new one. Play time runs only while a battle runs, as before; a test in `tests/host.test.ts` checks start, pause, resume and the result, and that `game.start/end` are never called.

## 0.26.0 — 16 Dec 2026 (login button; pause and mute checked)
- Guests can log in from the Coins popup (SDK 1.3). Guest Coins go to the DareHop balance once (`takeGuestCoins` in `src/platform/saveStore.ts`).
- DareHop's pause, resume and mute are tested with a fake DareHop (`tests/host.test.ts`); faults fixed are in CHANGELOG. `__tank.status` shows the state.
- Not seen in a browser yet: the popup at 360×640 and 740×360, the login itself, and the sound by ear.

## 0.25.2 — 15 Dec 2026 (smaller menus; owner: start, Coins and level map buttons and text too big)

- Own units in `src/ui/styles.css`: `--s-menu` (Home, Missions, Hangar top bar), `--u-card` (mission cards), `--pu-coins` (Coins popup), with px floors for phones. 0.25.2: seen in a browser at 1280×800, 390×844 and 844×390; centred mission rows, plus button and scrollbars fixed.

## 0.25.0 — 15 Dec 2026 (Coin ad; owner: "50 coin", daily 5 or 10, 10-minute wait)
- "Watch ad · +25" in the Coins popup: 5 a day, 10 minutes apart, for an ad watched to the end. Numbers: `COIN_AD_COINS`, `COIN_AD_PER_DAY`, `COIN_AD_WAIT_MS` in `src/core/economy.ts`. Hidden where DareHop shows no ads. Separate from the ad repair.
- The limit is in the save and uses the device clock: a clock set back gives nothing, one set forward can cheat it; so can a guest who clears the browser data.
- Open: 5 or 10 a day, after the owner's playtest. Not checked in a browser.

## 0.24.0 — 15 Dec 2026 (DareHop ads, SDK 1.2)
- Rewarded: "Watch ad · repair" in the Tank down popup, after the free repair, once per battle (`repairOffer` in `src/core/economy.ts`, `adRepair` in `src/app.ts`). Only for an ad watched to the end; the Coin price is unchanged. Hidden where DareHop shows no ads.
- Break: `nextBattle` asks for one on Next mission / Play again / Retry, only after a battle of 3+ shots. Not on Restart from Pause, Skip, Missions or `?autoplay`. DareHop paces it.
- `tools/darehop-sdk.js` is the repo's SDK 1.2 file. Analytics `ad_reward`, `ad_break`.
- Fixes: Esc or P in the Tank down popup could close it with no way to go on; a DareHop pause there counted as play afterwards.
- Not checked in a browser: owner playtest (test portal: Settings → Test ads).

## 0.23.0 — 9 Dec 2026 (owner: logo starburst over the corner buttons; "each part should rotate other direction when tank rotate"; "more strong block"; coin shop "so poor UI"; "all buttons and icons are too big … but fire button is not")
- Walls: `Terrain.wallHp` = tier + 1 (2 / 3 / 4 hits). Balance: m10 75%, m20 85% after boss HP 140→128 and 160→138; m25 65%.
- Tracks: `animate(dt, speed, turn)` runs left / right tracks and wheels separately; Home stand passes its yaw rate.
- UI: `--ui-scale: 0.8` on `--s` / `--u` / `--pu`; `.firebtn` uses `--s0`. `.topbar` z-index above the Home logo; logo 38 units. Coin shop: `.packs` grid, cards with coin, amount, name, full-width price. Not checked in a browser.

## 0.22.0 — 8 Dec 2026 (owner, on a battle screenshot: "perfect shot button's height should be same as the other buttons", "wind should be simply icon and number, no back", "change camera's position and rotation … 20 or 15 angle")
- Perfect Shot: `wbtn` square blue, same size as Rocket / Cluster; landscape over the left of FIRE as before, portrait in row 1 over Cluster.
- Wind: `.wind-ind` arrow + number with the text outline, no pill (`pill_blue` sprite dropped).
- Camera: `AIM_VIEW_DEG` 18 / `AIM_VIEW_DEG_PORTRAIT` 15 in `src/render/battleView.ts`; aim camera further right and looking across the road at that angle, shell-follow camera offset to the same side. Not checked in a browser.

## 0.21.0 — 8 Dec 2026 (owner: "change start title from svg to real image", "update the block's quality as rounds pass — reference the original game")
- Logo: `art/branding/logo.png` (painted, from voxel-volley-production-assets) replaces the v3 SVG render; `tools/import-ui-png.mjs` crops it in; Home logo a bit narrower (42 / 72 units) for its taller shape.
- Wall quality (`wallTierFor` in `src/core/missions.ts`, `Terrain.whp`): brick 1 hit (1–5), stone 2 (6–15), reinforced 3 with steel bands (16–25). `carve(…, power)`: shell / cluster 1, Rocket and crate / barrel 2, +1 in the crater's inner half. The reference only made its city walls take 2 hits; ours climbs with progress. Cracked cells darken.
- Mission tips removed everywhere (owner: "remove every tip"): no start tip in battle, no `tip` field in missions.
- 116 tests; balance in range (final boss 65%). Not looked at in a browser.

## 0.20.0 — 8 Dec 2026 (tank damage, shots, icons; owner: "tank's block also get damage, : black. broken effect", "when tank destroyed, all block will exploding", "when under 30-50%, flame appear", "after repair, the block is blank", "hint's word is not matching gaming … correct shot", "the ball is not good", "use the default's package's icon, not svg … or give me the svgs", "when game start, the text … hide the way of ball and target")
- Damage (`src/render/tankModel.ts` `damage()` / `explode()`): `damage` events carry the hit point and tank id; blocks near the hit are scorched black (some dull ember-brown) and up to 28 surface blocks per hit break off as debris (max 260 per tank; barrel only scorches). Smoke from the newest hits under 50% health, flames too under 30% (`Effects.smoke` / `flame`). Destroyed: the tank is hidden and all its blocks (2×2×2 lumps, plus track shoes and wheels) fly out, bounce and lie 3.5–6 s (half in low-power mode); lit effect pool 720 → 1100. A repaired tank is rebuilt clean (fixes the dark "blank" tank after repair).
- Shots (`src/render/shellModel.ts`): block shell with tracer and block rocket with fins and flame, rolling in flight; trails every 0.03 s (tracer sparks + thin smoke; rocket fire + thick smoke).
- Hint button is now "Perfect Shot" (two lines on the button in both layouts); texts and docs updated.
- Start tip: landscape low-centre above the controls, portrait mid-right; hidden at the first battlefield touch in aim or after 9 s. Checked in the browser at 800×600 and 375×812.
- Icons: armor, coin, firepower, fuel, star_gold, wrench from the owner's default package PNGs (`art/icons-png/`), star_empty made from star_gold; the other 19 icons stay v3 SVG renders. `tools/import-ui-png.mjs` uses any PNG in `art/icons-png/` in place of the SVG of the same name. The 19 SVGs went to the owner as `voxel-volley-icon-svgs.zip` to make PNGs from.
- 2 new rules tests (hit point and id on damage / destroyed events): 113.

## 0.19.0 — 8 Dec 2026 (world, tanks and blasts; owner: "background and atmosphere are not enough, look at the default game … update atmosphere and tank models (modeling and animation, keep roblox) and small bug: the block's quality is too bad, one shot and block")
- Blocks: ground on the same 0.5-unit grid as walls (was 1 unit), so craters are round bowls in half-unit steps. Removed cells are logged by `Terrain.carve` and fly as chunks in their own colours (up to 70 per blast), bounce on the ground and settle; scorch darkens the crater rim. Road and walls are one face mesh (only visible faces, corner shading, bevelled block texture) in 8-unit slices; a blast redraws only its slices (about 7 ms for a rocket on desktop).
- Atmosphere: `src/render/world.ts` — sky dome (fog colour at the horizon → skyMid → skyTop), 20 voxel clouds drifting, landscape heightmap per world (`land` in the palette: hills / mesas / peaks, lakes), sea per world (`seaKind`: water with low-poly waves, ice, lava, glowing liquid, sand flat), ring of stepped mountains, block scenery and tufts. Fog 70–280. Battle scene about 150k triangles and 60 draw calls.
- Tank (`src/render/tankModel.ts`): 0.13-unit cells (was 0.26), hull with glacis, clipped corners, fender trim, deck vents, exhausts, tool box; faceted turret with cupola, periscope, roof gun, bustle; barrel with sleeve, fume band, muzzle brake. 44-shoe tracks run around the wheels as it drives; wheels and sprockets turn; hull springs pitch and bob on start / stop and rock back on firing; antenna whips; dust behind the tracks and exhaust puffs. The Hangar / home tank crawls its tracks on the stand.
- Aim camera looks a little higher so more of the world shows. 4 new terrain tests (111).

## 0.18.0 — 8 Dec 2026 (UI to the 4 design images, PNG sprites; owner: "update UI that make same as this designs. current there is too many svgs in game")
- HUD follows `5-hud-option-a` (landscape and portrait): green / red health cards (the wide button art), yellow-rim Mission and Angle pills, blue-rim Wind pill with a green arrow, fuel can + level-segment bar, Hint blue pill button, Rocket yellow, Cluster purple (bomblets icon), wide orange FIRE under them. Home: bigger logo, camera closer to the island. Hangar: navy frame around the cream list, bigger rows in portrait. Victory: wider popup, big first button.
- No SVG ships: `tools/import-ui-png.mjs` renders the 66 PNGs the game uses from the v3 art (104 SVGs before). Pressed buttons are a CSS darken + sink instead of separate pressed art. `tools/import-ui-v3.py` removed (Python/PIL not needed any more). `@resvg/resvg-js` added as a dev tool. 107 tests.

## 0.17.0 — 8 Dec 2026 (UI back on the v3 set; owner: "use voxel-volley-0.15.0-asset-pack (2) to update the all asset")
- The owner's 0.15.0 asset pack was built from the 0.15.0 source zip: its UI art, store images, fonts and source copies are byte-for-byte the repo's. Owner chose it over the production set, so `src/assets/ui`, `src/app.ts`, `src/ui/kit.ts`, `src/ui/styles.css` and `tools/import-ui-v3.py` are restored exactly as in 0.15.0; `art/production/` and `tools/import-ui-production.mjs` removed (in git history at 0.16.0).
- Added from the pack, for later, not used by the game: `art/hires-png/` (4× PNGs), `art/3d/` (57 GLBs exported from the game's own voxel code: 8 tanks/targets in every skin, props, effects, ground/walls/scenery for all 7 worlds, model manifest, world palettes), `art/previews/`, `art/asset-pack/`. Chest icon + manifest added to `art/assets-v3`.
- UI art test kept, now for the v3 file names. 106 tests.

## 0.16.0 — 8 Dec 2026 (UI on the production asset set; owner: "update the full project base on the zip")
- `art/production/` = the owner's `voxel-volley-production-assets.zip` (minus 6 design images that are already in `art/store`). `tools/import-ui-production.mjs` rebuilds `src/assets/ui` from it: buttons (rounded / square / wide × 8 colours, normal / hover / pressed / disabled), tabs, pills (mission, wind, angle, fuel, coin, toast), upgrade panel and rows, health cards with portraits, track and fills, level segments, badge, icons, coin and stars (PNG), logo (PNG), tank pictures. Firepower and wind icons, the cream popup and the chest icon are not in the set and stay.
- Health card laid out as the set's README / demo (portrait, name, track, fill inset 3% / 10%). Button padding kept as before, so screens keep their layout; the art's corners are new. Hover art only with a mouse.
- Not used: the 14 GLB models (simple box tanks with fixed colours, no normals; the game's own voxel tanks are more detailed and take skins and damage), the 2D effect and world PNGs (owner rule: world all 3D), the reference composites.
- New test: every UI file the code names exists, and nothing unused is bundled. 107 tests. Not looked at in a browser (owner playtests): check Home, HUD, Hangar and the victory card.

## 0.15.0 — 8 Dec 2026 (missions 11–25, daily chest; owner: "add missions, daily chest")
- 3 new worlds × 5 missions, each ending in a boss: Autumn Woods (11–15), Misty Marsh (16–20), Crystal Peaks (21–25). New layouts with existing rules (high ledges, double and staggered walls, crate chains, walls in front of the player). World names in the Missions list.
- Enemy shell damage: +0.4 per mission up to 10 (unchanged), then +0.2. Balance (`pnpm run balance`, now works on Windows): normal 80–100%, bosses 75–95%, final boss 65%, with Armor/Firepower 1–3 assumed from mission 11.
- Daily chest: 30 · 40 · 50 · 60 · 80 · 100 · 200 Coins for 7 days in a row, missed day starts over, local calendar, clock set back opens nothing. Pops up once per visit on Home; chest button with "!". Icon drawn in code (`tools/make-chest-icon.mjs`). Console `__tank.chestNextDay()`.
- Old saves: 25 slots; a player who beat mission 10 opens 11.
- 103 tests; checks 6/6 (2.62 MB, 115 files). Not looked at in a browser yet (owner playtests).

## 0.14.0 — 7 Dec 2026 (tank rebuilt after the owner's reference image)
- Bevelled voxel cubes: purple tracks with rounded ends, 3 big square grey wheels per side, wide hull with a stepped deck, pink front lamps, stepped turret with a white star each side, thick square barrel. Boss gets skirts and a ram; practice target is voxels too. Colours follow the skins.
- One InstancedMesh per colour per moving part; barrel ends at the core's muzzle point.
- Fixed: a geometry leak per tank (memory now flat over 30 restarts).
- 43/43 tests; checks 6/6 (2.60 MB, 114 files).
- Open: should the default tank be orange like the reference (the enemy is red)?

## 0.13.0 — 7 Dec 2026 (3D effects, UI to the design images)
- 3D effects (`src/render/effects.ts`): voxel fireball, sparks, ground fire ring, debris, smoke cubes, point-light flash; muzzle flash cubes; 3D dashed aim line; 2D effect PNGs dropped.
- UI to the design: white Baloo 2 ExtraBold with thick outline; health cards with portraits; segmented fuel bar; readout pills; Hint/Rocket/Cluster buttons with count badges; bigger Home; Hangar as one panel; Victory card. Aim camera closer, lower, to the tank's right.

## 0.12.0 / 0.11.0 / 0.10.0 — 7 Dec 2026
UI from the owner's v3 asset set (blank art + live text, 9-slice SVGs in `src/ui/kit.ts`); earlier asset set replaced; art pass (covers, icon, dusk canyon, floating island home, lit Hangar platform).

## 0.9.0 — 7 Dec 2026 (v1.0 candidate)
- 10 missions in 4 worlds (Meadow, Canyon, Snowfield, Ember), guard → boss at 5 and 10, destructible voxel ground and walls, crates and fuel barrels with chain blasts, turn-based recharge, wind arrow, stars by health left.
- Help: 1 free hint per battle (whole shot path with wind), 1 free repair (+40%), then Coins doubling; free skip after 5 losses. Hangar: Armor / Firepower / Fuel tank (max 10), 5 skins.
- Test tools `?unlock ?level=N (&boss) ?autoplay ?speed=N ?seed=N ?bg=flat`; console `__tank`.

## Open for the owner
Name "Voxel Volley" OK? Upgrade cap 10 or 5? Default tank colour. Daily chest amounts OK (560 Coins a week)? A chest icon from the art pass to replace the code-drawn one? Next features (suggested 8 Dec): music per world, star rewards, daily quests, Mega bomb, new enemy types, endless Arena, daily challenge, slow-motion final shot. Not uploaded to DareHop yet.

## Shared part
`darehop-3d-starter.zip` (engine, camera rig, DareHop wrapper + save store, Web Audio sfx, test switches, HTML UI kit, sample game, postbuild scan, DareHop's checks.ts) was shared with sessions 2 and 7.
