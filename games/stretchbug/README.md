# Stretchbug v1.7.0

Slide-to-fill puzzle for DareHop. Original levels and art. Title locked Stretchbug.

Built from **Stretchbug — Game Requirements v1** (`/workspace/queue-refs/2026-12-04/longcat-game/GAME-REQUIREMENTS-v1.md`).
Proposed extras implemented in this build (still marked proposed in the requirements): packs of 10, stars, Undo, Hint, Coins, Stuck!, Level Complete, How to Play.

**Levels:** 100 original solver-checked levels in 10 packs of 10. Pack 1 teaches the rules; Packs 2 and 3 (`tools/gen-packs.ts`) stay on small boards (7x7 or less incl. walls) and get harder by the puzzle itself: trap first moves, forced order, usually one winning line. Packs 4-10 (`tools/gen-more-packs.ts`, data in `src/rules/levels-more.ts`) grow from 7x8 to 10x10 and from 10-16 to 17-23 swipes; each pack starts at least as hard as the previous one, levels ramp up inside a pack, and almost every level has one winning line with 2-3 trap first moves.

**Stars:** by help used, not by swipes (every win takes exactly the length of a winning line, so swipes could not rank). 3 stars = no Hint, no Undo, cleared within 3 tries; 2 stars = no Hint; 1 star = a Hint was used. A try starts each time the level restarts (stuck or Restart); a hint's replay is not a try. The HUD shows `Try N`; Level Complete shows why a clear was under 3 stars. **Replaying a level can always raise it to 3 stars; the best result is kept** (Level Complete says "Best kept" when a replay does worse).

**Coins (v1.2, DareHop Coins, `src/coins.ts`):**

| | Coins |
| --- | --- |
| Welcome gift | 50, once per DareHop account (or per save for guests) |
| Clear a level | 1 star 5, 2 stars 10, 3 stars 15. A replay pays only the difference to the best (a level is worth 15 in all) |
| Undo (one slide back; any number of times, during play) | 10 |
| Hint (each step: 1/3, 2/3, 3/3 of the solution) | 25 |
| Buy | DareHop Coin packs (set in the developer console, Coins tab); DareHop shows its own purchase dialog |

