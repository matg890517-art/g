# Tumble Tanks (DareHop) — v0.13.0

2D side-view tank brawler on bumpy hills: drive, let the slope aim your cannon, blast enemy tanks, pick 1 of 3 upgrades at every level-up, beat a boss every 5th level.
Our own game (reference studied: Hills of Steel; nothing from it ships). Phaser 4 + TypeScript + Vite, physics with Planck.js.

- Requirements: [Hills of Steel — play study and requirements](https://claude.ai/artifact/L8pYjU2gDRiQyw9sfyV2NA), full v1 scope (30 levels in 3 worlds, 4 tanks, 16 abilities)
- Choices made without the doc: [CHOICES.md](CHOICES.md)
- Coin packages for the developer console: [COIN_PACKS.md](COIN_PACKS.md)
- Art prompts for ChatGPT: [docs/CHATGPT_PROMPTS.md](docs/CHATGPT_PROMPTS.md)
- Status: [docs/STATUS.md](docs/STATUS.md) · versions: [CHANGELOG.md](CHANGELOG.md)

v0.13.0 draws the game at the screen's real resolution and has new, sharper button art (`tools/make-ui-art.mjs`); the Garage shows "Selected" as a green tag. v0.12.0 adds **Versus**: duel (1v1, 2v2) and co-op (2–4 players in a campaign level), online through DareHop rooms and as practice against computer tanks (see "Versus" below). v0.11.1 has no wait between reward ads. v0.11.0 follows the owner's login and ad rules: no Log in button (a guest who opens Get Coins sees "Log in to use Coins" in place of the packages), the ad repair has no Coin price next to it. v0.10.0 follows the DareHop SDK change: no rounds or scores, play time from gameplayStart/Stop. v0.9.0 added a "Log in" button for guests in Get Coins. v0.8.0 added DareHop ads: a repair and Coins for a watched ad, and a break ad between levels. v0.7.0 added on-screen ▲ ▼ buttons above the fire button to raise and lower the cannon (touch and mouse), a wider camera (~42 m across in landscape, ~27 m in portrait), a journey map rebuilt on the owner's map pack, new player turrets and a new muzzle flash. v0.6.0 has the doc's full v1 content: 30 levels in 3 worlds (Green Ridge, Dust Flats, Frost Peaks) with a boss every 5th level and a third boss, the Iron Warden; 4 player tanks (Rookie, Bastion, Sapper with Mine Toss, Skyhook with Airstrike); 16 abilities (CHOICES.md 34–45). v0.3.0 added what we learned from the original's play-study pack: land mines in every normal level, a wider camera with the ground lower on screen, on-screen controls on desktop too (with key caps in level 1), Big Shell as a trade-off, bigger kill explosions, a "Boss defeated!" banner and lighter late levels (details in CHOICES.md 27–33). v0.2.0 was the **art build**: every screen uses the ChatGPT production kit (tanks, world, battle effects, icons, UI, logo, cover). v0.1.0 was the plain-shapes build. v1.0.0 is due Friday 11 Dec.

## Art

- Source: `tumble_tanks_production_assets` (ChatGPT kit, 7 Dec 2026). Not shipped as is: `tools/prep_assets.py <kit folder>` writes the runtime images to `public/assets/` (resized to their drawn size, 135 images; the two skies as JPEG) and the store cover to `store/cover.jpg`.
- Fixes made by the script (from the review): Lobber barrel stray line removed; Thick Armor badge recoloured gold (the kit's was the same shield as Force Shield); popup title bands made in green / red / orange / gold from the blue one; red health fills for the boss and enemy bars.
- Drawn in code on top of the art: the ground is baked per level from the dirt texture + grass strip + pebbles; the tank track band; reload and cooldown rings; sparks. Buttons, panels and cards are stretched from the kit images with 9-slices (works in Canvas and WebGL).
- Tank parts come in mixed scales in the kit; each part is sized from the tank's physics in `src/art/tankRig.ts` (`TANK_ART`).
- Map pack (9 Dec 2026): the owner's textless map assets and images (world panoramas, logo, nodes, counters, stars, padlock, skull, buttons), new turrets for the 4 player tanks and a new muzzle flash. Sources in `art/sources/2026-12-09/`; `tools/prep_map_assets.py` writes them to `public/assets/` and `src/data/art-sizes-extra.json` (run it after `prep_assets.py`).
- All 16 ability badges and 4 booster badges: the owner's ChatGPT sheet, cut by `tools/prep_map_assets.py` (contact sheet `art/contact-sheet.png`; code-drawn fallback `tools/make-svg-art.mjs` → `art/svg/`, not shipped).
- Made in code until ChatGPT draws them (prompt 4 in docs/CHATGPT_PROMPTS.md): Sapper and Skyhook hulls, barrels and wheels, and the Iron Warden (kit parts recoloured when the game loads, `art.ts` TANK_RECOLOURS / WARDEN_PARTS); the desert and snow worlds (kit world art recoloured, `art.ts` THEME_FNS).

## Run it

```bash
pnpm install
pnpm dev           # http://localhost:5173  (also on your LAN: the address Vite prints)
pnpm test          # plays every level headless + rules and save tests
pnpm build         # dist/ + release/tumble-tanks-<version>-darehop.zip
pnpm check         # DareHop's 6 build checks on the release zip
pnpm sim           # balance table: every level × 3 seeds (add god=0 for real damage)
```

`pnpm dev` serves DareHop's SDK from `tools/darehop/sdk.js`, so the SDK runs in its **test mode** (signed in with 1000 Coins, `?darehop_player=guest` for a guest; saves in `localStorage` under `dh:test:`, console lines `[DareHop test]`). The DareHop build loads `/__darehop/sdk.js` (DareHop serves it); the Pages build (`pnpm build:pages`, test portal) ships it as `./__darehop/sdk.js`.

## DareHop "New game" form

**Card 1: Basics**

| Field | Value |
|---|---|
| Title | `Tumble Tanks` |
| Short description | `Drive over bumpy hills, aim with the slope and blast enemy tanks. Pick an upgrade every level-up!` (97 characters) |
| Description | `Tumble Tanks is a physics tank brawler on rolling hills. Your cannon points where your tank points, so every bump and slope is your aim, and W and S fine-tune it. Drive, shoot, dodge the land mines, and watch tanks tip, flip and bounce. Every enemy you destroy fills your XP bar; each level-up lets you pick 1 of 3 upgrades for this level, from 16 such as Twin Shot, Big Shell, Seeker, Skip Shell, Hot Shell and Second Wind. Fight through 30 levels in 3 worlds (Green Ridge, Dust Flats and Frost Peaks) with a boss every 5th level: Old Tusk, the Magma King and the Iron Warden. Earn stars and coins to unlock 3 more tanks: the heavy Bastion with its Force Shield, the Sapper that tosses mines, and the fast Skyhook that calls an airstrike. Repair your tank once for free in every level.` |
| Controls | `Keyboard: ← → or A D to drive, W S or ↑ ↓ to raise and lower the cannon, Space to fire, B for your booster, 1 2 3 to pick an upgrade, P or Esc to pause, M for sound. Touch or mouse: arrow buttons bottom-left to drive, big red button to fire, ▲ ▼ buttons above it to raise and lower the cannon, green button for the booster, tap a card to pick it.` |
| Main category | Action |
| More categories | Shooting, Physics, Arcade, Skill, Adventure |
| Tags | tanks, tank battle, hills, upgrades, boss fights, side scrolling, vehicles, destruction |

**Card 2: How it plays**

| Field | Value |
|---|---|
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet *(tick only what was checked on real devices; not checked on a real phone yet)* |
| Languages in the game | en |

**Card 3: Audience**

| Field | Value |
|---|---|
| Age rating | Everyone (cartoon tanks break into pieces; no people, no blood) |
| SDK version | 1.0 |

**Cover:** upload `store/cover-square.jpg` (1024×1024, no title, made from the kit's store cover). The form (checked 7 Dec 2026) takes PNG, JPEG or WebP, up to 2 MB, **square, 512 × 512 or more**. The same image is `cover.jpg` at the zip root.

The build checks use `darehop.json`. Use the table above for the store listing.

### Upload

1. Developer console → **New game** → fill the form above → **Save and upload a build**.
2. Upload `release/tumble-tanks-<version>-darehop.zip` (index.html at the zip root, about 5.7 MB unpacked, 168 files).
3. Wait for the 6 automatic checks (all pass locally: `pnpm check`), open the **preview**, play a level, send to review.
4. Coins: ask ops for `economy.balance.read` + `economy.exchange`, then enter the packages from [COIN_PACKS.md](COIN_PACKS.md) in the **Coins** tab. Without the grants the game keeps coins in its own save and hides the packages.

## Versus (duel and co-op)

The map's **Versus** button opens "Play together".

- **Practice** works everywhere (also without DareHop): Duel 1 against 1, Duel 2 against 2, Co-op with a partner, all with computer tanks.
- **Online** needs DareHop rooms (SDK 1.4) and the **`rooms.use`** grant from ops. Without the grant the buttons are grey with "Online play isn't switched on for this game yet"; in SDK test mode (`pnpm dev`, the game opened alone) there are no rooms and it says "Online play works on DareHop".
- To try online play locally: build the Game kit from the darehop branch with rooms (`pnpm kit`), run `npm start -- http://localhost:5173` in `packages/game-kit/dist/game-kit`, and open http://localhost:5600 in **two tabs of the same browser** (one tab per player). Tab 1: Versus → Make a room. Tab 2: Versus → type the code → Join. Tab 1: Start.
- Rules: CHANGELOG 0.12.0 and CHOICES 52–62. Console: `__tanks.versus()` shows the room, the score and every player tank; `__tanks.room()` is the room object.
- No Coins and no campaign progress in Versus.

## Testing levels and rounds

Run locally with `pnpm install` then `pnpm dev` (or `pnpm dev tumble-tanks` from the repo root), open **http://localhost:5173**. The same switches work on the test site (https://matg890517-art.github.io/g/play.html?g=tumble-tanks). On DareHop for real players they are ignored.

| Switch | Does | Try |
|---|---|---|
| `?unlock` | every level and every tank open; the save is not changed | http://localhost:5173/?unlock |
| `?level=N` | start straight in level N (1–30) | http://localhost:5173/?level=20 |
| `?autoplay` | the bot plays: picks card 1, drives, aims, fires; after a win it starts the next level, after a loss it retries | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | game time N× faster (1–8) | http://localhost:5173/?level=6&autoplay&speed=4 |
| `?seed=N` | same card offers, enemy aim and crate drops every time | http://localhost:5173/?level=3&seed=42 |
| `?bg=flat` | sky only, no parallax hills behind (slow computers, clean screenshots) | http://localhost:5173/?level=2&bg=flat |
| `?god` | your tank takes no damage | http://localhost:5173/?level=30&god |
| `?pick=<id>` | that ability is the first card (`multishot bigshell hardhitter quickload thickarmor patchup turbo featherweight needle drill rebound skip seeker hotshell scrap secondwind`) | http://localhost:5173/?level=1&pick=multishot |
| `?debug` | draws the physics shapes on top | http://localhost:5173/?level=1&debug |

Combine them: http://localhost:5173/?unlock&level=30&autoplay&god&speed=4 watches the last boss fall and the end popup.
While `?unlock`, `?level`, `?autoplay`, `?god`, `?pick` or `?seed` is on, nothing is saved and a yellow **TEST** tag shows.

**Console** (browser dev tools, not on DareHop's live site):

```js
__tanks.state()            // level, state, health, XP, abilities, enemies left, seed, coins
__tanks.status()           // sound (context, volume), DareHop's pause and mute, gameplay, login window
__tanks.goto(7)            // start level 7 (same as __tanks.level(7))
__tanks.win()              // destroy every enemy now
__tanks.lose()             // wreck your tank and give up
__tanks.pick("featherweight")  // take an ability now
__tanks.spawn("brute")     // scout | dasher | brute | lobber | boss_tusk | boss_magma | boss_warden
__tanks.setCoins(500)      // or __tanks.give(100)
__tanks.unlockAll()        // open every level in the save
__tanks.resetSave()        // delete the save and reload (also DareHop's test saves)
__tanks.app, __tanks.save  // the Phaser game and the save data
```

**Reset the save:** `__tanks.resetSave()`, or delete the `tumble-tanks:progress` / `dh:test:account:v:tumble-tanks:progress` / `dh:test:guest:v:tumble-tanks:progress` keys in Local Storage.

**What `pnpm test` checks** (191 tests): login only from Get Coins and guest coins (saved first, moved once), no wait between reward ads, DareHop's pause, resume and mute, ads (offers, limits, one request at a time, rewards), W / S cannon aim and its limits, barrel recoil, every level 1–30 is finished by the bot with `god` on 3 seeds each inside 120 s of game time, all 4 tanks beat the level-10 boss, `?level=30&god` reaches the end (test case 13), each of the 16 abilities, Mine Toss and Airstrike, the Iron Warden's rail shot, shield and call for help, world structure and difficulty growth, old 10-level saves, and the rules from the doc's test cases — opening card pick, driving both ways, firing and reload, hits and XP, level-up cards, abilities changing the tank, auto-right in under 3 s, booster cooldown, repair → wreck → give up, win and stars, boss levels and the Magma King's call for help, god mode, mines going off and throwing a tank, Big Shell's trade-off, mines in every normal level, same seed = same game, saves surviving a reload, coins and `coinsDelta` sent once, save conflicts merged, tank buying, free skip after 5 fails, read-only test sessions.
**What it can't check:** whether it is fun, whether a level is too hard for a person (the bot doesn't dodge), touch feel on a real phone, sound. Those need a hand playtest — `pnpm sim god=0` gives a rough difficulty table.

## Code map

```
src/net/        session.ts (online battle: referee ↔ players, no Phaser) · rooms.ts (DareHop rooms + lobby)
src/core/       battle.ts (the rules, no Phaser; modes journey / coop / duel) · tank.ts · bot.ts · stats.ts · store.ts + progress.ts (save, coins) · economy.ts · headless.ts
src/data/       arenas.ts (duel) · levels.ts · tanks.ts (player tanks, enemies, bosses, boosters) · abilities.ts
src/shared/     physics/ (Planck world, terrain, plain-shape drawing) · cards/ (pick 1 of 3) · rng.ts   ← shared with Stickman Archero
src/scenes/     Boot · Map · Garage · Online (Versus menu, room lobby) · Battle (world) · Hud (controls, cards, popups)
src/art/        art.ts (loading, 9-slices, icon map) · tankRig.ts (tank sprites from 4 parts + track)
src/render/     world.ts (sky, parallax hills, baked ground) · painter.ts (sprites for tanks, shells, debris, crates, shields, bars; effects)
src/ui/         kit.ts (buttons, icon buttons, panels, stars) · cards.ts (art card faces)
src/platform/   platform.ts (DareHop SDK 1.3 + local fallback) · sdk.d.ts
src/debug/      switches.ts · console.ts (__tanks)
tools/          prep_assets.py (art kit → public/assets) · postbuild.mjs (DareHop fixes, cover, zips) · check-build.mjs (the 6 checks) · sim.ts
```

## DareHop SDK use

`init` → `game.loading` 0.1 … 1 → saves with `storage.get/set("progress", …, { expectedRevision, coinsDelta })` → no rounds or scores (DareHop keeps none; stars and levels stay in the save) → play time: `gameplayStart` when driving starts (after the opening card) and again after a pause or card, `gameplayStop` for every card, popup, pause (the game's own and DareHop's), level win or game over, so before every break ad → `pause`/`resume` stop and restore play and sound → `settings.muted` wins over the game's own sound button → `player` sign-in change keeps the save where it is → `player.login` only from a guest's Get Coins ("Log in to use Coins" in place of the packages; cancelled closes the popup): saved first, then DareHop moves the guest save to the account (only if it has none) and starts the game again; its coins go to the balance with the write that sets them to 0 (`Store.takeGuestCoins`) → analytics: `level_start`, `ability_pick`, `level_win`, `level_lose`, `level_skip`, `revive`, `tank_buy`, `coins_bought`, `ad_reward`, `ad_break`, `login` → `ads.rewarded` (repair, Coins) and `ads.break` (Next / Retry) where `ads.enabled`. No outside requests, no outbound links.
