# Spin Rally — v0.18.1

One-finger table tennis in real 3D (Three.js + TypeScript + Vite) for DareHop. Built from the Ping Pong Go! study (stage-1 doc: https://claude.ai/artifact/8mvQNvbLA59JtjDmCeTGoX), with our own name, worlds and numbers. The 3D scene is built in code; menus, icons, bats and the cover come from our own ChatGPT design package (`art/source/`). Nothing from the reference ships.

- **Arcade:** 10 worlds × 5 levels (Garden Court, Harbour Pier, Night Rooftop, Snowy Lodge, Canyon Ranch, Palm Beach, Maple Park, Neon Arcade, Moon Base, Grand Stadium), each with its own 3D scene. Win a point +1 star, lose one −1 star (never below 0); reach 2 / 3 / 4 / 5 stars to clear a level. Each world's last level gives a new bat.
- **Game modes:**
  - **Career:** climb the world ranking from #500. A season is 6 rounds against countries that get better each round; wins move you up, losses down; after round 6 a new season starts.
  - **Quick match** (the old Classic): Easy / Normal / Hard, 7 or 11 points, one game or best of 3, win by 2.
  - **Target challenge:** a feeder sends balls; land each return inside a moving ring that shrinks as you score. One miss ends the run.
  - **Bug Squash:** squash bugs walking on the far half in 60 seconds; clearing a wave adds 5 seconds and brings one more bug.
- **30 bats** (looks only): 1 free, 10 world prizes, 19 for Coins (50–1,500). **16 awards** (25 Coins each). **Settings:** sound and 5 swing sensitivities.
- **Coins** are earned by playing; see [COIN_PACKS.md](COIN_PACKS.md).
- **Help:** in Quick match and Career, one free **second chance** per match (takes back the point that lost the match), then 30, 60, 120 Coins. Where DareHop shows ads, one more per match for a watched ad; while that ad button shows, it stands in place of the Coin one (never both). The Coin shop there also has "Watch ad · +30" Coins (5 a day, 10 minutes apart). Both reward ads share a 2-minute wait that starts only after an ad watched to the end; meanwhile the button is grey and says "Next ad in m:ss". Closed early or no ad: no reward, a short line. Break ads only between matches. No Log in button in the game: a guest who opens the Coin shop (the Coin counter) sees "Log in to use Coins" and a Log in button in place of the packs. Arcade levels can't be lost, so they need no help.
- Choices made without the requirements doc: [CHOICES.md](CHOICES.md).

## Run it

From the monorepo root:

```
pnpm install
pnpm dev spin-rally          # live reload; the real SDK runs in test mode (tools/darehop-sdk.js): signed in with 1000 Coins, or a guest with ?darehop_player=guest
pnpm release spin-rally      # tests → DareHop build → release/spin-rally-<ver>-darehop.zip → DareHop's 6 checks
pnpm site                    # test portal with every game (play.html?g=spin-rally)
```

Inside this folder: `pnpm test` (rules + every level played by autoplay), `pnpm build` (DareHop build to dist/ and scan), `pnpm build:pages` (test-site build to dist-pages/ with the SDK as ./__darehop/sdk.js), `pnpm zip`, `pnpm check`.

## DareHop New game form

**Card 1: Basics**

| Field | Value |
|---|---|
| Title | Spin Rally |
| Short description | One-finger 3D table tennis: swipe to smash, climb the world ranking and collect 30 bats! |
| Description | Spin Rally is table tennis you play with one finger. Move your bat, and it hits the ball by itself when the ball comes close — swipe up as it arrives to send it deep, swipe sideways to aim, and let it bounce once on your side first. Arcade: 50 levels in 10 worlds, from Garden Court and Harbour Pier to Snowy Lodge, Neon Arcade, Moon Base and the Grand Stadium. Win a point to earn a star, lose one and a star drops; collect the stars to clear a level, and win a new bat at the end of each world. Career: start at world rank 500 and play seasons of 6 rounds against countries from around the world; every win moves you up the ranking — can you reach number 1? Quick match: a full match against the computer player on Easy, Normal or Hard, to 7 or 11 points, one game or best of 3. Target challenge: land every return inside a moving ring that keeps getting smaller. Bug Squash: squash as many bugs as you can before the clock runs out. Earn Coins as you play, unlock 16 awards, and collect 30 bats. Real 3D table, ball and spin; plays in landscape and portrait; swing sensitivity in Settings. |
| Controls | Move the bat with your finger or the mouse. The bat hits by itself when the ball is near: swipe up as the ball arrives (a faster swipe goes deeper), swipe sideways to aim. To serve, swipe up through the ball. Esc or P pauses. Settings → Swing sensitivity changes how hard a swipe hits. |
| Main category | Sports |
| More categories | Arcade, Skill, 3D, Touch Friendly, Casual |
| Tags | table tennis, ping pong, racket, spin, smash, swipe, tournament, sports |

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

**Cover:** `cover.png` (1024 × 1024, no title, from the ChatGPT cover in the design package) is at the root of the build zip; upload the same file in the form's cover box.

**Coins tab:** type in the packages from [COIN_PACKS.md](COIN_PACKS.md). Ops grants needed for DareHop Coins: `economy.balance.read` and `economy.exchange` (without them Coins stay in the game save).

## Upload steps

1. `pnpm release spin-rally` (repo root) → 6/6.
2. DareHop developer console → New game → fill the form above → **Save and upload a build**.
3. Upload `release/spin-rally-0.11.1-darehop.zip`; wait for the 6 checks (all pass).
4. Coins tab: add the packages from COIN_PACKS.md.
5. Open the preview, play one arcade level, a career round and one run of each challenge, then send for review.

## Testing levels and rounds

Run `pnpm dev spin-rally` and open the printed address, or the test site (`…/play.html?g=spin-rally`). The switches below work there and in DareHop's preview; **for real players on DareHop they are ignored**, so a real save never changes.

| Switch | What it does | Example |
|---|---|---|
| `?unlock` | every arcade level open in Level Select; the save is not changed | http://localhost:5173/?unlock |
| `?level=N` | start straight in arcade level N (1–50) | http://localhost:5173/?level=41 |
| `?mode=classic` (or `quick`) | start straight in a quick match; add `&diff=easy\|normal\|hard` and `&games=1\|3` | http://localhost:5173/?mode=classic&diff=hard&games=3 |
| `?mode=career` | play the save's current career round (add `&games=1\|3`) | http://localhost:5173/?mode=career&autoplay |
| `?mode=target` | start a Target challenge run | http://localhost:5173/?mode=target&autoplay |
| `?mode=bugs` | start a Bug Squash run | http://localhost:5173/?mode=bugs&autoplay&speed=4 |
| `?autoplay` | your bat plays itself (it moves to where the ball will be and swings at a safe spot, or at the ring / nearest bug), so a level, match or run plays to the end. In the Target challenge it plays like a person and sometimes misses, so the run ends | http://localhost:5173/?level=50&autoplay |
| `?speed=N` | run time N times faster (1–8) | http://localhost:5173/?level=50&autoplay&speed=8 |
| `?seed=N` | the same CPU and the same random shots every time | http://localhost:5173/?level=7&seed=42&autoplay |
| `?bg=flat` | lighter graphics for slow computers (pixel ratio 1, no shadows, no antialias) | http://localhost:5173/?bg=flat |


**Console helper** (browser console, `window.__pong`):

```
__pong.goto(7)          // start arcade level 7 (1–50)
__pong.classic()        // quick match with the current settings
__pong.career()         // play the current career round
__pong.target()         // start a Target challenge run
__pong.bugs()           // start a Bug Squash run
__pong.win()            // win the level or match now; challenges: end the run now
__pong.lose()           // match: lose it now (shows Second chance); arcade: a point to the CPU (arcade can't be lost); challenges: end the run
__pong.point('you')     // one point to you (or 'cpu')
__pong.autoplay(true)   // autoplay on or off mid-game
__pong.speed(4)         // time x4
__pong.unlockAll()      // open every level in Level Select (save unchanged)
__pong.setCoins(1000)   // set your Coins
__pong.coins()          // open the Coin shop (from the menus)
__pong.host()           // pause, mute, login and sound state; send events with DareHop.test.emit('pause'), 'resume', 'settings'
__pong.resetSave()      // back to a new save
__pong.save, __pong.match, __pong.app   // the save, the running match, the app
```

**Reset the save:** `__pong.resetSave()`, or Settings → Reset game data. In the SDK's test mode `DareHop.test.clearStorage()` also clears it; on the test link the save is `localStorage["spin-rally:save"]`.

**What `pnpm test` checks:** the doc's test cases (stars per point and the 2/3/4/5 targets, swing power → landing depth, out / double bounce / net points, serve order every 2 points and every point from 10–10, win by 2, the rubber band ±0.025 per point capped at ±0.25, world-final bat, Coin rewards, second chance; career Coins, rank moves and seasons; target ring hits, misses and shrinking; bug squashes, waves and the clock; awards; 30 bats with pictures; saves from 0.10.0), that every aimed shot lands where it was aimed and clears the net, and that all 50 arcade levels (3 seeds each), a best-of-3 quick match per difficulty, 12 career rounds, 3 target runs and 3 bug runs are played to the end by autoplay. It can't judge fun, swipe feel or difficulty: those need a hand playtest on a phone and a computer. `scripts/sim.ts` (`npx tsx scripts/sim.ts human`) gives a rough difficulty curve with a slower, human-like autoplay.

## Folders

- `src/core` — rules, ball physics in metres, CPU, autoplay, content, save (no Three.js; runs in Node)
- `src/render` — Three.js stage (table, bats, target ring, bugs), `envs.ts` (the 10 worlds built from code shapes), palette, synth sounds
- `src/ui` — HTML/CSS screens and popups over the canvas
- `src/platform` — DareHop SDK 1.3 wrapper (ads and login, which only the Coin shop uses) with local fallback, saves with coinsDelta, Coins
- `src/test-tools` — URL switches and the `__pong` helper
- `scripts` — postbuild scan, zips, DareHop's checks.ts, tuning sim, `bat-art.ts` (draws the 22 newer bat SVGs) and `render-art.mjs` (SVG → PNG for bats and world badges)
- `public/art/` — UI art used by the game (bats, coin, world badges, stars, round buttons), sized down from the design package
- `art/source/` — the full ChatGPT design package: screen mockups (SVG sources), asset manifest and its README
- `art/LICENSES.md` — licences
