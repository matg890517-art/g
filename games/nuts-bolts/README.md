# Nuts & Bolts

A screw-puzzle game for DareHop, built from the *Nuts & Bolts Screw Puzzle — Game Logic Requirements*
doc. Tap a screw to lift it, tap an open hole to put it there. A plank held by two or more screws is
frozen, with one it swings, with none it falls. Drop every plank before the timer runs out (Time levels) or within the move limit (Move levels).
100 original levels.

Plain HTML and JavaScript, no build step, no outside requests. Physics is [Matter.js](vendor/matter.min.js)
0.20.0 (MIT), the font is Baloo 2 (SIL OFL), sound effects are synthesised with Web Audio, and the
background music is 4 MP3 loops in `assets/music` (see Music below). All UI art is cut from
our own art kit (`assets/ui`); planks are drawn in code in the same style. Nothing from the Unico Studio
reference pack ships in this build.

## Run

From the repo root: `pnpm dev nuts-bolts` (http://127.0.0.1:5183, serves `/__darehop/sdk.js` from
`tools/darehop/sdk.js`), `pnpm release nuts-bolts` (tests → DareHop build → zip → DareHop's 6 checks).
Inside `games/nuts-bolts`:

```
pnpm test                # board rules vs. the doc's acceptance tests (node --test)
pnpm build               # dist/ for DareHop; pnpm build:pages → dist-pages/ for the test site (ships the SDK)
pnpm test:levels         # every level: holes, overlaps, a bot clears it (slow, ~1 min)
node tools/levelgen.mjs  # regenerate src/levels.js: 10 chapters x 10 template levels (see Levels)
```

The game is plain ES modules: Vite only serves it and copies `index.html`, `style.css`, `src/`, `assets/`
and `vendor/` into the build as they are (`vite-ignore`), so nothing is bundled.

Outside DareHop the game runs on its own and saves to `localStorage` (`nuts-bolts:save`); the Diamond
Shop then says to open the game on DareHop, and no ads are offered.

## Testing every level

- **Test site:** `play.html?g=nuts-bolts&unlock&level=N` on the repo's test portal.
- **URL switches:** `?unlock` opens all 100 levels, `?level=N` starts level N. Console helper: `window.__nb`.
- **Dev tools** (level select): **Unlock all** and **+100 💎** (diamonds for boosters and continues).
- Switches and dev tools work everywhere except DareHop's player site (SDK environment `portal`): on in
  `preview` (console preview, the test portal), in `test` (localhost) and without the SDK.
- **Automatic checks:** `pnpm test:levels` (every level: holes, overlaps, a bot clears it) and
  `node tools/modecheck.mjs` (the solver finds a solution within each Move level's limit).

## Release on DareHop

```bash
pnpm release nuts-bolts     # → games/nuts-bolts/release/nuts-bolts-1.4.0-darehop.zip (6/6 checks)
```

The zip has `index.html` at its root with `style.css`, `src/`, `assets/` and `vendor/` (about 2.9 MB unpacked,
2.7 MB zipped). The build fails if a text file holds an `http(s)://` address, which DareHop's upload check would reject.

1. Developer console (:3001) → **New game**, and fill the first form with:
   - Title: `Nuts & Bolts`
   - Short description: `Unscrew the bolts and drop every plank. 100 cartoon screw puzzles against the clock.`
   - Description: `Tap a screw to lift it and tap an open hole to put it back in. A plank held by two screws stays put, with one it swings, with none it falls. Clear the board before the timer runs out; Time and Move challenges alternate; finish fast or in few moves for 3 stars. Planks stack, so plan which screw to free first. Stuck? Undo, Unscrew, Hammer and +1 Hole boosters help; you start with 3 of each and can buy more with diamonds.`
   - Controls: `Tap or click a screw to lift it, then tap an open hole to place it. Tap the screw again to put it back. Esc or the pause button pauses.`
   - **Main category** — Puzzle
   - **More categories** — Physics, Brain, Strategy, Casual, Touch Friendly, Difficult
   - **Tags** — nuts and bolts, screw puzzle, unscrew, wooden planks, physics puzzle, logic, bolts, timed puzzle
   - Orientation: `both` · Devices: `desktop`, `mobile`, `tablet`
   - Languages: `en`, `es`, `fr`, `de`, `pt` (the game also speaks `tr` and `ru`, which the form does not list yet)
   - Age rating: `everyone` · SDK version: `1.0`
   - Cover: upload a cover image, or pick a placeholder colour until one is made
2. **Coins** tab: add the diamond packs (JSON in [COIN_PACKS.md](COIN_PACKS.md)). Diamonds are this game's DareHop Coins, so each pack is a Coin
   package priced in Credits (100 Credits = $1; DareHop allows 6 packages per game by default):

   | Title | Credits | Diamonds | Bonus | Buys |
   |---|---|---|---|---|
   | Pocket of Diamonds | 99 | 150 | – | 3 boosters, or 2 continues |
   | Toolbox of Diamonds | 549 | 900 | +8% | 18 boosters, or 12 continues, or 9 Hammers |
   | Workbench of Diamonds | 1,199 | 2,100 | +16% | 42 boosters, or 28 continues, or 21 Hammers |
   | Warehouse of Diamonds | 2,599 | 5,100 | +30% | 102 boosters, or 68 continues, or 51 Hammers |

   Each price is exactly the Credits in one DareHop Credit pack ($0.99 = 99, $4.99 = 549, $9.99 = 1,199,
   $19.99 = 2,599 at 100 Credits per dollar, with DareHop's pack bonuses), so nothing is left over. Diamonds
   are multiples of the game's prices: Undo, Unscrew, +1 Hole 50, +1 min / +5 moves 75, Hammer 100 (a win
   pays 5, new players get 50 once). Prices live in DareHop, not in the game: change them any time, and
   recheck them if ops changes the Credit rate or the Credit packs.
3. Upload `release/nuts-bolts-1.4.0-darehop.zip`, wait for the checks, submit for review.
4. Ops console (:3002) → review and approve, and grant `economy.balance.read` and `economy.exchange`
   (without them every player uses the game's own diamonds, and the shop shows no packs).

## Code

| File | Role |
|---|---|
| `src/board.js` | The rules with no drawing: setup, depth, covered screws, hole validity (±2 px), pins, physics re-evaluation, boosters, undo snapshots. Runs in the browser and in Node. |
| `src/geom.js` | Board size, grid, shape distance functions |
| `src/game.js` | One level being played: taps, lift/place animations, timer, moves, boosters, undo stack, stars, dead-end checks, rest hints, tutorial hand |
| `src/solver.js`, `src/solver-worker.js` | "No way out!": proves a dead end in a background worker (the same board code as the game) |
| `src/render.js` | Canvas: board frame, holes, planks (cached per plank), screws, hammer, chips, per-level zoom |
| `src/main.js` | Screens, portrait/landscape layout, popups, diamonds, saving, DareHop hooks |
| `src/platform.js` | **The only file that talks to the DareHop SDK** (adapted from Headcount Rush): save, Coins and diamond packs, play time, pause, mute |
| `src/save.js` | Save fields and defaults |
| `src/audio.js` | Synthesised sound effects; plays the background music loops |
| `assets/music/` | `menu`, `play_a`, `play_b`, `hurry` MP3 loops + `music.json` (loop points) |
| `tools/music/` | `build_music.py` and the 4 source MIDI files the loops are rendered from |
| `src/i18n.js` | UI text: en, es, fr, de, pt, tr, ru |
| `src/levels.js` | Generated levels |
| `tools/levelgen.mjs` | Level generator; a bot plays each candidate with the real board code and the win rate picks the level |

## Music

Four loops, picked from the team's `jumper3d_bgm_10` MIDI pack (Dec 2026), edited and rendered by
`python3 tools/music/build_music.py` (needs mido, fluidsynth, ffmpeg) with the FluidR3_GM soundfont (MIT):

| Loop | Source | Changes | Plays |
|---|---|---|---|
| `menu` | 01_SunnyJump | 128 → 112 BPM, electric piano → marimba, softer hi-hats | Home, level select, end screen |
| `play_a` | 03_CloudHop | 118 → 100 BPM, celesta → marimba, hi-hats → wood block, softer drums, no crashes | Levels in chapters 1, 3, 5, 7, 9 |
| `play_b` | 08_SkySlide | 124 → 100 BPM, hi-hats → wood block, softer drums, no crashes | Levels in chapters 2, 4, 6, 8, 10 |
| `hurry` | 06_CandyRun | 136 → 140 BPM, slap bass → finger bass, a ticking clock added | Time levels, last 20 s |

- The level loop keeps playing from level to level. It drops to 40% under any popup and to 15% after a
  win or fail, so the jingle is heard. Buying time switches back from `hurry`.
- Loops are seamless: each MP3 holds the loop plus 0.5 s of its own end before and its start after it,
  and Web Audio loops exactly `[start, start + loop]` from `music.json`.
- The Music toggle and DareHop's mute and pause control the music; files load on the first tap.
- The MIDI pack must be ours to ship (it came from the team). FluidR3_GM: MIT licence, credit Frank Wen.

## Rules implemented (doc section → where)

- REQ-SETUP-1..8, REQ-LOOP-1..6, REQ-PLACE-1..6, REQ-PHYS-1..6 → `board.js`, `game.js`
- REQ-END-1..3, REQ-TIME-1..2, REQ-BOOST-1..4, REQ-UNDO-1..5, REQ-PROG-2..8 → `game.js`, `main.js`
- Economy: start 50 diamonds, +5 per win, +1:00 for 75. Boosters: see below.

### Quirk decisions (doc section "Quirks in the original")

| # | Decision |
|---|---|
| Q1 | Physics is evaluated from the start; every generated plank starts with 2+ screws, so nothing moves until the first move |
| Q2 | Fixed: the depth rule applies to every plank–screw pair |
| Q3 | Changed in 1.1.0: no ad code of our own; DareHop's ads through the SDK (see DareHop ads below) |
| Q4 | Removed: no drill-locked hole; the Drill slot is the "+1 Hole" booster |
| Q5 | Fixed: Hammer hits the topmost plank |
| Q6 | Changed: an armed booster can be put away (X on the banner, or tap it again); it is only used up when it acts |
| Q7 | Added: "No way out!" popup, only on a **proven** dead end (see Dead ends below) |
| Q8 | Fixed: one zoom rule — each level is framed to its own layout, both orientations |

### Other choices

- The game opens on the Home screen (as in the art mockups), not straight into a level (REQ-PROG-1). Play goes to the furthest level.
- **Level modes** (`src/modes.js`), repeating every 10 levels: x1–x3 **Time**, x4–x5 **Move**, x6–x8 Time,
  x9–x0 Move. Level tiles are blue with a stopwatch (Time) or orange with a screw (Move); an intro card before
  each level (except the tutorial) shows "Time Challenge" / "Move Challenge", the limit and the 3★ target. The
  top-bar pill shows the stopwatch and the time left ("1:24"), or a screw and the moves left ("11"), both
  counting down and flashing red near the end.
- **Help in game:** a "?" button next to Pause, and "How to play" in the pause menu, open the help pages (close
  with X at any page, Back / Next, or tap a dot to jump):
  the basics (animated), swings, the two challenges, stars, boosters and what to do when stuck. 7 languages.
- **Limits:** Time levels clamp(40 s + 12 s per plank, 1:00, 4:00), no move limit. Move levels
  max(screws + max(2, round(screws × 0.3)), 3 moves per plank), no timer; a move is moving one screw,
  boosters never spend one. (Screws are shared, ~1.4 per plank, so the screw rule alone gave only ~1.8 moves
  per plank; the solver could win with that, people need room.)
  `tools/modecheck.mjs` runs the solver on every level (capped at the move limit on Move levels); a Move
  level the solver proves can't be won within its limit gets `slack` moves in `src/levels.js` (none needed
  since the 3-moves-per-plank rule).
- **Stars:** Time 3★ with ≥ 50% of the time left, 2★ ≥ 20%; Move 3★ with ≥ 20% of the moves left, 2★ ≥ 5%;
  1★ for any win. Bought time or moves don't count as left. −1★ per booster used (toast "−1 ★"), minimum 1★.
- **Continue:** time runs out → "+1 min" for 75 💎; out of moves → "+5 moves" for 75 💎; not enough diamonds →
  the diamond shop. No free uses. Closing the popup fails the level.
- **Dead ends ("No way out!"):** once the board has been still for ~1 s, a background worker runs
  `src/solver.js` on the position: it tries every legal move (likeliest first), lets the board settle, and
  continues until it finds a win or has visited every reachable position. Only a **proof** opens
  "No way out!" (Restart, both modes). Its X goes back to the board with a banner "No way out: use a booster
  or restart.": a booster (Undo, Unscrew, Hammer, Drill) may still save the level; it costs a star as usual.
  Any move, undo or booster clears the banner and the position is checked again. Out of time, a board still moving, or anything not settling gives
  "unknown" and nothing happens, so a solvable level never auto-fails. No legal move at all is a dead end
  without the solver. The solver assumes the player waits for the board to settle between moves.
- **Rest hint:** a loose plank lying on screws for 3 s gets a soft, pulsing outline. That's a hint, not a
  failure: moving one of those screws usually drops it.

### Boosters

| Booster | Does | Price when the counter is empty |
|---|---|---|
| Undo | Takes back the last move (plays it in reverse) | 50 💎 |
| Unscrew | Armed: removable screws wiggle; tap one: the screwdriver flies to the screw (which stays seated), twists it out, then both fly off together with a sparkle trail | 50 💎 |
| Hammer | Armed: planks flash; tap one: the hammer turns around its handle's end, winds up, strikes the tapped spot (stars, chips, dust, a 4 px shake) and recoils | 100 💎 |
| +1 Hole | Armed: free grid spots glow; tap one: a drill drops in, spins ~600 ms with smoke and chips, lifts away, and the hole fades in with a dust ring | 50 💎 |

Each effect lasts at most about 1 s and blocks taps while it plays; all timings are in `FX` in
`src/game.js`. With the system's "reduce motion" setting, there is no screen shake or drill jitter.

Each booster has a counter in the save (`boosters`), 3 of each for a new player, kept across levels.
The counter is always used first and diamonds are never charged while it is above 0. A counter only goes
down when the booster acts, so putting an armed booster away costs nothing. At 0 the badge shows a green
"+": tapping it offers "Buy 1 … for N 💎", which pays, adds 1 to the counter and uses it; without enough
diamonds the Diamond Shop opens.

### Screws and collisions

Screws work like the genre's best-known game: a screw always sits **on top of the stack it goes through**.
A starting screw pins every plank whose wood is under it (each gets a hole there), so one screw can hold
two, three or more stacked planks. No plank may cover a screw it doesn't pin (the hidden-screw rule): the
generator and `tools/checklevels.mjs` check it, and the board logs a warning if a level breaks it.

Planks never collide with each other, and never pass through a screw they aren't pinned by, including
every screw placed during play. Physics runs 3 substeps per frame at 1.25× real time (`SPEED` in
`src/board.js`; screw and booster animations are 1.25× faster too), and a plank's drawn edge is its
collision edge, so a plank resting on a screw touches it without sinking in (a unit test checks ≤ 2 px).
Wood and screws have no bounce (restitution 0) and a little friction, like wood on steel (μ = 0.3, our own
Coulomb friction in `contactFriction`: Matter's friction made planks creep along screws at a slow constant
speed). A plank leaning lightly on a screw slides past it almost freely; a plank lying across two screws stays
put. The simulation can balance a plank perfectly where real wood can't (an upright post on its last screw, a
plank on a screw tip): when a plank with no screw, or one screw and its weight not hanging below it, has been
almost still for 0.3 s it gets a tiny push toward its heavy side (`tip`), so an unstable balance topples.
No push when it already rests on a screw on that side (leaning on it like a ladder, or across two screws): `tip`
turns the plank a hair that way in a test and skips the push if that presses it into a screw. At most 3 pushes
per plank between two moves; moving again does not re-arm them. The same every time (no Math.random), so undo,
replays and the level bot all see the same thing. Pushes are small (0.17-0.5 degree per step). A loose plank
also loses 4% of its sideways speed each step (`DRAG_X`): it no longer glides slowly across a screw top like on
ice, and a plank that hits a screw while falling swings off it and falls mostly down instead of being flung
sideways. (Before 1.0.9's fix, a plank leaning on a screw was pushed
into it, bounced off, and every bounce re-armed the pushes: it rocked forever or toppled over the screw.)
- Win and Fail popups ignore Escape; gameplayStop fires the moment the last plank is gone.
- `?level=N` opens a level directly, `?unlock` opens every level (not on DareHop's player site).

### Screw animation

Each screw is three layers: shadow, shaft (the thread of `screw_side.png`, cropped to the visible height) and head (`screw.png`). All timings are in `ANIM` in `src/game.js`: up 180 ms, travel 350 ms (on an arc 20 px high), down 200 ms, squash 90 ms, lift 28 px. Cancel screws it back into the same hole; Undo plays the last move in reverse. Taps are blocked while a screw animates.

### Levels

100 levels in **10 chapters of 10**. Every slot has its own hand-authored template (a silhouette made of
backbone planks with colours that support the picture) and its own bot win-rate band. Levels are never
sorted: a slot keeps its identity, and a candidate that misses its band is tweaked or rebuilt.

| Levels | Chapter | Templates | Boss (x0) |
|---|---|---|---|
| 1–10 | Workshop basics | tutorial, pair, vee, tee, zig, stack, ladder, X, box | plus/cross |
| 11–20 | Frames & letters | L-shape, frame, I, window, T, L, H, N, X | A |
| 21–30 | Simple pictures | arrow, house, diamond, fish, reveal-hole, star, tree, arch | big star |
| 31–40 | Tight workshop | wrong-pin, lattice, gate, stairs, 3-pin bridge, comb, zigzag, H | one-hole chain |
| 41–50 | Creatures & objects | cat, bird, boat, fish, cup, key | heart |
| 51–60 | Metal + wood (grey/blue = iron, yellow = brass) | girder, gear, crane, house, arrow, robot, diamond, A | iron arch |
| 61–70 | Precision swings | trap hole, pendulums, chandelier, seesaw, clock, mobile | big swing |
| 71–80 | Big pictures | hidden hole, wifi, robot, big arch, big tree, big house | castle |
| 81–90 | Master locks | key screw, weave, chain, padlock, safe | vault |
| 91–100 | Showcase finale (L95 breather) | star, bird, fish, robot, house, tree, boat, cat, wifi | crown |

Inside a chapter x1–x2 are open, x5 is mid, x9 is the chapter's hardest regular level and x0 the boss;
the next chapter starts easier than the boss. Designed mechanics: L1–5 lift, place, first swing · L6 one
screw through two stacked planks · L11 first L-shape · L15 first letter · L25 a swing reveals a hidden
hole · L31 the wrong pin swings a bar over the hole you need · L35 a long bar on 3 pins · L40 one free
hole · L51+ 2 holes by default · L61 a trap hole (fill it early and the bar jams on it) · L71 a hole hidden
under the top plank · L81 a key screw through stacked planks to free first.

Templates and the per-slot recipe (template, plank / layer / pin / hole ranges, band, boss) are in
`tools/templates.mjs`. `tools/levelgen.mjs` keeps a template's backbone, adds filler planks along the
silhouette, places screws (Poki-style: preferring spots where planks cross, so one screw pins the
stack) and free holes (out of the planks' fall paths), and checks each candidate with the real board code:

1. **No hidden screws:** every plank within 4 px of a screw's head is pinned by it.
2. **Clearance:** at load no plank is within 4 px of a screw or hole it doesn't own (a designed hidden
   hole may sit fully under a plank).
3. **Falls off:** each plank, with its screws removed, falls off the board (screws it lands on are
   removed too, up to 4 rounds).
4. **Can fall at all:** the number of open holes never changes, so a plank pinned n times needs n − 1
   free holes at once; the generator keeps every plank at most F (vertical bars) or F + 1 pins, F = holes.
5. **Solvable:** a bot clears it at least twice without boosters; no lock holes (+1 Hole replaces them).
6. **Designed mechanic works** (L6, L31, L35, L61, L81), simulated with the real physics.
7. **Band:** the bot's win rate lands in the slot's band; otherwise holes, filler, pins and screw sharing
   are tweaked and the level is rebuilt from a new seed (the closest valid one is kept and flagged).

The chapter table's "screws" ranges count screw-plank pins: with shared screws the number of screws is
lower. `tools/levels-report.md` lists every level's template, boss flag, planks, layers, screws, pins,
holes, bot win rate against its band (⚠ barely / ✗ outside), moves, mechanic check and rejected seeds.

```
node tools/levelgen.mjs              # all 100 slots (~1 hour on 2 cores; resumes if stopped)
node tools/levelgen.mjs --slot=25    # rebuild one slot, keep the others
node tools/levelgen.mjs --chapter=3  # rebuild levels 21-30
node tools/checklevels.mjs           # independent check: hidden screws, clearance, falls, bot clears it
```

## DareHop

| Call | When |
|---|---|
| `game.loading()`, `init()` | Boot. DareHop's mute and language win over the game's own. |
| `storage.get/set("progress")` | Load at start; one save per level end, with `coinsDelta` for players with DareHop Coins |
| `game.gameplayStart/Stop()` | Play time (DareHop keeps no rounds or scores since 1.3.0; stars and levels stay in the game's save). Playing only after the first tap, with no popup open, no DareHop pause and the level not over (T16); sent only on a change |
| `economy.getCoins/getPackages/buyPackage` | Diamonds are DareHop game Coins; the shop lists the console's packages |
| `ads.break`, `ads.rewarded` | See DareHop ads below |
| `analytics.event` | `level_start`, `level_complete`, `level_fail`, `level_quit`, `booster_popup`, `booster_buy`, `booster_use`, `coin_purchase`, `ad_break`, `ad_reward` |
| `player.login()` | Only from the Diamond Shop: a guest who opens it sees **Log in** in place of the packs (see Login below) |
| `on("pause"/"resume"/"settings"/"player")` | Freeze and silence; mute/language; reload prompt. Listened to from the first moment of loading |

**Diamond Shop.** Diamonds are this game's DareHop Coins. A signed-in player whose game has the
`economy.balance.read` and `economy.exchange` grants sees the Coin packages from `economy.getPackages()`
with their Credit price; buying goes through `economy.buyPackage()` (DareHop shows its own dialog), the
diamonds are added only when DareHop confirms, and a save follows. Errors show as a toast. A guest sees
"Log in to use diamonds" and a **Log in** button in place of the packs. New players with DareHop Coins get the
50-diamond welcome gift once, in their first save.

**Login** (1.2.0, SDK 1.3; 1.4.0: like Poki and CrazyGames). There is no other Log in in the game (DareHop's own
bar has one). A guest who taps the diamond counter or opens the Diamond Shop sees "Log in to use diamonds" and a
**Log in** button in place of the packs (`platform.login`); it is not shown where DareHop can't log players in
from a game. Closing DareHop's login window just leaves the message. The game saves first and writes nothing while the window is open or
after a login: DareHop then moves the guest save to the account (only when the account has none) and starts the
game again. At that start the diamonds of the save go to the DareHop balance, in the same write that sets them
to 0 in the save, so they count once. `ownCoins: true` in the save says that all its `coins` are the player's
own; older saves lack it, and of those only what is above the 50 start diamonds moves, because those 50 may
already be in the balance. Opening and closing the game without playing writes no save. Try it: `pnpm dev
nuts-bolts`, then open it with `?darehop_player=guest`.

**Pause and mute.** DareHop's pause stops the level, the buttons, keys and taps, and the audio context (music
waits where it is); mute does the same to the sound only. The last event always wins (`apply()` in `src/audio.js`).

**DareHop ads** (1.1.0, `src/offers.js`). DareHop plays the ads and pauses and mutes the game meanwhile; the
game holds no ad network code. Nothing is offered on hosts without ads or without the SDK.

| Ad | Where | Limits |
|---|---|---|
| Break | Next (Win popup), Retry (Failed popup) | Only after 20 s or more of play in that level; DareHop keeps at least 2 minutes between them. The next level always starts |
| Continue | **Watch ad · +1:00** / **+5** in Out of Time / Out of Moves | Once per attempt, from the first time. Only by ad: while it is offered the window has no diamond price (1.4.0); after it, the 75-diamond continue is back |
| Diamonds | **Watch ad · +25** in the Diamond Shop | 10 minutes apart, 5 per local day, kept in the save |

A reward comes only for an ad watched to the end. Every reward ad waits **2 minutes** after the last one watched
to the end (1.4.0, `REWARD_AD_WAIT_MS`, `rewardAdAt` in the save; shared by both ads, the diamond ad keeps its
10 minutes too). Meanwhile the button is greyed and shows "Next ad in m:ss". A closed-early ad or no ad gives
nothing, starts no wait and shows a short line.
