# Voxel Volley — choices Claude made (not in the requirements doc)

The requirements doc is the Tank Fury study (https://claude.ai/artifact/SCsuqnmwo5GjRSzdUyBW7i) plus the week-1 cut in `claude/15-games-session-starters.md`. Everything below was decided by Claude; the owner can change any of it.

## Name and theme
- **Name: "Voxel Volley"** (working name). Own name, no "Tank Fury". Four own worlds: Meadow, Canyon, Snowfield, Ember (not the reference's desert/ice/tropical/dusk order).
- Enemies are named as computer tanks ("Bot · Scout", "Gate guard", "Boss · Rampart Warden"): no fake players.

## Numbers (all our own, in `src/core/constants.ts`)
- Shell speed 40, gravity 18, elevation 8–50°, turn ±15°, tanks 50–60 units apart.
- Damage: Shell 18 (+0–3), Rocket 32 (+0–4), Cluster 11 + 4 bomblets × 9. Splash = 0.55 × damage × (1 − d / reach) + 1, reach = crater + 1.4.
- Enemy shells 12 (+0–3), bosses 15, both +0.4 per mission number. Enemy health per mission instead of the reference's "damage factor".
- Crates: 34 damage within 8, chain 6.5. Fuel barrels: 30 within 10, chain 8.
- Enemy aim: exact solve + an error that starts at (1 − d) × 7 + 1.2° and shrinks each shot; it grows ×1.5 if you drove more than 3 units since its last shot (moving pays).
- Balance check (`npm run balance`): a simulated player with an 11° first-shot error wins 80–100% of missions; mission 10 (boss) is the hardest.

## Week-1 cut details
- 10 missions, bosses at 5 and 10 (guard first). 2 special shells: **Rocket** (opens at mission 2, every 2nd turn) and **Cluster** (opens at mission 4, every 3rd turn). Missions 11–25 came in 0.15.0 (below); the Mega bomb and the seeded endless mode are still to come.
- Special shells open by reaching missions; they are not sold.
- Wind from mission 6, rolled each player turn, ±4 units/s² along the road, shown as an arrow.
- Walls are 2.5 tall so the enemy's turret peeks over; a red arrow floats over the enemy so it can always be found.
- No knock-back (tanks only sink when the ground under them is blasted away).

## Help and Coins (the week's single help rule)
- One currency: **Coins** (the reference's bolts are dropped; skins cost Coins).
- **Perfect Shot** (called Hint until 0.20.0) = the whole shot path with wind for this turn (yellow dots). 1st per battle free, then 30, doubling.
- **Repair** (the revive) = continue with 40% health. 1st per battle free, then 50, doubling.
- **Skip**: free after 5 losses in a row on a mission, never sold.
- Stars by health left: 3 ★ ≥ 70%, 2 ★ ≥ 40%, 1 ★ any win.
- Upgrades Armor −6%/level, Firepower +8%/level, Fuel +15%/level, max 10, cost 100 + 80 × level. 5 skins.
- Daily chest: added in 0.15.0 (below).

## Controls and camera
- Drag on the battlefield: up/down = angle, left/right = turn; letting go fires only if you dragged at least 10 px (a tap never fires). A FIRE button does the same.
- Keyboard: arrows aim, W/S drive, Space/Enter fire, 1/2/3 shells, H Perfect Shot, P/Esc pause.
- Camera: behind your tank while aiming; chases your shell; a high view from behind you on the enemy's turn; orbit on the result. Portrait uses a wider view and keeps the tank above the buttons.

## Test tools
- Console helper is `window.__tank` (as the requirements doc names it). `unlockAll()` and `goto(n)` open missions for this session only; they never change the save.
- Extra switch `&boss` with `?level=5` or `?level=10` skips the guard.
- `?seed=N` fixes wind and damage rolls (there is no endless layout yet).

## Tech
- Three.js + TypeScript + Vite; HUD and menus are HTML over the canvas. All models are boxes in code; sounds are made with Web Audio; font Baloo 2 (SIL OFL) bundled (latin, 2 weights).
- Saves: one key `save` with `expectedRevision`; Coins as `coinsDelta` when DareHop holds them, otherwise inside the save.
- `cover.png` at the build root is a screenshot of the game with the logo (our own render).

## Art pass (0.10.0, from the owner's ChatGPT art)
- Used as delivered: landscape cover → `cover.png` (scaled to 1280×720) and the store image; round icon → favicon and loading screen. Originals kept in `art/store/`.
- Rebuilt in HTML/CSS from the designs (not pasted as images): home, battle HUD (**option B**, as marked), victory/defeat, Hangar (Upgrades and Skins), and in the same style the Missions grid, Pause, Repair, Coins and Signed-in popups.
- Icons drawn in code to match (`src/ui/icons.ts`): coin, play, list, wrench, brush, sound, pause, home, plus, bulb, rocket, cluster, crosshair, shield, shell, fuel can, star, lock, wind arrow, repair, and a mini tank for the health cards and skins. Review sheet: `art/contact-sheet.png`.
- The logo is live text (Baloo 2) styled like the art, with the drawn tank, dotted arc and burst above it. A transparent PNG of the painted logo would match it exactly (open question).
- 3D tank: white star on both turret sides, orange headlights, grey road wheels, as in the art.
- Canyon world: violet-to-orange dusk sky, stepped rock pillars, green voxel cacti. Menus use the same canyon dusk; Hangar shows the tank on a lit metal platform with a star banner and crates.
- Aim camera sits a little to the tank's right, so the tank is left of centre with the arc and the enemy in view (as in the HUD design).
- Upgrade prices in the Hangar design (800 / 600 / 400) are only placeholders; the game keeps its own prices (100 + 80 × level).

## UI from the asset set (0.11.0, owner: "use this instead of current sets")
- The code-drawn UI of 0.10.0 is replaced by the owner's assets (`art/assets-src`). Used as baked images: FIRE (landscape), pause, drive arrows, sound, Missions and Hangar buttons, Upgrades/Skins tabs, the three upgrade tiles, the three victory buttons, the logo, the front tank and the red tank.
- Built from the blank buttons + icon PNGs + live text: PLAY (live mission name), coin counter (live count), health cards (live name, bar and %), mission and wind pills, fuel (10 segment images), angle readout, Hint / Rocket / Cluster (live badges; the baked Rocket and Cluster have their badges cut off at the edge), FIRE in portrait (the baked one is square), price buttons, Missions cards, popup buttons.
- `tools/make-ui-blanks.py` clears the baked values from 8 cutouts (inpainting, or a top-to-bottom fill on flat panels) and copies the 51 images the game uses. Never hand-edited.
- Not in the set, still drawn in CSS: the cream popup card, the navy panels, the ribbon titles (VICTORY!, PAUSED …), the WIND/BOSS tags. Still drawn in code: lock, wind arrow, muted-sound cross.
- Skin previews tint the green tank image with CSS filters (the 3D Hangar tank shows the real colours).
- Sizes follow the approved screens as shares of the screen (landscape: health card 25%, FIRE 15% of a 16:9 frame; portrait: the reference's grid), with 44 px minimum touch targets.

## UI from the v3 asset set (0.12.0, owner: "update totally with this asset")
- All of 0.11.0's screenshot cutouts are gone. Every control is v3 blank art + live text: buttons (square, wide, compact, CTA, price, tabs; pressed art while held, navy disabled art for locked missions and "Equipped"), panels (coin pill, health cards, pills, cream popup, upgrade panel and rows, victory banner), meters (health and fuel fills sized by value, 10-segment level track), counter badges, and the 28 icons.
- Buttons and panels are 9-slice SVGs (kit.ts), so corners never stretch at any size; SVG masters keep them sharp on every screen.
- Where each piece goes follows the v3 README: Rocket / Cluster = square button + icon + label + separate counter badge; health cards = panel + tank portrait + live name + fill in the track.
- The curved victory banner also titles Paused, Tank down! (tinted blue-grey), Coins and Signed in. The Coins popup gets the close icon.
- 3D: explosion frames 1–4 play as a billboard over each blast (drawn over the ground so the whole burst reads), muzzle flash at each shot, trajectory-dot sprites for the aim line and the last-shot line; voxel debris stays. Canyon and meadow colours sampled from the world art (road light/dark, sandstone wall, rock pillar, cactus, grass); crates use the wood colours with red bands to mark them explosive; shells are gold.
- Not used: the 2D world tiles and the rear/chassis/turret tank sprites (the battle is 3D; their colours were used instead). Skin previews tint the green front tank with CSS filters.

## Owner's rule + polish to the design (0.13.0)
- Owner rule: Voxel Volley is Roblox-style, so **everything except the UI is 3D**. The v3 2D effect art (explosion frames, muzzle flash, trajectory dot) is no longer used. Blasts are a voxel fireball: a white-hot core, rolling fire cubes that cool from yellow to orange to red, sparks, a ring of fire racing along the ground, debris in the ground's colours and grey smoke cubes, plus a short point-light flash. Each fire cube has shaded faces so it reads as a voxel. Muzzle flash = a burst of glowing cubes pushed along the barrel. The aim line = white 3D dashes along the path (yellow with the hint); the last shot = thinner faded dashes.
- UI rebuilt to the design images' measurements (sizes in 1% of a 16:9 / 9:16 frame, as measured on the images): white Baloo 2 ExtraBold with a thick dark outline on every label, as in the art (also on white and yellow buttons). Health cards with a big portrait, a fat bar and the % inside it (the card SVG's track is made thicker by the import script). Segmented green fuel bar. Mission/wind/angle readouts on the navy pill with the light rim. Hint/Rocket/Cluster keep their colours: the yellow badge shows turns to recharge; locked = navy disabled art with a lock; FREE / coin price on a yellow tag.
- Removed clutter the design doesn't have: the "Drag to aim" line under the angle (mission 1's tip says it), the Hangar description lines (the effect now shows in a toast when you buy), the coin breakdown and the "Health left / Shots" line on the victory card.
- Hangar: one cream area with divider lines (as in the design), grey empty level segments. Victory: tank on top in portrait; in landscape the 3D scene shows the tank and the card drops it to fit the height.
- Aim camera closer and lower, off to the tank's right: the tank sits big at the lower left with the enemy and the arc to its right, as in the HUD design.

## Tank after the owner's reference image (0.14.0)
- The 3D tank is rebuilt from bevelled voxel cubes (0.26 units) like the owner's reference: purple tracks with a darker tread row and rounded ends, three big square grey road wheels with dark centres on each side, a wide hull slab over the tracks with a stepped deck, pink lamps at the front corners, a dark recessed belly, a stepped turret (two wide layers + top step) with a white star on each side, a mantlet, and a thick square barrel with a fat muzzle and a dark bore. Boss: armour skirts and a front ram in its trim colour. The practice target is voxels too.
- One InstancedMesh per colour per moving part (body, turret, barrel); cubes hidden on all six sides are skipped. All tanks share one chamfered-cube geometry.
- Colours still come from the skins (Olive default; the orange in the reference is close to the Sunset skin). The barrel ends at the core's muzzle point, so aim and hits are unchanged.


## Missions 11–25 and the daily chest (0.15.0, owner: "add missions, daily chest")
- Three new worlds of five missions, each ending in a boss: **Autumn Woods** (11–15, Timber Tyrant), **Misty Marsh** (16–20, Bog Juggernaut), **Crystal Peaks** (21–25, Prism Overlord). Own names, layouts and colours; the scenery reuses the existing trees / stumps / pillars builders (crystal pillars glow, no cacti outside the Canyon). Missions list shows each world's name above its cards; world button colours red, yellow and white.
- New layout ideas, no new rules: enemies on high ledges (12, 19, 21), two walls in a row (14, 24), staggered walls (17), crate rows that chain (19, 23), and walls in front of the *player* that catch low enemy shells (18, 20, 23, 25).
- Enemy health 82 → 105 on normal missions; bosses 150 / 160 / 175 (guards 40–45). Enemy aim difficulty 0.42 → 0.51.
- Enemy shell damage keeps +0.4 per mission up to 10, then +0.2 per mission (mission 25: +6.6 instead of +9.6), so late missions stay winnable for a player with a few upgrades.
- Balance target (`pnpm run balance`, aim error 11°): from mission 11 the simulated player has Armor and Firepower 1 / 2 / 3 (a careful guess of what a typical player has bought). Normal missions 80–100%, bosses 75–95%, final boss 65%.
- Saves: a player who beat mission 10 in 0.14 (the old last mission) opens mission 11 on the next load; older saves get 25 slots. Same save version (v: 1).
- **Daily chest**: 30 · 40 · 50 · 60 · 80 · 100 · 200 Coins for days 1–7 in a row (560 a week, about 6 wins), then the row starts again; a missed day starts over at day 1. Days follow the player's local calendar; a clock set back never opens a second chest. Coins go through the save like win Coins (`coinsDelta` on DareHop). It pops up once per visit on the home screen when ready, and the chest button (top right, next to sound) shows a "!" until opened. Analytics event `daily_chest`.
- Chest icon drawn in code in the v3 icon style (`tools/make-chest-icon.mjs`); not part of the owner's asset set, so the owner may want a matching one from the art pass.

## UI on the production asset set (0.16.0, owner: "update the full project base on the zip (asset set)")
- The whole set is kept in `art/production/` (its README, manifest, demo, previews, models and tools included). Six of its design images are byte-for-byte the files in `art/store/`, so they stay only there; the two battle mock-ups are new and kept.
- Game UI now uses the set's SVGs: rounded (544×176) for compact, CTA and price buttons, square (256×256), wide (760×202), tabs; normal / hover / pressed art plus a grey disabled art per shape. Hover art is only used where there is a mouse (`@media (hover: hover)`), because on phones `:hover` sticks after a tap. The kit keeps each shape's old padding (`--kb`), so every screen keeps its layout and only the art changes; the 9-slice cuts are measured from each SVG's corner radius and bottom lip.
- Pills: each HUD readout gets its own (mission and angle = yellow rim, wind = cyan rim, fuel = navy frame); toasts and tips use the plain navy reward pill. Coin counter, upgrade panel and rows, level segments (green / grey), round yellow badge and the arched victory ribbon from the set.
- Health card built as the set's README says: blank card, portrait in the left third, live name, track with the fill inset 3% / 10%, percentage on top.
- Icons from the set where it has one (19 SVG + coin and stars as PNG). The set has no firepower, wind or chest icon, and no plain cream popup: those stay from v3 / our chest tool. The logo is now the set's PNG (taller than the old SVG, so drawn a bit narrower to keep its height). Tank pictures (home, victory, skins) and portraits are the set's cleaned PNGs.
- **Not used**, on purpose: the 14 GLB models — the tanks are 81 plain boxes with fixed colours and no normals; the game's own tanks (0.14.0) are bevelled voxels after the owner's reference, take the 5 skins and break apart on hits, and the walls and ground are destructible voxels. The 2D effect and world PNGs (explosions, smoke, aim brackets, road tile …): the world is all 3D (owner rule). The reference composites have baked text and values (the set's README says not to use them).
- A test now checks every UI file the code names exists and that nothing unused sits in `src/assets/ui` (everything there is bundled).

## Back to the v3 set from the 0.15.0 asset pack (0.17.0, owner: "use voxel-volley-0.15.0-asset-pack (2) to update the all asset")
- The pack was assembled from our own 0.15.0 source zip. Its UI art (260 files), store images, fonts and source copies are identical to the repo's; new in it: the chest icon in `assets-v3`, 4× PNG exports of the SVGs, 57 GLB models exported from the game's own procedural geometry, previews and docs.
- Asked which look to use (the pack's v3 set or 0.16.0's production set); the owner chose the pack. So the game's UI code and files are restored exactly as in 0.15.0 (only one commit, 0.16.0, had changed them), and the production set is removed from `art/` (still in git history).
- The GLBs are not loaded by the game: they are the same shapes the code already builds, and the code version keeps skins, destructible ground and walls and the cube effects. Kept in `art/3d/` for another engine or a later refactor. Same for the 4× PNGs (the game draws the SVG masters).
- The UI art test from 0.16.0 stays, checking the v3 file names.

## UI to the 4 design images, PNG sprites only (0.18.0, owner: "update UI that make same as this designs. current there is too many svgs in game")
- The game shipped 104 SVG files (every v3 master, used or not, because `src/assets/ui` is bundled whole). Now `tools/import-ui-png.mjs` renders only the 66 sprites the game uses to PNG (buttons and panels at 3×, the size of the v3 PNG exports, so the 9-slice numbers are the SVG numbers × 3; icons 192 px; logo 1200 px). 9-slice still keeps corners sharp. A test checks no SVG is in `src/assets/ui`.
- Pressed state: a CSS darken + sink instead of a second sprite per button (halves the button files). Disabled keeps the navy art.
- Colours the v3 set has not got are colour swaps of a v3 master in the tool: the Wind pill's blue rim, the green Wind arrow, the navy Hangar frame (upgrade panel with a navy face).
- Health cards are the glossy green / red wide button art (design A), not the v3 navy cards; both bars are green as in the design.
- HUD bottom is one CSS grid of 8 controls, placed per orientation as in the design (landscape: fuel over drive, angle in the middle, Hint / Rocket / Cluster over FIRE; portrait: fuel + Hint, drive + Rocket + Cluster, angle, FIRE).
- Tank pictures are cropped and scaled by the same tool (same sizes as before), so the Python tool is gone.

## World, tanks and blasts (0.19.0, owner: "look at the default game … learn from them. update atmosphere and tank models (keep roblox) … one shot and block")
- Studied the Tank Fury reference pack (scene, terrain, water, debris, tank model, suspension, driving effects) for approaches only; every shape, number and colour here is our own and nothing from the pack ships.
- One 0.5-unit grid for ground and walls instead of 1-unit ground: craters read round, and the same cells can fly as debris. Cost: 8× more cells (about 175k bytes per battle) and a face mesh instead of one cube per cell to keep the triangle count down.
- Debris uses the real removed cells (sampled to 70) so chunks match the crater; the old random debris is cut to a few bits.
- The sky is a dome in world space, not a screen gradient, so the horizon always meets the fog.
- The landscape is static (built once, about 60 ms); only the road is destructible, as before.
- The tank keeps the owner's reference look and colours; only the detail, the moving tracks and the springs are new. Tracks and wheels stay level with the ground; only the hull and turret pitch.
- `art/3d` GLBs are still the 0.15.0 shapes (not used by the game).

## Tank damage, shots, icons (0.20.0, owner: "tank's block also get damage … black. broken effect", "when tank destroyed, all block will exploding", "when under 30-50%, flame appear", "after repair, the block is blank", "hint … correct shot", "the ball is not good", "use the default's package's icon, not svg")
- Damage is drawn where the shot landed: the core now puts the hit point (and the tank id) in the `damage` event. The view finds the nearest block of the tank to that point, blackens the blocks around it (radius grows with the hit) and knocks off up to 28 surface blocks near it, which fly off as debris. A tank can lose at most 260 blocks this way so it never looks hollow before it is destroyed. The barrel scorches but never loses blocks.
- Smoke under 50% health, smoke and flames under 30% (the owner said "30-50%"): a thin line from the newest hit, so it does not hide the tank in the aim camera.
- Destroyed: the whole tank flies apart into its own blocks (grouped 2×2×2, about 300–400 blocks plus track shoes and wheels) that bounce and lie on the ground for a few seconds; half as many in low-power mode. A repaired tank is rebuilt clean (before, it stayed darkened: the "blank" tank).
- "Correct shot" became **Perfect Shot** (two words fit the button on two lines). Event names in code and analytics stay `hint`.
- Shots are block models instead of single boxes: shell (brass case, copper band, stepped steel nose, red tip, glowing tracer) and rocket (white body, red band and nose, four fins, nozzle, flickering flame), both rolling in flight, with a tracer or fire-and-smoke trail.
- Icons: the default package (voxel-volley-assets.zip) has clean PNG cut-outs only for armor, coin, firepower, fuel, star_gold and wrench; its other icons were cut from the design images with bits of the buttons around them (green, yellow, purple edges), so they stay SVG renders for now. Any PNG dropped in `art/icons-png/` with an icon's name now replaces the SVG render, so the owner's own PNGs go straight in. The empty star is the gold star in slate grey.
- The start tip no longer sits over the shot path: landscape low in the middle above the controls, portrait mid-screen on the right; it goes away at the first touch on the battlefield or after 9 s.

## Ads (0.24.0, owner: "appropriate ad placements, rewarded bonuses … while preserving gameplay and FairPlay balance")
- 0.28.0 (owner's rules, 19-20 Dec): when the ad repair is offered, the Tank down popup shows it alone, with no Coin repair next to it (an ad reward is only an ad); later repairs cost Coins as before. 2 minutes between reward ads, one wait for the repair and the Coin ad, started only by an ad watched to the end (`src/core/adWait.ts`); the button shows "Next ad in m:ss" meanwhile.
- Rewarded ad = one repair per battle, offered only after the free one. It is help the player can already buy, it does not raise the Coin price, and it is the same 40% health.
- No ad for Perfect Shot, upgrades or the daily chest. (0.25.0: the owner added a Coin ad, +50 Coins, 5 a day, 10 minutes apart. Started at 5, the lower of the owner's "5 or 10": 250 Coins a day is about 2–3 wins, and raising a limit later is easier than lowering it.)
- Break ad only on the way from a result to the next battle, after 3+ shots by the player. No ad on Restart, Skip or leaving to Missions.
- No class or id starts with `ad-`: ad blockers hide such elements.

## Login (0.26.0; 0.28.0: owner's rule, no Log in button anywhere else)
- "Log in to use Coins" and a small blue **Log in** button sit only in the Coins popup, where the packs would be: that is where a guest learns that packs need an account. A cancelled login closes the popup. No other Log in and no "save your progress" text: the DareHop site bar has Log in.
- `coins` in the save was never a copy of the DareHop balance (checked back to 0.14.0), so Coins found in an account's save are guest Coins, in old saves too, and are moved once.
- A login elsewhere on DareHop while the game runs changes nothing until the game starts again: DareHop keeps saves where they were until then.
- The Coins popup and the reload question now hold the battle under them, like Pause.

**0.28.2 (owner, 2026-12-23):** no wait between reward ads any more. This replaces the 2-minute wait described above; Coin ads keep 5 a day and 10 minutes apart.
