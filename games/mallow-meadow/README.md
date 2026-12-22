# Mallow Meadow v1.8.0

An original casual match-3 set in a magical candy greenhouse. Players swap candy-flower pieces, make special pieces, clear blockers and collect goals across handcrafted levels. The game is built for DareHop.

- **Source of truth:** `GAME-REQUIREMENTS-v1.md` (Dec 4, 2026), the 24 design images (screens 01–12, landscape and portrait), and the `mallow-meadow-assets-v1` art pack.
- **Stack:** Phaser 4.2 + TypeScript + Vite. One static build with `index.html` at the root.
- **Platform:** DareHop SDK 1.3 only (`/__darehop/sdk.js`), ads included. No outside network, IAP or third-party SDKs.
- **DareHop checks:** 6/6 pass on the release zip, using DareHop's own `checks.ts` (`npm run release`).

> **Upload:** the owner uploads the zip to DareHop. This project is tested locally only and nothing is uploaded to any `*.darehop.com` site.

---

## Run it

```bash
npm install
npm run dev            # http://localhost:5173  (DareHop SDK in test mode: saves in localStorage under dh:test:)
npm test               # 95 unit tests: rules, economy, levels, saves, ads, login, pause and mute
npx playwright install chromium   # once, if no Chrome is installed (or set CHROME_PATH)
npm run test:e2e       # 22 browser tests on the production build; writes the 24 screen shots to test-results/screens/
npm run test:perf      # frame-time check with the CPU slowed 4x (roughly a mid-range phone)
npm run compose        # write the music as MIDI from tools/songs.mjs (checks the writing first)
npm run music          # render music-src/*.mid to the MP3 loops and jingles in public/art/music/
pnpm release           # tests, build -> release/mallow-meadow-1.8.0-darehop.zip -> DareHop's six checks
```

- **Local SDK:** `npm run dev` and `vite preview` serve a copy of the DareHop SDK (`dev-sdk/sdk.js`) at `/__darehop/sdk.js`, so the game runs in the SDK's test mode, as on DareHop's localhost. The build and the zip do not contain the SDK, because DareHop serves it.
- **Test events:** in the browser console, `DareHop.test.emit("pause")`, `emit("resume")` and `emit("settings", { muted: true, language: "en" })` simulate the portal.
- **Rebuilding the art:** `python3 -I tools/pack_art.py <unzipped mallow-meadow-assets-v1/assets> art-added public/art` (needs Pillow).

## Testing levels and rounds

Test switches work locally, on the monorepo's test site and without the SDK. They are off only for real players on DareHop (SDK environment `portal`).

```bash
pnpm dev mallow-meadow         # from the repo root: live reload; or `pnpm dev` in this folder (http://localhost:5173)
pnpm build:pages               # test-site build in dist-pages/ (SDK shipped as ./__darehop/sdk.js)
pnpm build:tester              # dist-tester/: a copy with tester mode always on, for QA (never upload)
```

| Switch | Does | Example |
| --- | --- | --- |
| `?unlock` | Every level open on the map, TEST bar in levels; the save is not changed | `http://localhost:5173/?unlock` |
| `?level=N` | Opens level N's start popup right after loading | `http://localhost:5173/?unlock&level=57` |
| `?tester` | `?unlock` plus 99,999 coins once (browser coins only) | `http://localhost:5173/?tester` |

Test site: `https://matg890517-art.github.io/g/play.html?g=mallow-meadow&unlock&level=57`.

Not supported: `?autoplay`, `?speed`, `?seed` and `?bg=flat` (no in-game autoplay yet; the board is seeded per level; there is nothing heavy to switch off).

