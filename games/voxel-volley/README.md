# Voxel Volley — v0.28.0

Turn-based 3D tank duels in a voxel world you can blow apart. Our own game for DareHop, built from the Tank Fury study: 25 missions in 7 worlds, bosses at 5, 10, 15, 20 and 25, 2 special shells, a daily chest.

- Stack: Three.js + TypeScript + Vite. Menus and HUD are HTML over the 3D canvas.
- All 3D models are boxes built in code, all sounds are Web Audio.
- Menus, HUD and popups use the owner's **v3 asset set** (`art/assets-v3/`, rounded arcade UI; the owner's `voxel-volley-0.15.0-asset-pack`, back as the UI in 0.17.0): shipped as PNG sprites only (no SVG in the game): blank 9-slice buttons with normal and disabled art (pressed = CSS), panels, meters, badges and icons, all with live text (Baloo 2 ExtraBold, dark outline). Screens are laid out from the owner's design images (`art/store/4-home`, `5-hud-option-a`, `6-hangar`, `6-victory`). The world is all 3D voxels (owner rule: only the UI is 2D): blasts, muzzle flashes, smoke and the aim line are 3D cubes (`src/render/effects.ts`); the 3D canyon and meadow colours follow the v3 world art. `node tools/import-ui-png.mjs` renders the PNGs the game uses (3× buttons and panels, 192 px icons, colour variants such as the blue Wind pill and the navy Hangar frame) and the cropped tank pictures into `src/assets/ui`. The pack's extras are kept for later, not used by the game: `art/hires-png/` (4× PNGs of the SVGs), `art/3d/` (57 GLB models exported from the game's own voxel code: tanks in every skin, props, effects, each world's ground, walls and scenery), `art/previews/` and `art/asset-pack/` (the pack's README, UI recipes and manifest).
- DareHop SDK 1.3 (ads and login included) with a local fallback (runs without DareHop).
- Coins: see [COIN_PACKS.md](COIN_PACKS.md). Choices Claude made: [CHOICES.md](CHOICES.md).

## Run it

```bash
pnpm install       # once, at the repo root
pnpm dev voxel-volley        # from the repo root (or `pnpm dev` here): http://localhost:5173/
pnpm test                    # here: rules + every mission played by the computer
pnpm release voxel-volley    # from the repo root: build → release/*.zip → DareHop's 6 checks
pnpm build:pages             # here: test-site build (dist-pages, SDK as ./__darehop/sdk.js for the portal)
```

`pnpm dev` serves DareHop's SDK in **test mode** from `tools/darehop-sdk.js`, so saves, play time and pause/mute events work as on DareHop (saves go to `localStorage` under `dh:test:`; the player is signed in with 1000 Coins, `?darehop_player=guest` makes a guest). Without the SDK, saves go to `localStorage` under `voxel-volley:`. On the monorepo test site the game is `play.html?g=voxel-volley` (fake DareHop host, environment `preview`, switches on).

## DareHop New game form

### Card 1: Basics

| Field | Value |
|---|---|
| Title | `Voxel Volley` |
| Short description | `Turn-based tank duels in a voxel world you can blow apart. Aim, fire, and dig your enemy out!` |
| Description | see below |
| Controls | see below |
| Main category | Action |
| More categories | Shooting, Strategy, Physics, 3D, Arcade, Skill |
| Tags | tank duel, turn based, voxel, destructible terrain, strategy, aiming, boss battles |

Description (paste as is):

```
Voxel Volley is a turn-based tank duel in a bright 3D voxel world. You and a computer tank take turns firing one shell each. Set your angle, mind the wind, and let fly. Every blast digs a crater: break walls, knock the ground out from under the enemy, and set off red crates and fuel barrels for big chain explosions.

25 missions across 7 worlds (Meadow, Canyon, Snowfield, Ember, Autumn Woods, Misty Marsh, Crystal Peaks), with boss fights at missions 5, 10, 15, 20 and 25: beat the guard, then the boss rolls in. Win up to 3 stars per mission by keeping your tank healthy.

Special shells: the Rocket hits hard, the Cluster splits into 4 bomblets at the top of its arc. Wind starts at mission 6.

Earn Coins by winning and from a free daily chest that grows every day in a row, and spend them in the Hangar on Armor, Firepower and Fuel upgrades and 5 tank skins. Stuck? Every battle has a free Perfect Shot (shows the whole shot, wind included) and a free repair. Lose a mission 5 times in a row and you may skip it for free.

All enemies are computer tanks.
```

Controls (paste as is):

```
Touch / mouse: drag on the battlefield to aim (up/down = angle, left/right = turn) and let go to fire, or tap FIRE. ◀ ▶ drive back and forward (uses fuel). Rocket and Cluster buttons arm a special shell. 🎯 shows the whole shot path.
Keyboard: arrow keys aim, W/S drive, Space or Enter fire, 1/2/3 pick shell, H Perfect Shot, P or Esc pause.
```

### Card 2: How it plays

| Field | Value |
|---|---|
| Orientation | **Both** (landscape and portrait; rotating keeps the battle) |
| Devices | **Desktop**, **Mobile**, **Tablet** — checked in headless Chrome at desktop and phone sizes; tick Mobile/Tablet only after a real-phone play (see "Not checked yet") |
| Languages in the game | **en** |

### Card 3: Audience

| Field | Value |
|---|---|
| Age rating | **Everyone** (cartoon tanks, no people, no blood) |
| SDK version | **1.0** |

### Cover

Upload `art/store/1-cover-landscape.png` (1672×941, from the ChatGPT art pass) as the form's image. The same picture is also `cover.png` (1280×720, 1.2 MB) at the root of the build zip, so the store uses it if the form's image is left empty. Also in `art/store/`: a portrait cover and the round app icon (`3-icon.png`, real transparency checked), for when the store page gets fields for them.

## Upload steps

1. `pnpm release voxel-volley` (repo root) → `release/voxel-volley-0.28.0-darehop.zip` (index.html at the root) and the 6 checks (must say `6/6`).
2. Developer console → **New game** → fill the form above → **Save and upload a build** → upload the zip.
3. Wait for the 6 automatic checks → open the **preview** and play one mission (check pause and mute from DareHop's bar).
4. **Coins** tab: type in the packages from [COIN_PACKS.md](COIN_PACKS.md). Ask ops for the grants `economy.balance.read` and `economy.exchange` (without them Coins stay in the save and the Coins popup shows no packs).
5. Submit for review.

To playtest, use the test site: https://matg890517-art.github.io/g/play.html?g=voxel-volley

## Testing levels and rounds

Run `pnpm dev` and open the addresses below (on the test site, add them to `…/play.html?g=voxel-volley`). Switches work locally and on the test site; on DareHop for real players they are all ignored, so a real save never changes.

| Switch | What it does | Example |
|---|---|---|
| `?unlock` | every mission open in Missions; the save is not changed | http://localhost:5173/?unlock |
| `?level=N` | start straight in mission N (1–25) | http://localhost:5173/?level=17 |
| `&boss` | with a boss mission (`level=5`, `10`, `15`, `20` or `25`): skip the guard, start at the boss | http://localhost:5173/?level=25&boss |
| `?autoplay` | your tank aims perfectly by itself; after a result the next mission starts by itself | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | run time N times faster (1–8) | http://localhost:5173/?level=1&autoplay&speed=4 |
| `?seed=N` | the same wind and damage rolls every time | http://localhost:5173/?level=8&seed=7 |
| `?bg=flat` | lighter graphics: pixel ratio 1, no shadows | http://localhost:5173/?bg=flat |

Combine them: http://localhost:5173/?unlock&level=9&autoplay&speed=4&seed=3 · Watch the whole game: http://localhost:5173/?level=1&autoplay&speed=8

**Hash form** (for pages that pass only `#name`): the same switches joined by hyphens, a number after its switch — `#unlock`, `#level-7`, `#level-10-boss`, `#level-1-autoplay-speed-8`, `#unlock-level-9-autoplay-speed-4-seed-3`, `#bg-flat`. Add it to the end of the address and reload.

Console helper (browser dev tools → Console):

```js
__tank.goto(5)        // start mission 5 now (opens it for this session only)
__tank.win()          // win the current battle
__tank.lose()         // lose it
__tank.setCoins(5000) // set the Coin balance
__tank.unlockAll()    // open every mission for this session (save unchanged)
__tank.resetSave()    // wipe progress, Coins, upgrades, skins and the daily chest
__tank.chestNextDay() // pretend a day has passed: the daily chest is ready again, the streak goes on
__tank.battle         // the live battle: __tank.battle.enemy.hp = 1, __tank.battle.wind = 0 …
__tank.save.data      // the save object
__tank.status         // loop running, sound (context, volume), gameplay, pause, mute, login window
__tank.memory()       // GPU memory counters (should not grow across restarts)
```

DareHop events in test mode: `DareHop.test.emit("pause", { reason: "dialog" })`, `DareHop.test.emit("resume")`, `DareHop.test.emit("settings", { muted: true, language: "en" })`. What they did: `__tank.status` (loop, sound, playing, paused, muted). Reset the test save: `__tank.resetSave()` or `DareHop.test.clearStorage()` and reload.

Login (0.28.0, like Poki and CrazyGames): no Log in button in the game; the DareHop site bar has one. A guest who opens the Coins popup (the Coin counter or its "+") sees "Log in to use Coins" and **Log in** in place of the packs; a cancelled login closes the popup. Ads (0.28.0): 2 minutes between reward ads (repair and Coin ad share it), counted only after an ad watched to the end, "Next ad in m:ss" on the button meanwhile; the ad repair shows no Coin price next to it. Login: The game is saved first; DareHop then moves the save to the account (only if the account has no Voxel Volley save) and starts the game again. The Coins in that save go to the DareHop balance with the write that sets them to 0 (`SaveStore.takeGuestCoins`). Analytics: `login` (from, status).

Play time (0.27.0): DareHop keeps no rounds or scores (`game.start`/`game.end` are gone); stars and records stay in the save. It counts play time only between `gameplayStart()` and `gameplayStop()`: start when a battle runs (and again after a pause or popup), stop for the Pause menu, a popup over the battle, Tank down, DareHop's pause or a hidden tab, the result (before the break ad) and every menu (`syncGameplay` in `src/app.ts`).

Daily chest: it pops up once per visit on the home screen when it is ready (not with `?autoplay`); the chest button at the top shows a "!" until it is opened. To try a whole week in one sitting, open it, then run `__tank.chestNextDay()` and open it again.

What `pnpm test` checks:
- every mission (1–25) is won by the perfect-aim computer player on 3 fixed seeds (75 battles, headless, ~4 s);
- the rules: a shot lands where the simulation says, direct and splash damage, crate chains, walls get holes, fuel, the boss phase, armor, turn-based recharge, rewards, same seed = same wind, the enemy's first shot misses;
- progress: 25 missions with bosses at 5/10/15/20/25, walls and props on the road, the enemy damage curve, older 10-mission saves (a player who beat mission 10 moves on to 11), and the daily chest (one per day, the 7-day row, a missed day starts over, a clock set back opens nothing, save conflicts);
- login and guest Coins (saved first, nothing written after it, Coins moved once, also after conflicts and lost answers), and DareHop's pause, resume and mute, with a fake DareHop.

`pnpm run balance` plays every mission 20 times with a human-like aim error and prints win rates (slow, ~2 min). Missions 1–10 are played without upgrades; from mission 11 with the upgrades a typical player has by then (Armor and Firepower 1 at 11–15, 2 at 16–20, 3 at 21–25). Last run: 80–100% on normal missions, 75–95% on bosses 5–20, 65% on the final boss.

What the tests can't tell: whether it is fun, whether the aim drag feels right on a phone, and whether the difficulty curve is right for people. That needs a hand playtest.

## Project layout

```
src/core        rules, missions, terrain, ballistics, economy (no Three.js; runs in Node)
src/render      engine, camera rig, battle and menu scenes, tanks, effects, palette
src/platform    DareHop SDK wrapper, save store (expectedRevision + coinsDelta), sounds
src/ui          styles and DOM helpers;  src/app.ts = screens, HUD, popups, battle flow
src/test-tools  URL switches
tests/          vitest: rules, every mission, progress and daily chest, balance, UI art files
scripts/        postbuild scan, zips, DareHop checks, balance runner;  tools/checks = DareHop's checks.ts
tools/          make-chest-icon.mjs draws the chest icon (art/svg, art/assets-v3); import-ui-png.mjs renders the v3 art the game uses to PNG
```

## Not checked yet

- Real phones and tablets (only headless Chrome at 1280×720 and 390×844). Check frame rate on a mid phone and the drag feel.
- Sound by ear (sounds are generated; the headless browser has no audio output).
- A signed-in DareHop player buying a Coin pack (needs the ops grants and the console preview).
