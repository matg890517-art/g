# Puffling Pop

A bubble shooter for DareHop. Baby puffins are trapped in bubbles on a windy sea cliff: aim, bounce off the walls and match 3 of a colour to free every puffling before the shots run out. Chapter 1 "Cliffside" has 20 levels with stone and ice bubbles.

Version 1.0.0 · Phaser 4 + TypeScript + Vite · DareHop SDK 1.0 · landscape and portrait.

- Coin packs to enter in the developer console: [COIN_PACKS.md](COIN_PACKS.md)
- Choices made without the requirements doc: [CHOICES.md](CHOICES.md)

## Run it

```bash
pnpm install                 # once, at the repo root
pnpm dev puffling-pop        # http://localhost:5173 (also on your LAN address)
pnpm test                    # in games/puffling-pop: rules tests + the bot plays all 20 levels
pnpm release puffling-pop    # at the root: tests, build, DareHop checks (6/6), zips in release/
pnpm build:pages             # in games/puffling-pop: test-site build (dist-pages, SDK as ./__darehop/sdk.js)
```

`pnpm dev puffling-pop` serves DareHop's debug SDK at `/__darehop/sdk.js`, so saves, rounds, pause and mute work as on DareHop (debug mode: saves in `localStorage` under `dh:debug:`).

## DareHop New game form

### Card 1: Basics

| Field | Value |
|---|---|
| Title | Puffling Pop |
| Short description | Pop bubbles, free the baby puffins! Aim, bounce and match 3 before your shots run out. |
| Description | see below |
| Controls | see below |
| Main category | Puzzle |
| Tags | bubble shooter, match 3, puffin, puzzle, aim, levels, cute, relaxing |
| More categories | Casual, Arcade |

**Description** (copy as is):

> Baby puffins got blown into floating bubbles over the sea cliffs, and Mama Puffin needs your help! Aim her clam-shell launcher, bounce shots off the walls and match 3 or more bubbles of the same colour to pop them. Pop bubbles next to a trapped puffling to set it free, or knock away what it hangs from and watch it fly home.
>
> Free all the pufflings in a level before the shots run out. Earn up to 3 stars per level for a high score, and save shots for a bonus.
>
> Chapter 1 "Cliffside": 20 levels. Stone bubbles never pop, so knock out what holds them. Ice blocks crack when you pop bubbles next to them and show the colour inside. Tall cliffs scroll as you clear the way.
>
> Stuck? Every try has a free hint and a free +5 shots, and you can skip a level after 5 tries. No lives, no waiting.

**Controls** (copy as is):

> Mouse: move to aim, click to shoot. Touch: drag to aim, let go to shoot (let go below the launcher to cancel). Tap the shell or the next bubble, or press Space, to swap bubbles. Lightbulb = hint.

### Card 2: How it plays

| Field | Value |
|---|---|
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet |
| Languages in the game | en |

### Card 3: Audience

| Field | Value |
|---|---|
| Age rating | Everyone |
| SDK version | 1.0 |

### Cover

`cover.png` (1200×675, from the approved art pack) is at the root of the build zip, so the form's cover can stay empty.

## Upload steps

1. `pnpm release puffling-pop` (repo root) — runs the tests, builds, applies the Phaser fixes, runs DareHop's 6 build checks (copied from DareHop's `checks.ts`) and writes `release/puffling-pop-1.0.0-darehop.zip`.
2. Developer console → New game → fill the form above → **Save and upload a build**.
3. Upload `puffling-pop-1.0.0-darehop.zip`; the 6 checks should all pass.
4. Coins tab: enter the packages from [COIN_PACKS.md](COIN_PACKS.md). Ask ops for the grants `economy.balance.read` and `economy.exchange`; without them Coins stay in the game save.
5. Open the preview, play a level, then send it to review.

## Testing levels and rounds

Run locally with `pnpm install` at the repo root and `pnpm dev puffling-pop`, then open http://localhost:5173. On the test site the same switches work on the play page: https://matg890517-art.github.io/g/play.html?g=puffling-pop&unlock&level=12&autoplay&speed=4 (fake DareHop host, environment `preview`). They also work on the playable test link (`release/puffling-pop-1.0.0-testlink.zip`, the same build without the SDK line; unzip it on any static server). Inside DareHop, for real players, every switch is ignored and the save is never changed by them.

| Switch | Does | Example |
|---|---|---|
| `?unlock` | Every level open in Level select (the save is not changed) | http://localhost:5173/?unlock |
| `?level=N` | Start straight in level N (1–20) | http://localhost:5173/?level=11 |
| `?autoplay` | The bot plays: aims, shoots, takes the free +5 shots, goes on to the next level | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | Animations and timers N times faster (1–8) | http://localhost:5173/?level=16&autoplay&speed=4 |
| `?seed=N` | Same bubble queue every time (same seed + same shots = same game) | http://localhost:5173/?level=5&seed=42 |
| `?bg=flat` | Plain background for slow computers | http://localhost:5173/?bg=flat&level=20 |

Combined: http://localhost:5173/?unlock&level=12&autoplay&speed=4&seed=7

`?edit` (level editor) is not in v1.0 (CHOICES.md #16).

**Console helper** (browser console, any page of the game):

```js
__bubble.goto(14)        // open level 14
__bubble.win()           // free every puffling now (win popup, stars and Coins as usual)
__bubble.lose()          // run out of shots now (out-of-shots popup)
__bubble.shots(3)        // set shots left
__bubble.next("purple")  // set the bubble in the shell (red, green, blue, yellow, purple or 0–4)
__bubble.setCoins(500)   // set the Coin balance
__bubble.unlockAll()     // open every level for this session (save unchanged)
__bubble.state()         // level, seed, shots left, score, stars, pufflings left, queue
__bubble.resetSave()     // wipe progress (then reload)
__bubble.run             // the running level (board, queue, score)
```

**Reset the save:** `__bubble.resetSave()` and reload. In debug mode you can also run `DareHop.debug.clearStorage()`; on the test link, clear the site's local storage.

**DareHop events in debug mode:** `DareHop.debug.emit("pause")` opens the pause popup and stops sound; `DareHop.debug.emit("settings", { muted: true, language: "en" })` mutes.

**What `pnpm test` checks:** every rule in the test cases (shot snapping, wall bounce = aim line, 3+ pop, 2 don't, falling, pufflings freed by a pop next to them or by falling, stone, ice, shots and losing, stars, queue colours, seeds, revive and help prices, level format) and that all 20 levels are valid and the bot can win each one (at least 1 of 20 seeds). It can't check fun or difficulty: the level curve was tuned with a bot that aims like a careful player, so it still needs a hand playtest on a phone.

## Project layout

| Path | What |
|---|---|
| `src/logic/` | Rules only, no drawing: hex grid, shots, board, a level try, bot |
| `src/levels/levels.ts` | The 20 levels (text grids, shots, star targets) |
| `src/game/` | Phaser scenes (home, level select, play), popups, code art, sounds, save |
| `src/platform/` | DareHop SDK hookup with local fallback, test switches |
| `scripts/gen-levels.ts` | Level layout and calibration tool (`pnpm levels`) |
| `tools/prep_art.py` | Cuts the approved ChatGPT art pack into `public/art/` (`python3 tools/prep_art.py <unzipped pack>`) |
| `public/art/` | Game textures from the art pack (bubbles, ice, stone, pufflings, Mama, shell, buttons, icons, coin, stars) |
| `scripts/release.ts` | Build fixes, DareHop checks, zips |
| `tests/` | `pnpm test` |