- **Map TEST bar:** **First**, **« 5 pages**, **5 pages »** and **Last**.
- **Level TEST bar:** **Win 3★ / 2★ / 1★** (finishes every goal, so the Level Complete popup, stars and coins can be checked), **Lose** (moves to 0, shows Out of Moves), **+5 moves** and **Next ▶**.
- **Console (any build):** `__mm.game.scene.start("Game", { level: 57 })` opens a level, and `__mm.store.p.unlocked = 120; __mm.game.scene.start("Map")` opens the whole map.
- **Reset the save:** `DareHop.test.clearStorage(); localStorage.removeItem("mallow-meadow:progress")` in the console, then reload.
- **`pnpm test`** (vitest) checks the rules, economy, coins and saves, and has the test bot win all 120 levels within their moves. It can't judge fun or difficulty; that needs a hand playtest. Browser tests: `pnpm test:e2e` (Playwright, Chrome).

## DareHop New game form

Values to type into the New game form. They started from the doc's proposal and were filled in on Dec 6, 2026 to match the form's current fields and chips.

**Card 1: Basics**

| Field | Value |
| --- | --- |
| Title | Mallow Meadow |
| Short description (100 of 140 characters) | Swap candies in a magical greenhouse! 120 match-3 levels with boosters, blockers and sweet specials. |
| Description | See below |
| Controls | Tap two neighbouring pieces to swap them, or swipe a piece toward its neighbour. Mouse: click or drag. Line up 3 or more of the same candy to clear them. Tap a booster, then tap the board to use it. Two-finger tap (or the Z key) takes back your last move, once per level. Esc or P pauses. |
| Main category | Puzzle |
| More categories | Match 3, Casual, Relaxing, Touch Friendly, Food, Farm & Garden |
| Tags | match 3, candy, sweets, matching, boosters, combos, garden, colorful |

Description:

> Welcome to Mallow Meadow, a sunny candy greenhouse where every flower bed is a puzzle.
>
> Swap neighbouring candies to line up three or more of the same kind. Match four to grow a Striped Candy that clears a whole row or column, match in an L or T for a Garden Bomb, and match five for a Rainbow Sphere that clears every candy of one colour. Swap two specials together for an even bigger burst.
>
> Each level has its own goals: collect candies, break biscuits, chocolate, marshmallows and licorice cages, open donut boxes, and guide bottles, drops and chicks down to the bottom of the board, all within a set number of moves. Finish with moves to spare for up to three stars.
>
> - 120 levels along a winding garden map
> - Boosters: Trowel, Garden Rake, Watering Can and Breeze, plus pre-level Extra Moves, Striped Seed and Bomb Bulb
> - Earn coins with every win; out of moves? Buy 5 more and keep going (the first time each day is free)
> - Gentle music written for the game, and play in landscape or portrait
>
> Your progress and coins are saved to your DareHop account when you are signed in.

**Card 2: How it plays**

| Field | Value |
| --- | --- |
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet (the reviewer checks each one; real-phone play is still to do, see "Known limits") |
| Languages in the game | en |

**Card 3: Audience**

| Field | Value |
| --- | --- |
| Age rating | Everyone |
| SDK version | 1.0 |

**Cover:** `release/cover.jpg` (1024×1024, no title). Upload it on the form's cover spot; the same image is also `cover.jpg` in the zip root, which DareHop uses if none is uploaded.

**Chips left out on purpose:**
- **Kids:** the game sells Coin packages for Credits, and DareHop's children's rules are still awaiting legal review.
- **Classic:** match-3 is not a classic card or board game.
- **Simulation, Decoration:** the game has no building or decorating.

