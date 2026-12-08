# Spin Rally — v0.10.0 (v1.0 candidate, art in)

One-finger table tennis in real 3D (Three.js + TypeScript + Vite) for DareHop. Built from the Ping Pong Go! study (stage-1 doc: https://claude.ai/artifact/8mvQNvbLA59JtjDmCeTGoX), with our own name, worlds and numbers. The 3D scene is built in code; menus, icons, bats and the cover come from our own ChatGPT design package (`art/source/`). Nothing from the reference ships.

- **Arcade:** 3 worlds × 5 levels (Garden Court, Harbour Pier, Night Rooftop). Win a point +1 star, lose one −1 star (never below 0); reach 2 / 3 / 4 stars to clear a level. Each world's last level gives a new bat.
- **Classic:** a match against the computer player: Easy / Normal / Hard, 7 or 11 points, one game or best of 3, win by 2.
- **8 bats** (looks only): 1 free, 3 world prizes, 4 for Coins. **Coins** are earned by playing; see [COIN_PACKS.md](COIN_PACKS.md).
- **Help instead of ads:** in Classic, one free **second chance** per match (takes back the point that lost the match), then 30, 60, 120 Coins. Arcade levels can't be lost, so they need no help.
- Choices made without the requirements doc: [CHOICES.md](CHOICES.md).

## Run it

From the monorepo root:

```
pnpm install
pnpm dev spin-rally          # live reload; the real SDK runs in debug mode (tools/darehop-sdk.js)
pnpm release spin-rally      # tests → DareHop build → release/spin-rally-<ver>-darehop.zip → DareHop's 6 checks
pnpm site                    # test portal with every game (play.html?g=spin-rally)
```

Inside this folder: `pnpm test` (rules + every level played by autoplay), `pnpm build` (DareHop build to dist/, scan, and dist-test/ without the SDK line), `pnpm build:pages` (test-site build to dist-pages/ with the SDK as ./__darehop/sdk.js), `pnpm zip`, `pnpm check`.

## DareHop New game form

**Card 1: Basics**

| Field | Value |
|---|---|
| Title | Spin Rally |
| Short description | One-finger 3D table tennis: swipe to smash, win the stars, beat the CPU! |
| Description | Spin Rally is table tennis you play with one finger. Move your bat, and it hits the ball by itself when the ball comes close — swipe up as it arrives to send it deep, swipe sideways to aim, and let it bounce once on your side first. Arcade: 15 levels in 3 worlds (Garden Court, Harbour Pier, Night Rooftop). Win a point to earn a star, lose one and a star drops; collect 2, 3 or 4 stars to clear a level, and win a new bat at the end of each world. Classic: a full match against the computer player on Easy, Normal or Hard, to 7 or 11 points, one game or best of 3. Earn Coins as you play and spend them on 4 more bats or a second chance in Classic. Real 3D table, ball and spin; plays in landscape and portrait. |
| Controls | Move the bat with your finger or the mouse. The bat hits by itself when the ball is near: swipe up as the ball arrives (a faster swipe goes deeper), swipe sideways to aim. To serve, swipe up through the ball. Esc or P pauses. |
| Main category | Sports |
| Tags | table tennis, ping pong, 3d, sports, one finger, swipe, arcade, paddle |
| More categories | Arcade, Casual |

**Card 2: How it plays**

| Field | Value |
|---|---|
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet (checked in desktop Chrome at phone and tablet sizes with touch; play on a real phone and tablet before submitting) |
| Languages in the game | en |

**Card 3: Audience**

| Field | Value |
|---|---|
| Age rating | Everyone |
| SDK version | 1.0 |

**Cover:** `cover.png` (1200 × 675, the ChatGPT cover from the design package) is at the root of the build zip; upload the same file in the form's cover box.

**Coins tab:** type in the packages from [COIN_PACKS.md](COIN_PACKS.md). Ops grants needed for DareHop Coins: `economy.balance.read` and `economy.exchange` (without them Coins stay in the game save).

## Upload steps

1. `pnpm release spin-rally` (repo root) → 6/6.
2. DareHop developer console → New game → fill the form above → **Save and upload a build**.
3. Upload `release/spin-rally-0.10.0-darehop.zip`; wait for the 6 checks (all pass).
4. Coins tab: add the packages from COIN_PACKS.md.
5. Open the preview, play one arcade level and one classic match, then send for review.

## Testing levels and rounds

Run `pnpm dev spin-rally` and open the printed address, or the test site (`…/play.html?g=spin-rally`), or the playable test link (the `-test.zip` build). The switches below work there and in DareHop's preview; **for real players on DareHop they are ignored**, so a real save never changes.

| Switch | What it does | Example |
|---|---|---|
| `?unlock` | every arcade level open in Level Select; the save is not changed | http://localhost:5173/?unlock |
| `?level=N` | start straight in arcade level N (1–15) | http://localhost:5173/?level=11 |
| `?mode=classic` | start straight in a classic match; add `&diff=easy\|normal\|hard` and `&games=1\|3` | http://localhost:5173/?mode=classic&diff=hard&games=3 |
| `?autoplay` | your bat plays itself (it moves to where the ball will be and swings at a random safe spot), so a level or match plays to the end | http://localhost:5173/?level=15&autoplay |
| `?speed=N` | run time N times faster (1–8) | http://localhost:5173/?level=15&autoplay&speed=8 |
| `?seed=N` | the same CPU and the same random shots every time | http://localhost:5173/?level=7&seed=42&autoplay |
| `?bg=flat` | lighter graphics for slow computers (pixel ratio 1, no shadows, no antialias) | http://localhost:5173/?bg=flat |

Combine them: `http://localhost:5173/?unlock&level=12&autoplay&speed=4`. Where a page can't take a query (the hosted test link), use the hash form with dashes: `#level-12-autoplay-speed-4`, `#classic-hard-games-3-autoplay`, `#unlock`, `#seed-42-flat` (reload after changing it).

**Console helper** (browser console, `window.__pong`):

```
__pong.goto(7)          // start arcade level 7
__pong.classic()        // classic match with the current settings
__pong.win()            // win the level or match now
__pong.lose()           // classic: lose the match now (shows Second chance); arcade: a point to the CPU (arcade can't be lost)
__pong.point('you')     // one point to you (or 'cpu')
__pong.autoplay(true)   // autoplay on or off mid-game
__pong.speed(4)         // time x4
__pong.unlockAll()      // open every level in Level Select (save unchanged)
__pong.setCoins(1000)   // set your Coins
__pong.resetSave()      // back to a new save
__pong.save, __pong.match, __pong.app   // the save, the running match, the app
```

**Reset the save:** `__pong.resetSave()`, or How to play → Reset game data. In DareHop's debug mode `DareHop.debug.clearStorage()` also clears it; on the test link the save is `localStorage["spin-rally:save"]`.

**What `pnpm test` checks:** the doc's test cases (stars per point and the 2/3/4/5 targets, swing power → landing depth, out / double bounce / net points, serve order every 2 points and every point from 10–10, win by 2, the rubber band ±0.025 per point capped at ±0.25, world-final bat, Coin rewards, second chance), that every aimed shot lands where it was aimed and clears the net, and that all 15 arcade levels (3 seeds each) and a best-of-3 classic match per difficulty are played to the end by autoplay. It can't judge fun, swipe feel or difficulty: those need a hand playtest on a phone and a computer. `scripts/sim.ts` (`npx tsx scripts/sim.ts human`) gives a rough difficulty curve with a slower, human-like autoplay.

## Folders

- `src/core` — rules, ball physics in metres, CPU, autoplay, content, save (no Three.js; runs in Node)
- `src/render` — Three.js stage (table, bats, three worlds built from code shapes), palette, synth sounds
- `src/ui` — HTML/CSS screens and popups over the canvas
- `src/platform` — DareHop SDK 1.0 wrapper with local fallback, saves with coinsDelta, Coins
- `src/test-tools` — URL switches and the `__pong` helper
- `scripts` — postbuild scan, zips, DareHop's checks.ts, tuning sim
- `public/art/` — UI art used by the game (bats, coin, world badges, stars, round buttons), sized down from the design package
- `art/source/` — the full ChatGPT design package: screen mockups (SVG sources), asset manifest and its README
- `art/LICENSES.md` — licences
