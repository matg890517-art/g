# Tumble Tanks (Hills of Steel lane, session 3) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/hills-of-steel-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/hills-of-steel-play-study.md, claude/tumble-tanks-chatgpt-prompts.md (also in `CHATGPT_PROMPTS.md` here). Requirements: https://claude.ai/artifact/L8pYjU2gDRiQyw9sfyV2NA

Working name Tumble Tanks (owner may rename). Choices Claude made: `CHOICES.md`. Test site: https://matg890517-art.github.io/g/play.html?g=tumble-tanks (`?god`, `?pick=<id>`, `?debug` work by URL; no portal checkbox).

## 0.13.0 — 28 Dec 2026 (sharper, nicer UI)
- Owner's pictures: a soft arrow badge, the grey "Selected" button, the Garage booster line breaking before "s". Cause of the softness: the canvas was the page's CSS size and the browser stretched it on high-resolution screens.
- Fix: `src/ui/dpr.ts` + `index.html`: the canvas is `dpr` (1–2) times the page and shown scaled down; `uiScale()` contains the factor; all texts are drawn at 2–3 × (`main.ts`). The room code box divides by `dpr()`.
- New UI pictures from `tools/make-ui-art.mjs` (26 PNGs at 2 × the kit size, drawn with Chrome's canvas; the kit's look: navy outline, cream, glossy colours). Sizes in `src/data/art-sizes.json`; long buttons are 640 × 224 with 112 px caps (`INSETS.button`). The kit's other pictures (tanks, cards, panels, bars, icons) are unchanged.
- Checks: `pnpm test` 207, tsc clean, build and the 6 checks. Screenshots at 2 × (900 × 600), phone portrait 3 × (390 × 844) and 1 × (1000 × 620): map, garage, Versus, battle HUD, card picker, pause popup. No console errors.
- Not checked: speed on a real slow phone at 2 × (if it is slow, lower the cap in `dpr.ts`); the Get Coins and win popups by eye.

## 0.12.0 — 28 Dec 2026 (Versus: duel and co-op, online with DareHop rooms)
- Boss's order (2026-12-28): make the tank game multiplayer first; "support all" = duel and co-op.
- `src/core/battle.ts` now holds several player tanks (`heroes`) in three modes: `journey` (the campaign, unchanged: the 191 old tests pass as they were), `coop`, `duel`. `src/core/bot.ts` drives a tank on either side. Arenas: `src/data/arenas.ts`.
- Online: `src/net/session.ts` (referee sends state 10 times a second + events; others send controls; no Phaser), `src/net/rooms.ts` (DareHop rooms + the lobby), `src/scenes/OnlineScene.ts`, `src/game/online.ts`. A non-referee game runs the same battle as a "puppet" (smooth, decides nothing) and becomes the referee when the host leaves (`Battle.promote`).
- Checks: `pnpm test` 207 (16 new in `test/versus.test.ts`: duels and co-op with computer tanks, online through a fake room with the host leaving, message size and rate inside the rooms limits), tsc clean, build and the 6 checks. Browser: practice duel on desktop; a real two-tab online duel and co-op battle in the Game kit built from darehop `feat/rooms` (same score, clock and result on both, tanks within about 0.4 m of each other).
- Not checked: feel with real players on two devices and a slow connection; 2v2 and 3–4 player co-op by hand; phone portrait layout of the Versus screens by hand; sound by ear.
- Open: online needs darehop `feat/rooms` merged (SDK 1.4) and ops to grant `rooms.use` for this game; until then only Practice works on DareHop. `tools/darehop/sdk.js` is the SDK 1.4 file from `feat/rooms` (dev only). Based on 0.11.1 (`all-games/no-reward-ad-wait`, not in main yet). Tuning to decide by playtest: duel length (5 wrecks, 2:30, 1.8 × health), co-op enemy health (+70% per player), computer tank skill.

## 0.11.1 — 23 Dec 2026 (no wait between reward ads)