- Signed-in players with the `economy.balance.read` grant use DareHop Coins: the game keeps the change since the last save and sends it with the progress save (`coinsDelta`), with `expectedRevision` and a random `sid` in the save so a change is never counted twice (same as DareHop's Sky Hop; tested in `tests/coins.test.ts`). Buying needs `economy.exchange`.
- **Ads (1.4.0, DareHop SDK 1.2, only where DareHop shows ads):** the first Hint step of each visit to a level is the ad: the Hint button reads "Watch ad" in place of the Coin Hint (no Coin price next to it), and after that step the Coin Hint is back (the ad step counts as a Hint for the stars); "Watch ad · +30" in the Coins popup gives 30 Coins (5 a day, 10 minutes apart), and a break ad may play on Next or Retry after a level. Rewards need an ad watched to the end; closed early or no ad gives a short line and nothing else. 1.7.0: both reward ads share a 2-minute wait that starts only after an ad watched to the end; meanwhile the button is grey and says "Next ad in m:ss" (the Coin ad keeps its own 10 minutes).
- Guests, players outside DareHop, and games without the grant keep their Coins in the progress save (`coins`, since 1.5; before, apart from it in browser storage, which is read once more and then removed). At the first signed-in start with DareHop Coins, the save without them and the change go to DareHop in one write, so they count once.
- **Play time (1.6.0):** DareHop keeps no rounds or scores. The game sends `gameplayStart` on the first slide (or hint) of a level and after Resume or a closed popup, and `gameplayStop` at the Pause menu, DareHop's pause, the Coins popup, a hint replay, Stuck, a win and Home (`platform.gameplay`, `levelStart`, `firstInput` in `src/platform/darehop.ts`). Stars and levels stay in the game's own save.
- **Login (1.5.0, DareHop SDK 1.3):** guests get a **Log in** button in the Coins popup (a tap on the Coin counter), under "Log in to use Coins"; there is no other Log in in the game (`platform.login`, `DareHop.player.login()`). The game is saved first and saves nothing while the window is open or after a login, because DareHop then moves the guest save to the account (only when the account has no Stretchbug save) and starts the game again. Opening the game without playing writes no save, which would keep guest progress from moving. Locally: `npm run dev`, then add `?darehop_player=guest`.
- Ask DareHop ops for `economy.balance.read` and `economy.exchange`, and set the Coin packs in the developer console. Until then everyone's Coins stay in the save.
- Not enough Coins opens the Coins popup (balance, how to earn, prices, packs or why they can't be bought). The Coin pill on Home, Level Select and Play opens it too.

**Coin packs:** see [COIN_PACKS.md](COIN_PACKS.md) for the packages to enter on the game's **Coins** tab (Handful 99 Credits → 250 Coins, Bag 499 → 1,400, Chest 999 → 3,150), the numbers behind them and a JSON copy.

**Settings > Reset progress** (asks first): clears levels and stars; Coins, Sound, Music, Flowers and the How to Play flag stay (DareHop Coins may have been bought with Credits).

**Settings > Flowers** (v1.3.3): on = every flower effect; off = about half the flowers and petals, and none drifting behind the buttons, for slow phones. Saved with the progress.

**Music and sound (v1.3.6):** all original, made for Stretchbug, no sample files and nothing loaded from outside.
- Background music: two MIDI songs written note by note to `claude/stretchbug-music-brief.md` by `tools/compose-music.py` (`src/assets/music/`): **Garden Morning** (menus, 96 BPM, F major, 80 s loop: kalimba, nylon guitar, bass, flute, soft shaker) and **Thinking Garden** (levels, 76 BPM, 2-minute loop: warm pad, marimba, bass, celesta, no drums). The game plays them with its own synthesised instruments (`src/music/`): seamless loops, 0.8 s crossfade between menus and levels, the level song keeps going from level to level, music drops to 40% under Pause and the Coins popup and dips under the win and stuck sounds. If a song can't load, the old simple loop plays. Replacing a song: drop a new `.mid` with the same name that follows the brief's MIDI rules.
- Sound effects: marimba notes climbing the scale as blocks fill, a soft wooden knock on a blocked slide, two drooping notes when stuck, a celesta run on a win, bells for hints and Coins.
- DareHop pause stops the whole game loop and all sound (a hidden tab stops the sound too); DareHop mute and the Music / Sound switches work as before.
- Rights: written for us in this project (Claude), no outside melodies or samples. Credit line if wanted: "Music: original for Stretchbug".

**Tester mode and test switches:** see **Testing levels and rounds** below.

**v1.3.9 changes:**
- Coins popup: with three Coin packs the status line ("Purchase cancelled.", "+1,000 Coins!", "Waiting for DareHop…") was drawn on top of the third pack button. The popup is now taller (same top edge), the pack buttons are a little closer together, and the status line always sits under the last button, inside the popup, in landscape and portrait.

**v1.3.8 changes:**
- Coins popup: the Coin packs are asked from DareHop **each time** the popup opens. Before, the first answer was kept for the whole session, so one failed call (or an empty list before the packs were set up) showed "No Coin packs are on sale right now." until a reload, and the reason was thrown away.
- Every outcome now says what happened: the packs; "No Coin packs are on sale for this game yet." (none saved on the developer console's **Coins** tab, or ops froze them); "Buying Coins isn't turned on for this game yet." (`capability_denied`: the game lacks the ops grants); "This game session expired. Reload the game to buy Coins."; "Couldn't reach DareHop…"; "Too many requests…"; otherwise "Couldn't load the Coin packs (code)". All but the grant message have a **Try again** button. A lost connection or busy server is retried once by itself; after 10 s the popup says DareHop is slow to answer. Each failure is logged to the console (`[stretchbug] Coin packages did not load: <code>`) and sent as the analytics event `coins_packages_error`.
- Buying a pack that was taken off sale meanwhile says so (`package_not_found`).

**v1.3.7 changes:**
- Test tools to the project rule: URL switches `?unlock`, `?level=N`, `?autoplay`, `?speed=N`, `?bg=flat`; console helper `window.__sb`; README section **Testing levels and rounds**; `CHOICES.md`.
- The owner listened to the two original songs and accepted them (2026-12-06).

**v1.3.6 changes:**
- Original background music (two MIDI songs) with an in-game synthesiser; new garden-style sound effects; sound stops with DareHop's pause and when the tab is hidden; audio wakes on the first tap.
- Tester mode for checking every level quickly (above).
- Version shown at the bottom of Settings; `src/version.ts`.

**v1.3.5 changes:**
- The bug's head is now drawn as SVG parts and animated (`src/game/BugHead.ts`, parts from `tools/make-svg-bug.py` in `src/assets/bug/`). It no longer carries its own green block: on the board it sits on the green head tile.
  - Idle: antennae sway, the eyes blink, the face breathes; on a slide the antennae lean back against the movement.
  - Happy (win): ^ ^ eyes, big open smile, antennae wiggle, plus the hop. The head stays happy on the board and on Level Complete.
  - Sad (stuck): worried eyes, frown, antennae droop and tremble, plus the head shake. Also on Home's demo stucks and How to Play page 4.
  - Level Select: a still head peeks over the corner of the next level to play.
  - Level Complete: the bug on its green block, happy, now peeks over the card's right edge (it used to cover the Home button).
  - `ui/mascot.png` is no longer in the build (`art/archive/ui/`); the store cover draws the same SVG head (`tools/make-cover.py`).
- Hint icon redrawn: a clear bulb with a glint, a screw base with grooves and five thin rays (it read as a dark blob at button size).

**v1.3.4 changes:**
- Stuck: no more Undo / Restart choice. The head shakes, "Stuck!" pops up over the board, and the level starts again by itself as a new try (Try N goes up). Undo is still on the HUD during play.
- Level Select: drag (or swipe) the level grid left/right to go to the next/previous pack; the page slides with your finger and snaps to the next pack. Coming back after clearing a whole pack opens the next pack.
- Icons: all icons were checked. Restart, Undo, Hint and Sound off were cut; so that no icon looks different from the others, the whole icon family was redrawn as SVG in one style by `tools/make-svg-icons.py` (back, next, play, close, gear, book, home, levels, lock, hint, restart, undo, sound on/off, music on/off) plus the How to Play page dots. The old painted icons are in `art/archive/ui/`.
- How to Play page 4 text updated for the new Stuck rule.

**v1.3.3 changes:**
- Turning the phone keeps the level: the board, filled blocks, tries, Undo history, hint step and an open Pause menu or Level Complete card come back in the new layout (no second Coin payout). Turning the phone also no longer shows the game as a squashed strip (the scaler kept the old shape; now `setGameSize` + refresh).
- Pause > How to Play / Settings now return to the same level with Pause open (they went to Home).
- First run: Play opens How to Play once, then the level. How to Play pages are now live boards drawn by the game (the old pictures had the tray cut off).
- New Settings > Flowers switch (above).
- Art: every asset was checked for cut edges. The board tray (its outer frame was clipped), the How to Play pictures and the Loading bar (hard cut end) are now drawn: `tools/make-svg-art.py` writes `tray.svg`, `loading_track.svg`, `loading_fill.svg` and `howto_arrow.svg` to look the same as before. The cover's board is drawn the same way (`tools/make-cover.py`). Unused art (old heads, hint badge, How to Play card, purple round button, two dots, navy pause icon) and the replaced pictures moved to `art/archive/` and are no longer in the build.

**v1.3.2 changes:** the Home demo now also gets stuck: on levels 21, 24 and 27 the bug first plays a wrong line that ends stuck (a "Stuck!" bubble, petals, then the board resets), then solves the level; levels 6, 7 and 8 are still solved straight (6 and 7 can't get stuck). That is 3 stucks per loop of 6 levels. The wrong lines come from `stuckLine` in `src/rules/solver.ts` (3-7 slides, opening differently from the solution, filling as much as possible).

**v1.3.1 changes:** holding an arrow key (or bumping many times fast) no longer moves the whole board to the right: a blocked slide's nudge restarted mid-way used to leave the board a few px off each time; the nudge now always returns to the board's rest position, points the way you pushed, and held-key repeats are ignored. More flowers: two flowers bloom on most filled blocks, more petals behind the bug, a bigger burst (flowers + petals) where a slide stops, petals pop out of the head on a blocked slide, a bigger win shower with petals, and flowers and petals drift down behind the buttons on Home, Level Select and Play. Petals are now teardrops.

**v1.3 changes:** the bug's head on the board is now the mascot art (the same bug as on Level Complete), so no side of it is cut off; the How to Play pictures and the cover got the same head (`fix_pictures` in `tools/clean-art.py`). Flower effects when the bug moves (`src/game/flowerFx.ts`, sprites from `tools/make-fx.py`): a flower blooms on each block it fills, petals fly off behind it, a ring of flowers bursts where a slide stops, and flowers shower over the board on a win. Home shows a live board where the bug plays real 7x7 solutions in a loop with the same flowers (it replaces the static picture).

**v1.2 changes:** DareHop Coins for Undo and Hint (table above), Coins popup and Coin pills; Undo steps back any number of slides; Stuck now asks Undo or Restart; Settings > Reset progress; replays raise stars (best kept); art: the bug's head is centred and whole (its right side was cut off), the board tray's hole and lip were rebuilt (no square tan patch or leftover tile edges around the grid), new Coin icon (`tools/make-coin.py`).

**v1.1 changes:** 70 new levels (Packs 4-10) and a pack pager in Level Select with a star tally; star system above; hints now step 1/3 → 2/3 → 3/3 (they always restarted at 1/3); Sound/Music settings are restored on reload (they reset to on); Restart and Pause are locked while a hint plays; old saves that cleared level 30 open level 31; art cleaned with `tools/clean-art.py` (no shadow square behind rounded tiles and level cells, no leftover sky around the tray, home board and How to Play pictures).

## Testing levels and rounds

Everything here is switched off when the game runs on DareHop with the real SDK, so players can't use it and a real save never changes.

**Run locally**

```bash
npm install
npm run dev        # then open http://127.0.0.1:5177/
```

**URL switches** (add to the address; combine with `&`)

| Switch | What it does | Example |
| --- | --- | --- |
| `?unlock` | Every pack and level open in Level Select (the save is not changed). Also turns on tester mode: free Undo/Hint and a **TEST** bar in levels with ◀ Prev · Solve · Next ▶ (keys `[` `]` `Enter`) | http://127.0.0.1:5177/?unlock |
| `?level=N` | Start straight in level N (1-100), skipping Home | http://127.0.0.1:5177/?level=57 |
| `?autoplay` | The bug solves the level by itself, shows Level Complete, then goes on to the next level, so the whole game can be watched | http://127.0.0.1:5177/?level=1&autoplay |
| `?speed=N` | Animations and timers N times faster (1-8) | http://127.0.0.1:5177/?level=91&autoplay&speed=4 |
| `?bg=flat` | Lighter graphics (fewer flower effects, as Settings > Flowers off) for slow computers | http://127.0.0.1:5177/?bg=flat |
| `?seed=N` | Not used: Stretchbug has no randomness that changes play | |

All at once: http://127.0.0.1:5177/?unlock&level=12&autoplay&speed=4

**On the playable test link** (claude.ai): the link may not pass URL switches through to the game. There, open **Settings** and tap the version number at the bottom **5 times** → `v1.6.0 · TEST MODE` (the same as `?unlock`: all levels open, free Undo/Hint, TEST bar with Solve). 5 taps again turns it off.

**Console** (browser developer tools, Console tab)

```js
__sb.goto(12)        // open level 12
__sb.win()           // the bug solves the open level (then Level Complete)
__sb.lose()          // the open level gets stuck (Stuck! and a restart)
__sb.unlockAll()     // tester mode on: every level open (the save is not changed)
__sb.setCoins(500)   // set the Coins kept in the save (not DareHop Coins)
__sb.sound           // audio state, master level (0 = muted), held by a pause
__sb.game.isPaused   // DareHop paused the game
__sb.save            // the progress save (levels, stars, settings)
__sb.app             // app state (current level, layout)
__sb.resetSave()     // clear progress and tester mode, reload
```

**Reset the save:** `__sb.resetSave()` in the console, or Settings > Reset progress (keeps Coins and settings), or clear the site's storage in the browser.

**What `npm test` checks:** every one of the 100 levels is solved by the solver, the solution is the shortest and matches the stored one, and the stored solution is played move by move to a win (`tests/rules.test.ts`); the game rules (slides, stuck, undo, stars); Coins and saves that must not count a change twice (`tests/coins.test.ts`); login, the Coins of a guest save, pause and mute (`tests/login.test.ts`); the two music files (tempo, loop length, instruments, note range, polyphony; `tests/music.test.ts`).
**What it can't check:** whether a level is fun or fairly hard, how the music and effects feel, and how it plays on a phone; those still need a hand playtest.

## Local

```bash
npm ci
npm test
npm run dev    # http://127.0.0.1:5177
npm run release               # -> release/stretchbug-<version>-darehop.zip (checks must say 6/6)
python3 tools/compose-music.py # rewrite the two MIDI songs (src/assets/music)

# regenerate packs 4-10 (pool files are kept outside the repo)
npx tsx tools/gen-more-packs.ts climb /tmp/pool.json 600000 1 7x7,7x8,8x7,8x8,8x9,9x8,9x9,9x10,10x9,10x10
npx tsx tools/gen-more-packs.ts pick /tmp/pool.json

# clean leftover background out of new art (tiles and framed pictures; safe to rerun)
python3 tools/clean-art.py
python3 tools/make-cover.py    # rebuild public/cover.png from the cleaned art
python3 tools/make-coin.py     # redraw the Coin icon
python3 tools/make-fx.py       # redraw the flower effect sprites
```

Never upload to `*.darehop.com`. Owner uploads.

## How to fill DareHop's first game-submit form

Developer console → **Games → New game**. Required fields are Title, Short description, Main category, at least one device, at least one language, Age rating, and SDK version. Description, Controls, More categories, Tags, and Cover are optional.

| Field | Enter |
| --- | --- |
| Title | `Stretchbug` |
| Short description (10–140) | `Slide the bug in a straight line until it stops. Fill every floor cell to win 100 garden puzzles.` |
| Description (optional, up to 4,000) | Paste the Description block below. |
| Controls (optional, up to 1,000) | `Swipe or drag on the board, or press arrow keys or WASD, to slide. Use the Pause, Undo, Restart, and Hint buttons. A direction that cannot move does nothing.` |
| Main category | Puzzle |
| More categories | Brain, Maze, Casual, Animals, Touch Friendly, Relaxing |
| Tags | sliding puzzle, pathfinding, fill the board, bug, maze puzzle, logic, garden, brain teaser |
| Orientation | `Both` (the form default is Landscape; change it) |
| Devices | Desktop, Mobile, Tablet |
| Languages in the game | English |
| Age rating | `Everyone` |
| SDK version | `1.0` (latest) |
| Cover | Optional. You can skip it: the build zip has `cover.png` (1280×720) at the root, and DareHop uses that after the build is uploaded. If you pick a store cover here instead, it must be PNG, JPEG, or WebP, up to 2 MB. The form hint asks for a square of at least 512×512, so do not use this 1280×720 `cover.png` as the store cover. |


### Description (paste as-is)

```
Stretchbug is a slide-to-fill puzzle set in a painted garden. The bug starts on one cell. Pick a direction and it slides in a straight line until it reaches a wall, the edge of the board, or its own body. Every cell it enters becomes part of its body. Fill every floor cell to clear the level.

There are 100 original levels in 10 packs of 10. Early packs teach the rules on small boards; later packs grow to 10x10, and one wrong early slide can leave you stuck many moves later. Levels unlock in order. Earn Coins by clearing levels and spend them on Undo or a Hint. Clear a level without a Hint or Undo within 3 tries for 3 stars, and replay any level to raise its stars. If the bug cannot move and empty cells remain, you are stuck and the level starts again. There is no timer. Sound and music can each be turned off.

Works in landscape and portrait.
```

Then **Save draft**, or **Save and upload a build** to go to the upload page. Owner uploads. Never upload from this project to `*.darehop.com`.

## Upload steps (owner)

1. Use `release/stretchbug-1.7.0-darehop.zip` (100 levels, Coins, stars, flower effects, live Home board, keeps the level on rotation, auto-restart on Stuck, swipe between packs, animated bug head, original music). Older zips (1.0.0-1.3.10) are superseded. Checks must say 6/6.
2. On the upload page: **Version** `1.7.0`. **Build file** that zip.
3. Coins: ask DareHop ops to grant `economy.balance.read` and `economy.exchange` to Stretchbug, and add Coin packs on the game's **Coins** tab in the developer console (the packages in [COIN_PACKS.md](COIN_PACKS.md)). Without them the game still works with the Coins in the save.
4. Preview inside DareHop, then submit for review when the art is accepted.
