# 2048 for DareHop (v1.13.1)

Classic 2048 rules with our own look: glazed ceramic tiles on a sea-teal table, drawn as SVG
from code. Four board sizes (3×3 hard, 4×4 classic, 5×5 and 6×6 relaxed), undo, sounds,
a move counter, milestone toasts, celebrations for 2048 and bigger tiles (sparkles, confetti,
a banner), coins (extra undos and second chances, DareHop Coins when signed in) and saves
after every move. Ads only where DareHop shows them (see Ads).

Source of truth for the rules: *2048 — reference analysis and requirements (stage 1)*,
Dec 4, 2026. Nothing from the reference build (code, art, fonts, text) is in this game.
Choices the doc left open are listed in `CHOICES.md`.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 (DareHop SDK test mode, saves under dh:test:)
npm test             # 46 tests: the doc's 11 test cases + rules, saves, controls, bot benchmark
npm run build        # type-check + build to dist/
npm run package      # build + release/2048-1.13.1-darehop.zip (upload this to DareHop)
```

Local test hook (localhost only): `window.__g2048` exposes the game, the save and `move(dir)`.
`python3 tools/browser_check.py` plays the preview build (`npm run preview`) in headless
Chromium in four window sizes and saves screenshots.

## Folders

| Path | What |
|---|---|
| `src/engine.ts` | Rules: slide, merge once, 90/10 spawn (seeded), win, game over, undo, save format |
| `src/board.ts` | Board drawing and animation (DOM + SVG tile art) |
| `src/main.ts` | Screens, popups, input, sounds, DareHop play time |
| `src/platform.ts` | DareHop SDK (init, storage with revisions, play time, pause/mute, analytics), local fallback |
| `src/audio.ts` | Our sounds, made live with WebAudio |
| `src/coins.ts` | Coin rules: what you earn, what things cost |
| `src/modes.ts` | Rush rules (clock) |
| `src/music.ts` | Our background music (two moods), played live with WebAudio |
| `src/achievements.ts` | The 17 achievements |
| `src/fx.ts` | Celebration effects (sparkles, confetti) on one canvas |
| `src/controls.ts`, `src/store.ts`, `src/timing.ts` | Keys and swipes, the save, the doc's animation times |
| `src/assets/svg/` | Every picture in the game (see below) |
| `tools/make_assets.py` | Draws all SVG assets from code |
| `tools/make_sheet.py` | Builds `asset-sheet.html` / `.png` and `public/cover.png` |
| `tools/darehop/sdk.js` | Copy of DareHop's SDK, served by the dev server; shipped only in the test-site build (`pnpm build:pages`), never in the DareHop zip |
| `tools/darehop/checks.ts`, `tools/darehop-checks.ts` | DareHop's 6 upload checks (`pnpm checks`) |
| `tests/rules.test.ts` | All tests |

## Art

All art is ours, drawn by `tools/make_assets.py` (`npm run assets` regenerates it; needs
`python3`, `fonttools`, `brotli` and Playwright).

- `tiles/tile-2.svg` … `tile-131072.svg`: 17 blank tiles; the game writes the number on top.
  Each doubling has its own glaze; 128–2048 carry painted corner motifs; 4096 and up are dark
  lacquer with gold. Higher tiles reuse the 131072 art.
- `sheet/tile-*-numbered.svg`: the same tiles with the number as outlines (store art, how-to).
- `logo.svg`, `cell-empty.svg`, `bg-pattern.svg`, and 15 icons in `icons/` (stroke uses the text colour).
- `public/cover.png` (1024×1024, no title): the store cover, found by DareHop in the zip root. `tools/make_sheet.py` still draws the old cover with the title, so do not keep the cover it writes.

Font: Baloo 2 (SIL Open Font License, `src/fonts/OFL.txt`), from DareHop's vendor fonts.
The digits in the SVG files are outlines of it, so they need no font.

## DareHop: first game-submit form

Developer console → **Games** → **New game**, then fill the form like this:

| Field | Value |
|---|---|
| Title | `2048` |
| Short description (≤140) | `Slide the tiles, merge equal numbers and make a 2048. Classic and 2-minute Rush modes on four board sizes.` |
| Description | `The classic number puzzle. Every move slides all tiles to one side; two equal tiles that touch merge into one and add to your score. Make a 2048 tile to win, then keep going for 4096 and beyond. Pick a 3×3 board for a hard game, 4×4 for the classic, or 5×5 and 6×6 for a relaxed one; each keeps its own best score. Race the clock in Rush, where big merges add time. Earn coins for extra undos and second chances, and unlock 17 achievements. Light and Dark looks, calm background music. Your game is saved after every move.` |
| Controls | `Swipe on the board, or use the arrow keys, WASD or H J K L. R starts a new game, U or Z undoes a move, Esc goes back to the boards.` |
| Main category | Puzzle |
| More categories | Merge, Brain, Casual, Strategy, Touch Friendly, Relaxing |
| Tags | 2048, numbers, merge, tiles, math, logic, sliding, brain teaser |
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet |
| Languages in the game | English |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | Leave the colour; the build's `cover.png` is used (or upload `public/cover.png` as the store image) |

Coins: ask DareHop ops for the two Coins grants for this game: **`economy.balance.read`** (DareHop Coins
balance, coins sent with saves) and **`economy.exchange`** (coin packages bought with Credits). Then in the
console's Coins tab enter the default coin packages (in this order):

| Id | Title | Credits | Coins | What it buys in one game | Bonus |
|---|---|---|---|---|---|
| `chance` | One more chance | 20 | 100 | 1 second chance, or 2 extra undos (30 + 60) | – |
| `rescue` | Rescue pack | 55 | 300 | 2 second chances (100 + 200) | +9% |
| `comeback` | Comeback pack | 120 | 700 | 3 second chances (100 + 200 + 400) | +17% |
| `marathon` | Marathon pack | 249 | 1,500 | 4 second chances (100 + 200 + 400 + 800) | +20% |

Each pack is sized to a step of the in-game price ladder (second chance 100 × 2ⁿ, extra undo 30 × 2ⁿ in the
same game), so a pack is always "this many more chances" with nothing left over. Base value 5 coins per
Credit (100 coins = 20 Credits = $0.20 at 100 Credits per dollar); bigger packs give up to 20% more.
A normal 4×4 game earns about 50–150 coins, so the smallest pack is about one game of play.
Packages live on DareHop, not in the build: change them in the console, no new version.
Without the grants the game still works: coins stay in each player's save, and "Get coins" shows no packages
(with only `economy.balance.read`, coins are DareHop Coins but no packages show).

## Modes, stats and achievements

Spec: project doc `claude/2048-v1.4-spec.md` (Daily was removed in v1.6.0).

| | Classic | Rush |
|---|---|---|
| Boards | 3×3, 4×4, 5×5, 6×6 | 3×3, 4×4, 5×5, 6×6 |
| Clock | — | 120 s from the first move, +5 s per merge into 128+, max 5:00 |
| Undo | 1 free, +2 after 2048, buy more | None |
| Second chance | Yes (coins) | No |
| End | No moves left | Time's up or no moves left |

Stats (trophy button on Home): totals, Classic best/best tile/games per board, Rush best per board, and the
17 achievements (each pays coins once; list in `src/achievements.ts`).

## How to play (v1.7)

A rules guide in six sections, opened before the first game (Skip / Play), from the **?** button on Home and
from Settings: **Basics**, **Merging** (before → after tile pictures for each merge rule), **Score & end**
(score, best, win, game over, biggest tile per board), **Undo & coins** (free and bought undos, second
chance, earning table, board rates), **Rush** (clock rules) and **Controls** (keys, saving, Settings, Stats).
Its numbers are read from the rules code (engine, coins, modes), so the guide changes when the rules do.

## Background music (v1.6)

Our own music, composed in code and played live with WebAudio: no audio files, nothing licensed, no
size added to the zip. Settings has **Music** (on by default) next to **All sound** (the speaker button).

| Where | Mood | Tempo | Sound |
|---|---|---|---|
| Home, Classic | Calm | 78 BPM | Soft electric-piano chords (Fmaj9, Dm9, B♭maj9, C6/9), a ceramic "tink" melody in F major pentatonic that changes over a 32-bar cycle, warm bass, quiet brushed hats |
| Rush | Drive | 120 BPM | Kick on every beat, hats, eighth-note bass, chord arpeggios (Am, F, C, G); the last 30 s add sixteenth hats and a high arpeggio |

The music dips under big moments (win, new highest tile, game over), switches mood at the next bar line,
and stops with pause, mute and DareHop's settings. Listen without the game: `npm run dev`, open
`/tools/music-preview.html` (renders WAV in the browser; dev only, not in any build).

## Looks and very big tiles (v1.5)

- **Settings → Look:** Light (default) or Dark. Kept in the save (follows the player across devices on
  DareHop) and mirrored in the browser (`dh2048:theme`) so the page opens in the right look at once.
- **Biggest possible tile** per board is 2^(cells + 1): 3×3 → 1,024, 4×4 → 131,072, 5×5 → 67,108,864,
  6×6 → 137,438,953,472. Making it shows "Perfect board!". Tile art exists up to 131,072; bigger tiles
  use the 131,072 art, and tiles with 7+ digits read 1M, 16M, 137B. Milestone coins stop at 1,000 per tile.

## Coins

| Earn | Coins |
|---|---|
| Merge into 128 / 256 / 512 / 1024 / 2048 … | 1 / 2 / 3 / 4 / 5 … (+1 per doubling) |
| First 512 / 1024 / 2048 / 4096 / 8192 in a game | 10 / 25 / 100 / 200 / 400, then ×2 up to 1,000 per tile |
| End of a game | 1 per 200 points |
| Coin ad in the Coins popup | 30, up to 5 a day |
| Board factor (milestones and end of game) | 3×3 ×2, 4×4 ×1, 5×5 ×0.6, 6×6 ×0.4 |

| Spend | Price |
|---|---|
| Extra undo (when the free ones are used up) | 30, then 60, 120 … in the same game |
| Second chance at "No moves left": clears the 3 smallest tiles (2 on 3×3) | 100, then 200, 400 … in the same game |

Signed-in players with the grant: the balance is DareHop's (`economy.getCoins`); coins earned or
spent go out with the next save as `coinsDelta`, once each (each save carries a random id, so a
save that got no answer is recognised on the next conflict). "Get coins" in the Coins popup lists
`economy.getPackages()` and buys with `economy.buyPackage()` (DareHop shows the price dialog).
Guests (DareHop drops their `coinsDelta`) and the playtest page keep coins in the game's own save.
Analytics: `coins_spent` (item, price), `package_bought`.

## Login (v1.13, SDK 1.3)

No Log in button in the game; the DareHop site's own bar has one. A guest on DareHop who taps the coin counter gets
**"Log in to use Coins"** and a **Log in** button in the Coins popup, in place of the coin packs (`packsView` in
`src/rewards.ts`); signed in, the packs show as before. That button (`platform.login`, `DareHop.player.login()`): the game is saved first and
saves nothing while the window is open or after a login, because DareHop then moves the guest save to the account (only when
the account has no 2048 save) and starts the game again. At the next start the coins in that save go to the DareHop balance
with the save that sets them to 0 (`platform.takeSavedCoins`), so they count once. The server may lower them to the game's
Coin limits, if ops set any. Locally: `npm run dev`, then open it with `?darehop_player=guest`. Analytics: `login` (from, status).

## Ads (v1.9, SDK 1.2)

DareHop plays the ads over the game and paces them (none in the first minute, then at most one every 2 minutes);
it pauses and mutes the game meanwhile. The game only asks (`src/rewards.ts` has the rules, `src/platform.ts` the calls):

| Ad | When | What the player gets |
|---|---|---|
| Break (`ads.break("game_end")`) | Try again / Play again / New game, after a game of 10+ moves | Nothing; the next game starts after it |
| Rewarded (`ads.rewarded("second_chance")`) | Classic, "No moves left", once per game. While it is on offer the card has only the ad button, no Coin price; after it (or with no ads) the paid Second chance | A free second chance (clears tiles like the paid one; the paid price doesn't go up) |
| Rewarded (`ads.rewarded("undo")`) | Classic, free undos used up: Undo opens "Out of undos" with only the ad button; up to 3 per game, then undos cost Coins again | One undo, used at once |
| Rewarded (`ads.rewarded("coins")`) | Coins popup, "Get coins"; 5 a day, 10 minutes apart (`src/coinAd.ts`) | 15 coins |

All reward ads share one wait (v1.13): 2 minutes after an ad watched to the end (status `viewed`, saved as `rewardAdAt`);
closed early or no ad starts no wait. Meanwhile the button is greyed and reads "Next ad in m:ss". The coin ad keeps
its own 10 minutes and 5 a day as well. No ad ever doubles Coins.
Rewards only for an ad watched to the end; closed early or no ad gives a short note. The buttons only show when
`DareHop.ads.enabled` (never on older DareHop sites, the playtest page or without the SDK). Names avoid `ad-`
(ad blockers hide such elements). Locally `npm run dev` plays the SDK's 1.5 s pretend ad; add `?darehop_ads=nofill`,
`dismiss` or `off` for the other outcomes. Analytics: `ad_break` (status), `ad_reward` (item, status).

## Testing levels and rounds

2048 has no levels, so it has no URL switches (`?unlock`, `?level` …). `pnpm test` runs the rules, coin, Rush and
music tests, and the ads, login, sound and play time tests (88). In the browser, the helper `window.__g2048` (game, save, move, endGame, showOver, setTheme …) is
on everywhere except DareHop's player site (SDK environment `portal`). Saves use the keys `2048:save` and
`2048:theme`.

Coin packages: see [COIN_PACKS.md](COIN_PACKS.md).

## Upload

1. `npm run package` → `release/2048-1.13.1-darehop.zip` (index.html at the zip root, 6 files, 0.7 MB).
2. Fill the first submit form (table above) and press **Save and upload a build** (or open the game → **Versions** later) → upload the zip.
3. Wait for the six automatic checks (structure, size, sdk, network, forbidden, manifest).
   Checked locally with DareHop's `checks.ts`: 6/6 pass.
4. Open the **preview**, play a game, then add release notes ("v1.8.0: coin packs in the Coins window; coin rules moved to How to play") and **Submit** for review.

## How it talks to DareHop

- `init()` at start; `game.loading(1)` once the save is loaded.
- Save: one key `save` (settings, best score and best tile per size, the game in progress per
  size), written after every move with `expectedRevision`. Writes are merged so only the newest
  state is sent; on `save_conflict` this device's state wins.
- Play time: `gameplayStart()` at the first move on a board (and again after a popup, the win message
  or a pause, if the game is still on); `gameplayStop()` at popups, the win message, pauses, game over,
  New game (before a break ad) and Home. DareHop keeps no rounds or scores: best scores stay in the save.
- `pause` / `resume` stop input and sound and show "Paused"; `settings.muted` overrides our toggle.
- Analytics: `game_start`, `milestone`, `win`, `game_over`, `undo`, `restart`, `coins_spent`, `package_bought`, `rush_end`, `achievement`, `perfect_board`, `theme`.