- No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

## 0.11.0 — 20 Dec 2026 (login only from Get Coins, ad limit)
- Login only from the Coin counter: a guest's Get Coins (garage and battle) shows "Log in to use Coins" and Log in in place of the packages; cancelled closes the popup (`src/ui/login.ts`, `logIn` in `src/game/ads.ts`).
- Wrecked popup: when the ad repair is offered it stands alone (no Coin price next to it); without it the Coin repair is as before. 2 minutes between reward ads after an ad watched to the end (`src/core/adWait.ts`, `rewardedAd` in `src/game/ads.ts`); the buttons show "Next ad in m:ss".
- Checks: `pnpm test` 191, build ok. Not seen in a browser.

## 0.10.0 — 18 Dec 2026 (SDK: no rounds or scores)
- SDK: no rounds or scores; play time from gameplayStart/Stop. `roundStart/roundEnd` are gone from `src/platform/platform.ts`, the scenes and the tests; `src/platform/sdk.d.ts` is the new one. Play time runs only while driving, as before; a test checks start, pause, resume, win and game over, and that `game.start/end` are never called.

## 0.9.0 — 16 Dec 2026 (login button; pause and mute checked)
- Guests can log in from Get Coins in the garage and in battle (`logIn` in `src/game/ads.ts`, `src/ui/login.ts`). Guest coins go to the DareHop balance once (`takeGuestCoins` in `src/core/store.ts`).
- DareHop's pause, resume and mute are tested with a fake DareHop (`test/host.test.ts`); faults fixed are in CHANGELOG. `__tanks.status()` shows the state.
- Not seen in a browser yet: both popups at 360×640 and 740×360, the login itself, and the sound by ear.

## 0.8.1 — 15 Dec 2026 (fix: garage keys)
- ← and → redrew the garage and so closed Get Coins; they are ignored while it is open, and Esc closes it (`GarageScene`). Tests in `test/ads.test.ts`.

## 0.8.0 — 15 Dec 2026 (DareHop ads, SDK 1.2)
- **Repair ad:** "Watch ad · Repair" in the Wrecked popup, after the free repair, once per level (`reviveOffer` in `src/core/economy.ts`, `adRevive` in `HudScene`). It does not raise the Coin price. Like any repair it costs the "no repair" star, which the free one has already cost.
- **Coin ad:** "Watch ad · +25 Coins" in both Get Coins popups (garage and battle): 5 per local day, 10 minutes apart (`src/core/coinAd.ts`, `src/ui/watchCoins.ts`). The limit is in the save; merged saves keep the stricter one. Where ads are on, the + and Get Coins buttons also show for players who can't buy packages.
- **Break ad:** `nextLevel` in `HudScene`, on Next and Retry only, after 20+ seconds of fighting. Not on Restart, Skip or Map. Everything is saved before it.
- No ads while a test switch that changes play is on (`SW.active`, the "TEST" tag). Analytics: `ad_reward`, `ad_break`.
- Not checked in a browser: owner playtest (test portal: Settings → Test ads).

