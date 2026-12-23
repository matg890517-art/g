# Tile Harbor

A block-puzzle game for DareHop with a harbor theme. Drag cargo crates from the tray onto the dock. Fill a row or a column to clear it, and clear again within three moves to build a combo.

Vite builds the TypeScript game. A Phaser 4 scene loads the sprite sheets, updates the game, and renders the board, tray, and effects on its Canvas renderer. The menus and HUD use HTML and CSS.

## Modes

| Mode | Board | Rules |
|---|---|---|
| Classic: Free Harbor | 8×8 | Endless. Score milestones (1,000 / 2,500 / 4,000 …) each give +1 Replace, up to 5. Every 3rd tray is a "smart" tray: all three pieces can be placed, and the set favours line clears. |
| Adventure: Harbor Journey | 8×8 | 36 levels in 4 harbors (Sunny Cove, Coral Sunset, Misty Isles, Moonlit Port). Complete rows or columns to remove every marked blocker. Early levels split each line into separate gaps. Later layouts combine multiple lines and pieces that span two lanes. Trays are seeded per level, so a retry deals the same pieces. 1–3 stars by pieces used. Finishing a harbor unlocks the next harbor and its environment. |
| Rush: Cargo Rush | 8×8 | 120-second timer. A combo of x2 or more adds 2–5 s. When no piece fits, the tray is replaced and 10 s are lost. |
| Daily: Captain's Challenge | 8×8 | The same seed for everyone on a given day. Reach the day's target to keep the streak. The reward is 100 coins, plus 50 per streak day up to +300. |
| Mini: Little Dock | 6×6 | Short sessions. The piece pool has nothing longer than 3 cells. |
| Zen: Peaceful Harbor | 10×10 | No game over. Every piece dealt fits the board. Replace is free. |

Also included:

- **Stash.** It holds one piece. Drag a tray piece onto it to store the piece; if the stash is full, the two pieces swap.
- **Replace.** It deals new pieces into the tray slots that are still full.
- **Continue.** Once per run (not in Zen), a free Continue clears the middle rows.
- **Menus.** Daily login Rewards (7 days, coins), Themes (harbor environments bought with coins or unlocked in Adventure), Ranking (your top 10 runs per mode), Stats, Settings (music, sound, vibration), and a playable How to Play tutorial.

The start menu displays the records for Classic, Rush, Mini, and Zen. During play, those modes show their own records, Adventure shows its round, and Daily shows the challenge date. With DareHop’s economy grant and a signed-in player, the menu reads the SDK Coin balance and sends earned or spent Coins with the profile save. Tap the Coins counter to see packages supplied by DareHop. Guests' Coins are part of their save. Coin packages: see [COIN_PACKS.md](COIN_PACKS.md).

## Saves and login

- Inside DareHop every game is saved with `DareHop.storage`: in the account for signed-in players, in this browser for guests. Outside DareHop it is saved in `localStorage`. Before 1.3 guests' games were only in `localStorage`, where DareHop cannot move them; the first start takes such a game over once.
- The game has no Log in button of its own (DareHop's bar has one). A guest who taps the Coin counter sees "Log in to use Coins" and a **Log in** button in the Coins popup, in place of the packs (`DareHop.player.login()`, SDK 1.3; hidden where DareHop can't do it). The game is saved first and saves nothing after that, because DareHop moves the guest save to the account and starts the game again. An account that has a Tile Harbor save keeps its own.
- Coins in a save move to the DareHop balance once, in the same write that sets them to 0. Opening the game without playing writes no save, because an empty one would keep guest progress from moving.
- `pnpm dev` uses the shared `scripts/darehop-sdk.js`. While that is SDK 1.2, the button does not show locally.

## Ads

DareHop plays the ads (SDK 1.2); on older hosts and without the SDK the buttons are hidden and no ad is asked for.

- **Between runs.** A break ad may play after a finished run, on the way to the next one (Restart, Play, Retry or Next on a result card), when the run had at least 20 seconds of play. Never during a run, from Pause, or on the way to the menu.
- **Replace, Adventure only.** When the Replaces are used up, one ad per level try deals new pieces. The other modes keep best scores, and Daily is the same for everyone, so they have no such ad.
- **Coins.** The Coins popup has an ad worth 50 Coins (a first clear of an Adventure level pays 50–70), 5 a day, 10 minutes apart.
- **No wait between reward ads (1.5.1; `REWARD_AD_WAIT_MS` in `src/offers.ts` is 0).** The Coin ad keeps its own 10 minutes, with "Next ad in m:ss" on its button. Closed early or no ad: no reward and a short line. Rewards are only ever ads: no Coin price for the same reward.

## Art

Every sprite is drawn straight from the sheets in `src/assets/`. Nothing is cut out of them.

