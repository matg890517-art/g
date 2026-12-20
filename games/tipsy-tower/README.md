# Tipsy Tower — v1.6.0

A 3D rolling-block puzzle for DareHop (our own game in the Bloxorz genre): tip a two-block tower across floating tiles and stand it in the glowing hole. 80 levels in 4 worlds, thin ice, buttons, plates, bridges and a split pad. Three.js + TypeScript + Vite, HTML overlay for menus, built on the DareHop game shell 1.0. Art: the owner's UI kit and block sheets (`art/`), cut into sprites by `tools/cut-sprites.mjs`, plus code-drawn 3D textures.

## In the games monorepo

From the repo root: `pnpm install`, then `pnpm dev tipsy-tower` (live reload), `pnpm site` (test portal at http://localhost:8080 with the fake DareHop host), `pnpm release tipsy-tower` (tests → DareHop zip → 6 checks). Test site: https://matg890517-art.github.io/g/play.html?g=tipsy-tower (add `&unlock&level=9&autoplay&speed=4`). Release: tag `tipsy-tower@<version>`. Versions: [CHANGELOG.md](CHANGELOG.md).

## Run it (inside this folder)

```bash
pnpm install
pnpm dev        # http://localhost:5173  (the DareHop SDK runs in test mode here: signed in, with 1,000 Coins)
pnpm test          # rules + plays every level / round
pnpm release       # build + test + zips in release/ + DareHop's 6 checks
```

`release/` gets two zips:

| File | What it is |
|---|---|
| `tipsy-tower-1.6.0-darehop.zip` | Upload this to DareHop (index.html at the root) |
| `tipsy-tower-1.6.0-source.zip` | This source, without node_modules |

To playtest, use the test site: https://matg890517-art.github.io/g/play.html?g=tipsy-tower

## DareHop New game form

Values to type into the developer console's **New game** form (from `darehop.json`; `npm run form` prints this table and checks the limits).

| Field | Value |
|---|---|
| **Card 1: Basics** |  |
| Title | Tipsy Tower (11/60) |
| Short description | Tip a wobbly tower across floating sky tiles and stand it up in the glowing hole. (81/140) |
| Description | Tipsy Tower is a 3D rolling-block puzzle. Your tower is two blocks tall: every move tips it over onto its side or back up on its end. Roll it across floating stone tiles and drop it, standing upright, into the glowing hole.<br><br>80 hand-checked levels in 4 worlds teach one idea at a time, then mix them: narrow paths, round buttons and square plates that open wooden bridges, thin ice that breaks under a standing tower, and a twin pad that splits the tower into two cubes you steer one by one until they join again.<br><br>Every level has a shortest route. Match it for 3 stars. Undo is always free, the first hint on each level is free, and after 5 tries you can skip a level and come back later. (677/4,000) |
| Controls | Keyboard: arrow keys or WASD tip the tower. Space or Tab switches cubes after a split. Z undo, R restart, H hint, Esc pause.<br>Touch or mouse: swipe on the board, or use the on-screen arrows. Tap a cube to pick it. (212/1,000) |
| Main category | Puzzle |
| More categories | 3D, Brain, Strategy, Difficult, Casual, Touch Friendly |
| Tags | rolling block, block puzzle, spatial reasoning, logic, floating platforms, bridges, 3d puzzle, switches |
| **Card 2: How it plays** |  |
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet |
| Languages in the game | en (English) |
| **Card 3: Audience** |  |
| Age rating | Everyone |
| SDK version | 1.0 |
| **Cover** |  |
| Image | `public/cover.png` (also at the build root as cover.png, so it is used even if the form's image is left empty) |

## Upload steps

1. Developer console → **New game** → fill the form above → **Save and upload a build**.
2. Upload `release/tipsy-tower-1.6.0-darehop.zip`. The 6 automatic checks run (structure, size, SDK, network, forbidden code, store page); `npm run release` already ran the same checks locally.
3. Open **Preview** and play one level: pause the tab, mute in DareHop, check the game stops and goes silent.
4. Coins tab: type the packages from [COIN_PACKS.md](COIN_PACKS.md) (games with Coins). Ask ops for the grants `economy.balance.read` and `economy.exchange`; without them Coins stay in the player's save.
5. Send to review.

## Testing levels and rounds

Run `npm install` then `npm run dev`, open http://localhost:5173. Switches can be combined. They also work on the test site and in DareHop's preview, and are ignored for real players on DareHop, so a real save never changes.

| Switch | Does | Try it |
|---|---|---|
| `?unlock` | every level open in Level Select (the save is not changed) | http://localhost:5173/?unlock |
| `?level=N` | start straight in level N | http://localhost:5173/?level=9 |
| `?autoplay` | the solver's shortest route from wherever the tower is, level after level | http://localhost:5173/?autoplay |
| `?speed=N` | time N× faster (1–8) | http://localhost:5173/?autoplay&speed=4 |
| `?seed=N` | not used: Tipsy Tower has no randomness | http://localhost:5173/?seed=7 |
| `?bg=flat` | plain background for slow computers | http://localhost:5173/?bg=flat |
| `?edit` | level editor (see "Level editor" below) | http://localhost:5173/?edit |
| `?darehop_player=guest` | SDK test mode: a guest, so Coins stay in the save and the Coins popups show "Log in to use Coins" in place of the packs | http://localhost:5173/?darehop_player=guest |

Combined: http://localhost:5173/?unlock&level=9&autoplay&speed=4

**Console** (F12): `__blox.help()` lists everything.

```js
__blox.goto(5)        // open level 5
__blox.win()          // finish the current level now
__blox.lose()         // fail it
__blox.unlockAll()    // open every level in the save
__blox.setCoins(500)  // set Coins
__blox.resetSave()    // delete the save and reload
__blox.state()        // what the game is doing
__blox.pause(); __blox.resume(); __blox.mute(); __blox.unmute()   // DareHop's events
__blox.solve()        // shortest route from here, e.g. "R D D R0 L1" (digit = which cube)
__blox.move("R")      // one move; __blox.move("U", 1) moves cube 1 after a split
__blox.swap()         // switch cubes
__blox.memory()       // renderer memory and draw calls (should not grow across restarts)
__blox.editor()       // open the level editor
```

**Reset the save:** `__blox.resetSave()`, or `DareHop.test.clearStorage()` in test mode, or clear the site data.

**Signed-in player with DareHop Coins:** the default in test mode (fake Coins and two demo packages). The "Test mode" label in the corner changes the player, the login, purchases and ads.

**`npm test` checks:** the requirements doc's test cases 1–10 (rolls, falls, ice, soft/heavy switches, toggle/open/close bridges, split, swap, join, goal, stars) on small boards; every one of the 80 levels is finished by the solver and replayed through the game's own `move()`; each level's `best` is the true shortest route; the shell's save, Coins, conflict, pause and switch rules; the editor's export → import gives back every level unchanged.
**It can't check:** whether a level is fun or fair, difficulty curve, feel and art. Those need a hand playtest.

## Level tools

```bash
npx tsx scripts/levels.ts        # solve all 80: moves, states, which features the route uses; flags a wrong best
npx tsx scripts/levels.ts 12     # one level
npx tsx scripts/reach.ts 12      # map of where the tower can stand (S) or lie (x)
npx tsx scripts/gen.ts 7 12 9 "sht" 3000 24   # search a 12×9 level with a soft + heavy toggle switch, ~24 moves
```

The search throws out decoration: every switch, bridge and ice field must change the shortest route.

## Level editor (`?edit`)

http://localhost:5173/?edit (also on the test link, e.g. `play.html?g=tipsy-tower&edit`). A test tool: off for real players on DareHop.

- **Load…** an existing level or start a new one; **W / H** resize (up to 20 × 16); **Trim** removes empty sky.
- Pick a tool (keys 1–0: Floor, Sky, Ice, Start, Hole, Switch, Bridge, Split, Cube 1, Cube 2) and click or drag on the grid. Switch and Bridge show a row to pick the number / letter. The 3D view beside the panel follows every change.
- Each switch: soft or heavy, toggle / open / close, and the bridge letters it works. Tick the bridges that are open at the start.
- **Solve**: shortest route, positions searched, what the route uses (switch presses, split, join, ice); it fills in `best`. **Play** (or Enter): play it with the normal HUD; Pause → Editor goes back. Nothing is saved and no Coins are given.
- **Export**: the level as an entry for `LEVEL_TEXTS` in `src/core/levels.ts`, ready to paste; **Import** reads one back. **Undo**: Ctrl+Z.
- The draft stays in this browser (`tipsy-tower:editor`). A level ships only once it is pasted into `levels.ts` and `pnpm test` passes.

Level text format (`src/core/parse.ts`): `.` sky, `o` floor, `@` start, `G` goal, `~` ice, `1–9` switches (defined as "soft|heavy toggle|open|close <bridges>"), `a–h` bridge cells, `*` split pad, `u` `v` where the cubes appear.

## Coins and help

First clear +20, replay +5, first 3 stars +10 · hints after the free one cost 30, 60, 120 … · Packages: [COIN_PACKS.md](COIN_PACKS.md) · Help rule: one free hint per level then Coins (doubling); skip a level free after 5 fails; no revive (a fall restarts the level and Undo takes back the move); undo always free.

**Ads (SDK 1.2):** a break ad may play between levels (after Next; DareHop paces it), and the Need more Coins popup offers "Watch an ad: free hint" when DareHop shows ads. The Shop and that popup also offer "Watch an ad: +30 Coins", 5 a day and 10 minutes apart (`src/core/coin-ad.ts`). Rewards only for an ad watched to the end. **Ad limit (1.6.0):** 2 minutes between reward ads (free hint and Coin ad share it; `src/core/ad-wait.ts`), counted only after an ad watched to the end; meanwhile the button is greyed with "Next ad in m:ss". The Coin ad keeps its own 10 minutes and 5 a day on top. Closed early or no ad: no reward, a short note, no wait. Locally, `pnpm dev` plays DareHop's 1.5 s pretend ad (test mode); add `?darehop_ads=nofill`, `dismiss` or `off` to try the other outcomes.

**Login (1.6.0, like Poki and CrazyGames):** no Log in button in the game; the DareHop site's bar has one. A guest who opens the Shop, the "+" or the Need more Coins popup sees "Log in to use Coins" and a **Log in** button in place of the Coin packs (`SaveStore.login()`); not where DareHop can't log players in from a game (there the popup stays as before). A cancelled login just closes the popup. The game saves first and writes nothing while the window is open or after a login: DareHop then moves the guest save to the account (only when the account has none) and starts the game again. At that start the Coins in the save go to the DareHop balance, in the same write that sets them to 0 in the save, so they count once. `coins` in the save never holds a copy of DareHop's balance, so this is safe for old saves too.

**Play time (1.5.0):** DareHop keeps no rounds or scores (`game.start`/`game.end` are gone). It counts play time only between `gameplayStart()` and `gameplayStop()`, and a player needs play time to vote for the game. `gameplayStart()` goes at the first move of a level and when play goes on after a pause or menu; `gameplayStop()` at the pause menu, the Coins popups, DareHop's own pause, a hidden tab, the level end (before the break ad) and back to the menus (`Platform.setPlaying` in `src/darehop/platform.ts`). Stars and best moves stay in the game's own save.

**Pause and mute:** one state in `src/darehop/platform.ts` from DareHop's events, the hidden tab and the game's own pause. DareHop's pause stops the frames, the sound, taps and keys; `__blox.state()` shows it (`play.paused`, `play.silent`, `audio.context`, `audio.volume`).

## Files

`src/core/` rules, solver, level text format the 80 levels and the 4 worlds (no Three.js) · `src/editor/` the `?edit` level editor · `src/render/` Three.js world, palette, code-drawn textures, tweens · `src/ui/` HTML overlay, CSS, SVG icons · `src/game.ts` controller · `src/main.ts` boot + `__blox` · `src/darehop/` shared shell · `scripts/levels.ts` (solve/check levels), `scripts/reach.ts` (where the tower can get), `scripts/gen.ts` (level search) · `tools/make-art.ts`, `tools/cover-shots.mjs` (icons, contact sheet, covers) · `art/` exported art + manifest

Choices made without the requirements doc: [CHOICES.md](CHOICES.md).