## 0.7.0 — 9 Dec 2026 (owner's fixes: aim buttons on touch, camera too close)
- **Aim buttons:** two round ▲ ▼ buttons in a column above the fire button raise and lower the cannon, the same as W / S (same speed and −10° to +45° limits). They show wherever the other on-screen controls show (touch, and mouse on desktop). Level 1: the touch hint says "The hill aims your cannon. The ▲ ▼ buttons raise and lower it!"; the W and S key caps now sit beside these buttons.
- **Camera:** about 42 m of the level across in landscape (was 31) and 27 m in portrait (was 20); the height limit is 22 m (was 16), so tall screens zoom out too. Enemies still wake at 24 m, so they now come into view a little before they start fighting.
- **Turrets** (owner's ChatGPT sheet): new dome turrets without the side socket for Rookie (green), Bastion (blue), Sapper (orange) and Skyhook (purple). The barrel is drawn behind the turret again (an earlier commit on this branch had put it on top; the owner preferred the original order). The Sapper's hull, barrel and wheels are recoloured orange (were olive) to match its turret. Enemy and boss turrets are unchanged.
- **Muzzle flash:** the kit's flash had a grey pipe end drawn on its left, which showed as a grey box at every muzzle. Replaced by the owner's flash; drawn with its bright core at the muzzle and its own aspect.
- **Journey map** on the owner's "textless map assets" pack + images: one panorama per world (Green Ridge, Dust Flats, Frost Peaks) with its sky and ground colours filling the screen, the new logo, a cream title bar for "World N · Name" with yellow ◀ ▶, coin and star counter bars (+ button for Coins when the shop is on), and textless nodes (green cleared, orange current, grey plain, grey boss with skull, grey locked with padlock) with the level number drawn in code. Portrait now zigzags left / right (two nodes on the same side used to overlap with their stars).
- **Shared icons** replaced everywhere (map, garage, HUD, popups): stars, padlock, boss skull, coin, ◀ ▶ arrows, pause, sound on; sound off is the sound-on button greyed with a red slash, made by the script.
- **Ability and booster badges:** all 20 (16 upgrade cards + Repair Kit, Force Shield, Mine Toss, Airstrike) are the owner's ChatGPT sheet (`art/sources/2026-12-09/badges.webp`, 5 × 4 in the game's order), cut by `tools/prep_map_assets.py` into `icons/*.png` at 128 px. Six badges had the bottom of the circle cut flat in the sheet, so every badge is masked to a clean circle and gets the navy ring redrawn. The owner also sent a 21-badge sheet with a thinner outline; the 20-badge one was used because it matches the map pack's thick navy outline. The code-drawn versions (`tools/make-svg-art.mjs`) are kept as a fallback in `art/svg/`, not shipped. Checked on the card picker and booster button; no console errors.
- How: `tools/prep_map_assets.py` reads `art/sources/2026-12-09/` (kept in git, not shipped) and writes `public/assets/` + `src/data/art-sizes-extra.json`, which overrides the kit sizes. Run it after `tools/prep_assets.py`, which would otherwise put the kit images back.
- Checked in a desktop browser: map in landscape and portrait for all 3 worlds, the 4 player tanks firing; no console errors. Unused from the pack: blank buttons, panels, the dotted-path picture (the road stays drawn in code, in the pack's colours).
- Aim buttons and camera not checked on a real phone yet (owner playtests). 144 tests.

## 0.6.2 — 8 Dec 2026 (owner's fix: barrel recoil)
- When a tank fires, its barrel slides back along itself by 30% of its length in about 2 frames, then eases back into place (0.32 s in all). Every tank, player and enemy, including the Iron Warden's rail shot. Drawing only: the shell still leaves from the full-length muzzle, and the hull still gets its recoil push as before.
- Checked in the browser: barrel at rest and pulled back; no console errors. 144 tests; checks 6/6.

## 0.6.1 — 8 Dec 2026 (owner's fixes: cannon aim, cannon hidden by the turret)
- **W / S** (or **↑ / ↓**) raise and lower the cannon: −10° to +45° from the normal barrel line, about 57° a second, and it stays where it is left. The slope still aims as before; W / S add to it. Touch has no aim buttons yet. Level 1 shows W S key caps above SPACE, and its hint says "The hill aims your cannon. W and S raise and lower it!" (touch players keep the old line).
- **Barrel length** 0.6 × hull length for every tank (was 0.42, which left only a stub outside the turret). Shells leave from the new muzzle.
- Balance after the longer barrels (no-dodge bot, 2 repairs, 4 seeds): levels 11–30 won 70 of 80, the same as 0.6.0; levels 1–10 won 37 of 40; the hardest are now 26 and 27 (2 of 4; in 0.6.0 they were 19 and 23), which is seed noise at this sample size.
- Checked in the browser: barrel raised, lowered and level; W, S and ↑ move it; no console errors. 143 tests; checks 6/6.

## 0.6.0 — 8 Dec 2026 (worlds 2–3, 30 levels)
The doc's full v1 content is now in: 30 levels, 3 worlds, 6 boss levels from 3 boss tanks, 4 player tanks, 16 abilities (CHOICES.md 40–45).
- **Worlds:** 1 Green Ridge (levels 1–10), 2 Dust Flats (11–20, desert), 3 Frost Peaks (21–30, snow). Night on 4, 8, 10, 14, 18, 24, 28, 30.
- **Bosses:** 5 Old Tusk, 10 Magma King, 15 Old Tusk returns, 20 **Iron Warden** (new), 25 Magma Thaw (Magma King at 85% health), 30 Warden's Last Stand (Iron Warden at night).
- **Iron Warden:** 420 health before level scaling, 10 damage, reload 2.1 s. Fires 2 lobbed shells; every third volley is a fast, flat rail shot (2.2 × damage). Once, at half health, it raises a 3 s shield; on level 30 it also calls 2 Dashers. Art: Old Tusk hull and wheels with the Magma King turret and barrel, recoloured steel blue.
- **Difficulty:** enemy health and damage grow inside each world. Each new world starts easier than the last world ended, but harder than the previous world started (`levels.ts` hpMulFor / dmgMulFor). No-dodge bot (2 repairs, 4 seeds): levels 11–30 won 2–4 times out of 4; 19 and 23 are the hardest (2 of 4; both misses on 23 ran out of time). God-mode bot: every level on 3 seeds.
- **Looks:** desert and snow are the kit's hills, grass edge and dirt recoloured when the game loads (`art.ts` THEME_FNS), with a colour haze on the sky. Checked in the browser on levels 20 (desert) and 23 (snow), no console errors. ChatGPT art can replace them (CHATGPT_PROMPTS.md prompt 4).
- **Map:** one world per page, with ◀ ▶ (or ← → keys) beside "World N · Name". It opens on the world of the next level to play.
- **End popups:** winning level 10 or 20 says "<World> cleared!" with the next world's name; level 30 says "All worlds cleared!".
- **Old saves:** a 10-level save keeps its stars. If it had cleared level 10, level 11 opens (the old build capped unlocking at 10).
- **Fixed:** `pnpm build` and `pnpm check` failed on Windows in folders with spaces (path handling in `tools/postbuild.mjs` and `tools/check-build.mjs`).
- 141 tests; checks 6/6; 4.6 MB in 153 files.

## 0.5.0 — 8 Dec 2026 (4 player tanks)
The doc's mine tank and drone tank, under our names (CHOICES.md 37–39):
- **Sapper** — 350 Coins, 120 HP, 23 damage, heavier high shells. **Mine Toss** (every 12 s): 3 mines 5, 9 and 13 m ahead; only enemies set them off (wheel on it, or hull within 2.4 m) and only enemies are hurt: 2 × shell damage within 3 m, plus the upward throw. At most 6 live.
- **Skyhook** — 600 Coins, 95 HP, 18 damage, reload 0.6 s, fastest. **Airstrike** (every 18 s): 5 bombs 0.12 s apart around the nearest enemy ahead within 32 m (else 15 m ahead); 1.2 × shell damage direct, 0.8 × in 2.4 m.
- Art: kit parts recoloured when the game loads (`art.ts` TANK_RECOLOURS): Sapper = Brute hull, Bastion turret, Lobber barrel in olive; Skyhook = Dasher hull, Rookie turret, Scout barrel in violet. Both keep a star turret (enemies have the X). ChatGPT art can replace them (CHATGPT_PROMPTS.md prompt 4).
- 74 tests (all 4 tanks beat the level-10 boss).

## 0.4.0 — 8 Dec 2026 (16 abilities)
Requirements doc's 16 abilities, with our names and numbers (CHOICES.md 34–36):
- **Needle Shell** (Small Bullet): shells 35% faster with 45% less drop, 15% less damage.
- **Drill Shell** (Pierce): a shell goes through 1 tank per stack (max 2).
- **Rebound** (Ricochet): a hit sends a 60% shell straight at the nearest other enemy within 16 m.
- **Skip Shell** (Bouncy Bullets): 1 ground bounce per stack (max 2).
- **Seeker** (Homing): shells turn up to 1.8 rad/s toward an enemy ahead.
- **Hot Shell** (Flaming): a hit burns 3 s, 6 pulses of 10% of the shell per stack.
- **Scrap Repair** (More Heals): each kill repairs 12 health per stack.
- **Second Wind** (Extra Life): the first wreck in a level comes back at 50% with a 2.5 s shield; costs no repair and no star.
- Badges drawn in code (`tools/make-svg-art.mjs`, contact sheet `art/contact-sheet.png`), the kit's look; ChatGPT versions can replace them.
- 70 tests.

## 0.3.0 — 7 Dec 2026 (lessons from the original's study pack)
Applied with our own design and numbers (CHOICES.md 27–33):
- **Land mines:** 1 in level 1, 2–4 per normal level, none on boss levels; up to 18 damage within 2.6 m + a big upward push (shields stop damage, not the push).
- **Camera:** ~31 m landscape (was 26), ~20 m portrait; ground in the lower third.
- **Controls:** on-screen buttons on desktop too; level 1 key caps ← A, → D, SPACE, B for 14 s.
- **Upgrades with trade-offs:** Big Shell +50% damage but 20% slower reload.
- **Kills:** chain of 3 fireballs (boss 5), more debris, "Boss defeated!" banner.
- **Lighter late levels:** levels 2/3/4/7/8/9 one or two enemies fewer; Magma King 480 HP.
- No-dodge bot with 2 repairs: levels 1–8 always, 9 about half the time, 10 every time. God-mode bot: all levels × 3 seeds.
- 59 tests; checks 6/6; 3.6 MB zip.
- Not taken from the original: crew characters, ad buttons, rarities and 21 tanks.

## 0.2.0 — 7 Dec 2026 (art build)
- All screens on the ChatGPT production kit: sprite tanks from 4 parts each (8 tanks), sky + parallax hills (day/night), baked textured ground, shells, explosions, muzzle flash, smoke, debris, crate, shield dome, bars; HUD, touch controls, cards, popups, map nodes, logo, garage.
- Kit fixes (`tools/prep_assets.py`): stray line on the Lobber barrel; Thick Armor badge recoloured gold (ask ChatGPT for a distinct one); turret/barrel scales from physics; rounded track band; skies and cover as JPEG.
- **Upload stopped (7 Dec):** the live New game form wants a **square cover (512×512+)** and has **14 main categories**, unlike the docs. Made `store/cover-square.jpg` (1024×1024). Waiting for the owner: devices to claim, coin packs now or in v1.1 (COIN_PACKS.md Q1), submit now or at v1.0.

## 0.1.0 — 7 Dec 2026 (plain shapes, all rules)
Phaser 4.2.1 + TS + Vite, Planck 1.5.1. Pure simulation (`src/core/battle.ts`) so `npm test` plays every level headless. 10 levels (World 1 Green Ridge; night on 4, 8, 10), bosses Old Tusk (5) and Magma King (10); 4 enemy types; 2 tanks (Rookie + Repair Kit, Bastion + Force Shield for 150 Coins); 8 abilities as "pick 1 of 3"; stars; coins 10 + 5/star, boss ×2; repair first free then 50/100/200; free skip after 5 fails. Test tools `?unlock ?level ?autoplay ?speed ?seed ?bg=flat ?god ?pick ?debug`; console `__tanks`.

## Not checked yet
Real phone (touch feel, 60 fps), sound by ear, difficulty for a person (worlds 2–3 were balanced with the no-dodge bot only), the night desert and night snow levels in a browser, Sapper and Skyhook played by hand.