- `bg-menu.webp` and `bg-game.webp` are the two backgrounds, used whole. The 8×8 board is part of `bg-game.webp`. The 6×6 and 10×10 boards reuse the original board’s individual wood tiles. `harbor-journey.webp` is the continuous map artwork behind the 36 level nodes.
- `sheet-*.webp` are the transparent sprite sheets. `src/atlas.ts` lists where each sprite sits on its sheet. `tools/atlas.py` produced that file by measuring the sheets; run it again only if a sheet is replaced: `python3 games/tile-harbor/tools/atlas.py`.
- `art/source/` keeps the original images, including the two target mockups (`target-menu.webp`, `target-game.webp`).
- Some things have no sprite: the in-game "Tile Harbor" title, popup buttons, toggles and the score pill. These are text or CSS styled to match. The text font is Fredoka (SIL Open Font License, `public/fonts/OFL-Fredoka.txt`).

## Layout

The game screen is a portrait stage of 941×1672 design pixels, with the same coordinates as `bg-game.webp`. On a wide frame it sits centred over a blurred harbor. The menu is a 1672×941 landscape stage on wide frames and a 941×1672 portrait stage on tall ones.

## SDK use

| Call | When |
|---|---|
| `DareHop.init()`, `DareHop.game.loading()` | On load |
| `DareHop.game.gameplayStart()` / `gameplayStop()` | Play time (DareHop keeps no rounds or scores): start after the run's first move, stop at menus, popups, pause, a hidden tab, game over and before an ad |
| `DareHop.player.login()` | Log in button in the Coins popup, for guests |
| `DareHop.storage.get/set("profile")` | Save progress with a revision check and apply changes to the Coin balance |
| `DareHop.economy.getCoins()` / `getPackages()` / `buyPackage(id)` | Read the balance and packages, and open the host’s purchase dialog |
| `DareHop.ads.break("run_end")` / `rewarded("replace" or "coins")` | See [Ads](#ads) |
| `DareHop.analytics.event(...)` | `run_start`, `game_over`, `daily_complete`, `daily_reward` |
| `DareHop.on("pause" / "resume" / "settings" / "player")` | Pause stops play, timers, input and sound; mute is silent at once; a login or logout elsewhere asks for a reload |

## Run locally and build

```bash
pnpm dev tile-harbor
pnpm --filter tile-harbor test
pnpm --filter tile-harbor build:pages
pnpm --filter tile-harbor release  # games/tile-harbor/release/tile-harbor-1.5.1-darehop.zip
```

Manifest values for the developer console:

- Title: `Tile Harbor`
- Short description: `Drag cargo crates onto the dock, clear rows and columns, chain combos.`
- Controls: `Drag pieces with the mouse or your finger.`
- **Main category** — Puzzle
- **More categories** — Brain, Casual, Strategy, Relaxing, Touch Friendly
- **Tags** — block puzzle, tile placement, line clear, drag and drop, grid puzzle, combos, cargo, harbor
- Orientation: `portrait`
- Devices: `desktop`, `mobile`, `tablet`
- Languages: `en`
- Age rating: `everyone`
- SDK version: `1.0`

## Versions

- 2026-12-10 · 1.0.0 · Migrated Tile Harbor to Vite, Phaser 4 and TypeScript for the DareHop games workspace.
- 2026-12-11 · 1.1.0 · Added the playable tutorial, continuous Adventure map and blocker goals, generated board grids, and revised the HUD, including an all-mode high score.
- 2026-12-11 · 1.1.1 · Formatted the bundled Fredoka license references as plain text for DareHop validation.
- 2026-12-11 · 1.1.2 · Switched to current DareHop SDK calls and added a Coin package picker backed by the SDK.
- 2026-12-15 · 1.2.0 · Added DareHop ads: a break ad between runs, one extra Replace per Adventure try, and a Coin ad in the Coins popup (+50, 5 a day, 10 minutes apart).
- 2026-12-16 · 1.3.0 · Log in button for guests in the Coins popup. Guests' games are now in the DareHop save, so they move to the account, and their Coins become DareHop Coins once. An account's own save is always used; before, a newer copy in the browser replaced it. Saving goes on after a conflict or a lost answer. DareHop's pause also stops animations, end-of-run cards and keys, and mute is silent at once. Not seen in a browser yet.
- 2026-12-18 · 1.4.0 · SDK: no rounds or scores; play time from gameplayStart/Stop. Best scores and rankings stay in the game's own save.
- 2026-12-20 · 1.5.0 · Login only from the Coin counter (guests see "Log in to use Coins"); 2-minute wait between reward ads, started only by an ad watched to the end, "Next ad in m:ss" meanwhile.
- 2026-12-23 · 1.5.1 · No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.