**Upload steps (owner):**
1. Run `npm run release` and confirm it prints `6/6 checks passed`.
2. In the DareHop developer console, create the game with the form above.
3. Upload `release/mallow-meadow-1.8.0-darehop.zip`.
4. Upload `release/cover.jpg` as the cover (optional: the zip's own `cover.jpg` is used otherwise).
5. Wait for the automatic checks, open the preview, play a level, then submit for review.
6. **Coins (v1.4.0):** ask ops for the two Coin grants, `economy.balance.read` and `economy.exchange`. Then add Coin packages in the developer console (the game's page, **Coins** tab). Until both are done, players keep their coins in the save, and the Coins window explains why.

**Coin packs:** the suggested packages, ready to type into the Coins tab, are in [COIN_PACKS.md](COIN_PACKS.md): Seed Pouch 99 Credits → 600 coins, Flower Basket 499 → 3,300, Greenhouse Chest 999 → 7,500. The Coins window shows up to 3 packages, in the order DareHop returns them.

## How the game uses the DareHop SDK

| Call | When |
| --- | --- |
| `game.loading(p)`, `init()` | Boot and Loading screen. `settings.muted` is applied at once. |
| `on("pause" / "resume")` | Stops all audio and the whole game loop (`followHost` in `src/state/store.ts`). During a level the Pause popup is there after DareHop's resume, and the game waits for Resume. |
| `on("settings")` | The portal mute silences music and sounds, whatever the in-game switches say. |
| `storage.get/set("progress")` | Load at start. Save (250 ms coalesced) after every change, with `expectedRevision`. A `save_conflict` is merged (best stars, highest unlock) and retried. |
| `gameplayStart/Stop` | Play time (v1.7.0): DareHop has no rounds or scores, and a player needs play time to vote for the game. Start on the first tap of a level attempt and when play goes on after a popup or pause; stop at every popup (pause, How to Play, shop, Out of Moves), DareHop's pause, a win and a fail. Sent only when it changes (`gameplay` in `src/platform/darehop.ts`). Stars and best results stay in the game's own save. |
| `economy.getCoins()` | At start, for a signed-in player when the game has `economy.balance.read`: the coins the player sees come from DareHop. |
| `storage.set(…, { expectedRevision, coinsDelta })` | Every save sends how the coins changed since DareHop's last answer (plus earned, minus spent); DareHop's answer becomes the balance shown. |
| `economy.getPackages()` / `buyPackage(id)` | The Coins window lists the game's Coin packages; a tap opens DareHop's own purchase dialog. Needs `economy.exchange`. |
| `ads.break("level_end")` | On Next or Retry after a level of at least 5 moves. DareHop decides whether an ad plays; the game goes on either way. |
| `ads.rewarded("extra_moves" / "coins")` | "Watch ad · +5" on Out of Moves (after the free daily chance, once per level attempt; only by ad: while it is offered there is no Coin price beside it, after it the 300-coin price is back) and "Watch ad · +50" in the Coins window (5 a day, 10 minutes apart). Every reward ad waits **2 minutes** after the last one watched to the end (v1.8.0, `AD_RULES.rewardWaitMs`, `rewardAdAt` in the save, shared by both); meanwhile the button is greyed and shows "Next ad in m:ss". Reward only when `rewarded` is true; closed early or no ad gives nothing, starts no wait and shows a short line. The buttons are hidden when `ads.enabled` is false and in tester mode. |
| `player.login()` | Only from the Coins window: a guest sees "Log in to use Coins" and **Log in** in place of the packages (see "Login"). |
| `on("player")` | The player signed in or out: a banner offers a reload, since saves and coins stay where they were until then. |
| `analytics.event` | `game_loaded`, `coins_source`, `level_start`, `level_complete`, `level_failed`, `extra_moves`, `booster_buy`, `booster_use`, `coin_package`, `undo`, `ad_reward`, `ad_break`, `login` |

**Coins (v1.4.0), following DareHop's `docs/sdk.md` "Coins" and `docs/ECONOMY.md` §9.** The code is in `src/state/wallet.ts`, and the save side is in `src/platform/darehop.ts`.

| Player | Where coins live | The Coins window says |
| --- | --- | --- |
| Signed in, game has `economy.balance.read` | DareHop's Coin balance for this game | "Your coins are saved to your DareHop account." |
| Guest | The save in this browser (DareHop gives guests no Coins) | "Guest: coins are saved in this browser.", then "Log in to use Coins" and the Log in button in place of the packages |
| Game without the grant, or DareHop Coins fail to load | The save | "Coins are saved with your game progress." |
| Page opened outside DareHop | This browser | "Coins are saved in this browser." |

- **Moving coins in:** the first time a signed-in player plays with DareHop Coins, the coins in their save are added to DareHop once, with the next save. For a new player, that is the 600 starting coins. The save flag `dhCoins` stops it from happening twice.
- **Never counted twice:** each save that carries a change uses `expectedRevision` and a random save id (`sid`). If a save gets no answer, the next save conflicts. The game then reads the stored save, and if it carries the unanswered save's id, the change already arrived, so the balance is re-read from DareHop instead of sent again.
- **Grant missing after all:** if DareHop refuses the coin change (`capability_denied`), the game saves without it and keeps coins in the save from then on.
- **Getting coins:** clear levels (10 per star, plus 20 the first time), watch a Coin ad (50 coins, where DareHop shows ads), or buy a Coin package (Booster Shop → **Get Coins**, or tap the shop's coin counter). Coins pay for boosters and +5 moves, as before.
- **Local test:** `npm run dev`, then open `http://localhost:5173/`. DareHop's test mode gives a signed-in player with 1,000 fake Coins and two demo packages; `?darehop_player=guest` makes a guest.

**Login (v1.6.0, SDK 1.3; v1.8.0: like Poki and CrazyGames).** There is no other Log in in the game (DareHop's own bar has one). A guest who opens the Coins window (the coin counter or **Get Coins**) sees "Log in to use Coins" and a **Log in** button in place of the packages (`platform.login`); closing DareHop's login window just leaves the message. The game is saved first and saves nothing while the login window is open or after a login, because DareHop then moves the guest save to the account (only when the account has no Mallow Meadow save) and starts the game again. At that start the coins in the save go to the DareHop balance, in the same write that sets `dhCoins` in the save. For a new player nothing is saved until something really changes, so just opening the game never puts an empty save in an account.

If the SDK is missing, for example when the page is opened on its own somewhere other than localhost, the game still runs and saves to `localStorage`.

**Save schema v1** (the doc leaves the schema TBD): one key, `"progress"`, holding `{ v, unlocked, stars, coins, boosters, music, sound, tutorialSeen, freeChanceDay, gift, dhCoins, coinAdAt, coinAdDay, coinAdCount, sid }`. With DareHop Coins, `coins` in the save is only a copy; DareHop's balance is the real one. It is about 1 KB, far under the 64 KB limit.

## Project layout

```
src/engine/        rules engine (no Phaser): board, matches, specials, blockers, gravity, levels
src/config/rules.ts SPECIFIED values from the doc + PROVISIONAL values for every TBD item
src/state/         progress + economy rules (pure), app store
src/platform/      DareHop adapter (+ SDK types copied from the DareHop repo)
src/audio/         our own sound effects (synthesised with Web Audio) and the music player
src/scenes/        Boot, Loading (01), Home (02), Map (03), Game (05), Popup (04, 06–12), fxkit (SVG effects)
public/art/        the pack's rasters repacked into 3 atlases + backgrounds + logo
public/cover.jpg   store cover, no title (tools/make_cover.py still draws the old one with the logo)
art-added/         the 2 rasters drawn for this build (see "Art")
public/art/svg/    the 13 SVG effect textures drawn for this build
art-src/boosters/  SVG sources of the 7 booster icons + 2 badges -> public/art/boosters/*.png
src/ui/booster.ts  booster slot view (pack slot frame + SVG icon + count / "+" / padlock)
tests/unit/        vitest      tests/e2e/   Playwright      tests/bot.ts   test player
tools/             pack_art.py, draw_missing_art.py, postbuild, make-zip, darehop-checks (DareHop's checks.ts), level tuning, compare.py
```

## Art

- **Pack art only:** every sprite comes from the attached pack. The packer only rescales and repacks the rasters (candies, blockers and cell effects at 0.5×, so a 128 px design cell; UI at 1:1). Code positions, scales, rotates, fades and tints them; the only things drawn in code are Fredoka text labels.
- **Drawn for this build, in the same white-glyph style:** `art-added/glyph-restart.png` (the circular arrow on Restart and Retry, designs 06, 08, 10) and `art-added/glyph-map-path.png` (the path arrow on the popup Map buttons, designs 06, 08, 10). Both are generated by `tools/draw_missing_art.py`.
- **Composed from pack rasters, not new art:**
  - Map page arrows: a booster slot frame with the map marker triangle.
  - The Level Complete coin pile: six `ui-coin` sprites.
  - `cover.jpg` (v1.4.1, `npm run cover`): a square 1200×1200 cover from the pack's home background, logo and candies. DareHop shows covers as square tiles in the game grid, with a NEW/HOT badge top left, and as a 16:9 background behind the Play button on the game page. So the logo and candies sit in the middle band, which both crops keep.
- **Where the build follows the pack instead of the design images:**
  - The specials, biscuit and booster-slot colours follow the pack, because the art prompt says to use the pack's specials.
  - The striped candy is a wrapped sweet and the bomb is green.
  - The biscuit is a cracker, not a waffle.
  - The pack has no pressed or disabled button art, so buttons shrink slightly when pressed.
- **SVG effects drawn for this build (v1.0.1):** 13 effect textures in `public/art/svg/`, drawn as SVG in the pack's palette and glossy style.
  - Particle shapes taken from the six candy silhouettes: petal, star, drop, berry, crescent, heart.
  - Light effects: flare, glow, ring, ray burst, beam, sprinkle, rainbow ring.
  - `src/scenes/fxkit.ts` layers them over the pack's own effect animations, which all still play:
    - candy-coloured bursts on every cleared candy, stronger in cascades
    - light beams for Striped Candy
    - double shockwave, rays and confetti for the Garden Bomb
    - a coloured ray to every cleared candy for the Rainbow Sphere
    - rings and sparks when a special is made
    - crumbs when blockers break
    - a sparkle trail on collected items
    - ray bursts on finished goals and earned stars
    - a glow under the selected piece
    - confetti rain behind the Level Complete popup
  - Each effect lasts under 0.7 s and particle counts are capped.
- **Font:** Fredoka (SIL OFL 1.1), bundled from `@fontsource/fredoka`.
- **Sound effects:** all synthesised in `src/audio/sound.ts`, with no audio files.
- **Music (v1.3.0): our own.** Written for Mallow Meadow as MIDI, note by note, in `tools/songs.mjs`.
  - `npm run compose` (`tools/compose_music.mjs`) turns the songs into `music-src/*.mid`. It checks the writing and stops on mistakes: melody notes on beat 1 that are not in the chord, melody and accompaniment notes a semitone apart, and notes outside an instrument's range.
  - `npm run music` (`tools/render_music.mjs`) renders the MIDI with the GeneralUser GS sound bank and spessasynth_core (Apache-2.0) into seamless MP3 loops (96 kbps). Every track is set to the same loudness (-16 LUFS loops, -15 LUFS jingles).
  - GeneralUser GS's license allows any use of music made with it, commercial included.
  - The game plays the loops with Web Audio and crossfades between screens. Level themes take turns every 8 levels (one map page).

  | Where | Piece | Length | Sound |
  | --- | --- | --- | --- |
  | Home, Map | Greenhouse Waltz (F major, 3/4, 96 bpm) | 1:45 loop | Music box, flute and glockenspiel over harp waltz, pizzicato bass, soft strings |
  | Levels 1–8, 25–32, 49–56 … | Garden Path (G major, 104 bpm) | 2:18 loop | Flute and clarinet over marimba, nylon guitar, light shaker |
  | Levels 9–16, 33–40, 57–64 … | Sugar Bloom (D major, 92 bpm) | 2:31 loop | Vibraphone and ocarina over fingerpicked guitar, pizzicato, warm strings |
  | Levels 17–24, 41–48, 65–72 … | Honeybee Hop (Bb major, 108 bpm) | 2:13 loop | Clarinet, flute and glockenspiel over kalimba, bassoon and upright bass |
  | Level Complete | Win jingle | 4 s + tail | Rising music-box figure, harp, strings, triangle |
  | Level Failed | Fail jingle | 6 s + tail | Soft clarinet sigh over Bb, Bb minor, F; gentle, not harsh |

  - Each loop has 7–8 sections (intro, main tune, variation, middle tune, a quieter break), so a level hears changing music instead of one 30-second phrase.
  - The jingles play over a dip in the level music, which comes back after. With music off, the short synthesised win or fail sound plays instead, under the Sound switch.
  - **Owner's tracks kept as a backup:** the 10 MIDI tracks from `jumper3d_bgm_10.zip` are in `music-src/owner-jumper3d/`. They are not rendered or shipped. To use one again, copy it into `music-src/`, run `npm run music`, and point `TRACK_FILE` in `src/audio/sound.ts` at it.

## Choices made in this build

The doc marks these items TBD or leaves them open. Every value below is a placeholder, lives in `src/config/rules.ts` or `src/engine/levels.ts`, and should be replaced once the owner decides.

**Gameplay (TBD #1, #4, #5, #6, #7)**
1. **Special creation:** 4 in a line makes a Striped Candy (horizontal line: row stripes; vertical line: column stripes). An L or T makes a Garden Bomb. 5 in a line makes a Rainbow Sphere.
2. **Activating specials:** specials have no colour (the pack's art is colourless). Swapping one with a neighbour activates it, and a Rainbow Sphere clears the colour of the candy it was swapped with. Specials hit by a blast also activate.
3. **Combos:** none of the seven combination recipes is invented. Two specials swapped together simply both activate.
4. **Blockers:** biscuit, marshmallow, chocolate, donut box and licorice all take 2 hits (healthy, damaged, gone).
   - A match damages blockers next to it; a blast hits blockers in its area.
   - A caged candy can be matched where it stands, which hits the cage instead of clearing the candy.
   - Chocolate does not spread. Blockers never fall, and pieces slide diagonally around them.
5. **Collectibles:** drop items, bottles and chicks fall like pieces, cannot be matched or blasted, and are collected on the bottom cell of their column. They keep dropping in from the top until the goal can be met.
6. **Stars:** 1 star for finishing; 2 stars with ≥15% of the move limit left; 3 stars with ≥30% left.
7. **Levels:** **120 levels** (the doc's target).
   - Levels 1–30 are laid out by hand. Levels 31–120 come from `tools/gen-levels.ts`, which combines hand-made board shapes and blocker patterns, gives each level its own outline (no two boards alike) and raises the difficulty with the level number.
   - Move limits were tuned with a test bot (`tools/tune-levels.ts`, `tools/gen-levels.ts`). Boards the bot can't win fairly are re-rolled, and the unit tests check that every level can be won.
   - Level 1 uses the design's board and goals (20 red flowers, 8 biscuits) with **30 moves and 5 colours**. With the design's example of 25 moves and 6 colours it was too hard for a first level.
8. **Scoring:** none is shown or sent to DareHop.
9. **Shuffle and hint:** when no move is left, the board reshuffles automatically. After 7 seconds idle, a valid move gently pulses as a hint.

**Economy (TBD #2, #3)**

10. **Coins:** players start with 600 and earn 10 per star plus 20 the first time they clear a level. Coins are game coins kept in the save. DareHop Coins (`coinsDelta`) are not used.
11. **Boosters (named Dec 6, 2026 at the owner's request):** these replace the doc's TBD unnamed slots. Each has a name, an icon drawn for this build (SVG sources in `art-src/boosters/` with bevel, shine and shadow; pre-rendered to PNG by `tools/render_svg.mjs`), a one-line effect and a price shown on its Buy button. Every new player gets one of each, once. Prices still need balancing in playtests.

    | Slot | Name | Effect | Price |
    | --- | --- | --- | --- |
    | In-level 1 (lavender) | Trowel | Clear one piece or blocker. | 200 |
    | In-level 2 (sky) | Garden Rake | Clear a whole row. | 250 |
    | In-level 3 (mint) | Watering Can | Clear a whole column. | 250 |
    | In-level 4 (strawberry) | Breeze | Shuffle the board. | 150 |
    | Pre-game 1 (lavender) | Extra Moves | Start with 3 more moves (unlocks at level 8, as design 04 shows it locked). | 150 |
    | Pre-game 2 (sky) | Striped Seed | Start with a Striped Candy. | 200 |
    | Pre-game 3 (mint) | Bomb Bulb | Start with a Garden Bomb. | 250 |

    - **In play:** tapping a booster that needs a target shows a short prompt above the board, such as "Watering Can: tap a column". Boosters cost no moves.
    - **Badges:** owned boosters show a glossy strawberry count badge. A slot with none left shows a glossy mint "+" badge, and tapping it opens the shop.
    - **Doc follow-up:** the requirements doc should be updated to match, because it still says booster names, effects and prices are TBD.
12. **Free daily second chance:** on the first Out of Moves of the day, the price button reads **"Free"** instead of 300. After that it is 300 coins every time, with no limit per level.
13. **Not enough coins:** tapping the price on Out of Moves opens the shop, and closing the shop returns to Out of Moves.
14. **Undo:** the doc gives one free undo per level but forbids an Undo control on the HUD. So undo has no button: **tap the board with two fingers** on a touch screen, or press **Z** on a keyboard. A short note confirms it ("Last move taken back"). Undo takes back the last swap only; using a booster ends the chance to undo, so a paid booster is never lost to an undo. **Players are not told about the gesture; the owner may want a line for it in the tutorial.**

**Screens and flow**

15. **Home:** Play opens the Map with the current level's Level Start. Tapping the coin counter on Home or Map opens the Booster Shop, since no design shows another way into the shop.
16. **Level Complete:** Next opens the next level's Level Start on the Map. The popup adds a "+N" coin amount beside the coin pile; the design shows the pile only.
17. **Tutorial:** shown automatically the first time level 1 starts, and not reachable later, because the Settings design has no Help entry.
18. **Map:** 8 nodes per screen, the same positions as design 03. Later levels are on further "pages" of the path, reached with the arrow buttons or the mouse wheel. Level Start shows the best stars already earned.
19. **Music and Sound buttons in Pause:** they dim when off, because the pack has no "off" icons.
20. **Popup backdrop:** a blurred, dimmed snapshot of the screen underneath, taken once rather than blurred every frame, to keep phones at 60 fps.
21. **Dropping (v1.0.3):** pieces fall with constant acceleration, 110 cells/s² (a 1-cell drop takes 0.13 s, a full column 0.43 s). New candies enter as a spaced train from above the board, fade in at its top edge, and squash and bounce when they land. The refill starts 0.12 s after a clear (0.19 s after a special).
22. **Input:** swiping a piece onto its neighbour also swaps, in addition to tap-tap.

23. **Portrait map node positions** are traced on the portrait map background (`PORTRAIT_NODES` in `MapScene.ts`). The pack's manifest put them in a straight vertical line that missed the winding path. The landscape positions still come from the manifest.

25. **Tester mode** (v1.2.0) is mine: unlock all, 99,999 coins, Win/Lose/Next buttons. It is for checking levels and is off in the upload build (see "Test every level").

26. **Music** (v1.3.0) is mine: four pieces and two jingles written for this game (the doc leaves audio TBD and asks for original audio). It was checked by measurement (loudness, band balance, seams, note checks), not by ear, so the owner should listen to it.

27. **Coins window** (v1.4.0) is mine, drawn in the Settings popup's style: balance, where coins are kept, and up to 3 Coin packages. The Booster Shop gets a **Get Coins** button (not in design 11), and a failed booster buy opens the Coins window when packages are on sale. Moving the save's coins into DareHop once (`dhCoins`) is also my choice.

**Build**

24. Phaser's mouse and touch code mentions `window.top`, which DareHop's forbidden-code check rejects. A build step (`vite.config.ts`, `stayInFrame`) rewrites it to `window`, the fallback Phaser already uses. `tools/postbuild.mjs` removes the phaser.io banner link so the network check passes.

## Test coverage

The doc has no numbered test cases, so each **specified rule** and each **Acceptance checklist** item is a test.

| Doc section | Tests |
| --- | --- |
| Board (9×10, flexible shapes, berry backing) | R-B1–B3, R-E7, e2e screens |
| Basic match rules (swap adjacent, 3+, invalid swap returns, gravity refill, cascades, goals and moves visible) | R-M1–M7, F2, F3, F13 |
| Smooth falling and refill motion (no overlaps, accelerating fall, pieces land on their cells) | F14 |
| Six regular candies | R-C1, R-C2 |
| Special pieces (three families, no invented combos) | R-S1–S7, R-P1 |
| Blockers and objectives (8 types, damage, cages, collectibles) | R-O1–O6 |
| Level design scope (120 levels, defined layouts, winnable, unique boards, progressive) | R-L1–L5 |
| Music: our own pieces, checked writing, long gapless loops, level themes by page, win jingle | R-A1–A3, F15 |
| Economy (no lives, gems or IAP; +5 for 300; free daily chance; coins; 4+3 boosters) | R-E1–E6, F5, F6, F7 |
| DareHop ads: offers, limits, rewards only for a watched ad, break ad between levels | R-AD1–AD20 |
| Stars from remaining moves | R-ST1, F4 |
| Undo (one per level, not on the HUD; two-finger tap on touch) | R-U1, R-U2, F10, F16 |
| Speed on a slowed CPU (not in `test:e2e`) | P1 (`npm run test:perf`) |
| Saving, DareHop SDK, pause and mute | R-D1–D3, F1, F8, F9 |
| DareHop Coins: where coins live, moving them in once, coinsDelta with saves, unanswered saves, packages | R-K1–K7, F17, F18 |
| Screens 01–12 in both orientations: one screen per image, correct size, real English, no clipped or overlapping controls, touch targets, 4 and 3 booster slots, no forbidden features | `screens.spec.ts` (24 screenshots) |
| Layout switches when the window turns | F11 |
| Locked levels, map | F12 |
| No outside network, static zip, SDK | `screens.spec.ts`, F13, `npm run release` (6/6) |

## Known limits

- **Music not heard by its writer:** the music was written and checked by rules and measurements only. Instrument choices, tempo and mix are easy to change in `tools/songs.mjs` (then `npm run compose && npm run music`).
- **Frame rate:** 60 fps on phones has not been measured on a real phone.
  - With the CPU slowed 4x, the game's own work per frame is 4-6 ms typically and 11.5-15.6 ms for 95% of frames (it varies by run), just inside the 16.7 ms of a 60 fps frame (`npm run test:perf`).
  - A CPU profile of the same play shows the game's code under 1% of samples. Drawing could not be measured, because this machine has no GPU.
  - The game uses 3 texture atlases, about 200 sprites and no per-frame filters.
- **Placeholders:** booster effects, combo recipes, blocker rules, star thresholds and coin amounts are placeholders until the gameplay and economy specs exist.
