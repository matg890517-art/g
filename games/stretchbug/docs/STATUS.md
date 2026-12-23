# Stretchbug — status

> Copied from the claude.ai project "Game EcoSystem" (claude/stretchbug-review.md) on 2026-12-08. This repo copy is now the source of truth; newer versions are in `../CHANGELOG.md`.

Updated: 2026-12-07 · Build then: **stretchbug-1.3.9-darehop.zip** (6/6 DareHop checks, 41/41 tests) · **Live on DareHop test: 1.3.9** · In the repo: 1.7.1 (login + ad rules; 1.6.0 play time; see CHANGELOG).
Game: our Longcat-style slide-to-fill puzzle (reference study: project doc claude/longcat-reference-analysis.md). Phaser 4 + TS + Vite.

Links:
- Developer console: https://dev.test.darehop.com/console/games/11788f3d-cafa-4ba8-8537-6ce68e5edb07
- Player page: https://test.darehop.com/g/stretchbug
- Test site: https://matg890517-art.github.io/g/play.html?g=stretchbug

Music: project doc claude/stretchbug-music-brief.md. The owner accepted the two original songs on 2026-12-06 ("sounds good. use them").
Claude's own choices: `CHOICES.md`.

## Log
- **2026-12-07 — Coin packages set on the Coins tab by Claude** (owner: "set the coin pack for me in dev.test.darehop.com site in window computer").
  - Done in the owner's Windows Chrome (Claude in Chrome, Browser 2) in Claude's own tab; the owner's tab was left alone.
  - Before: the Coins tab had **no packages** ("Coins enabled", empty list), so nothing was changed or retired.
  - Saved ("Coin packages saved"): `coins-small` "Handful of Coins" 99 Credits → 250 Coins ($0.99); `coins-bag` "Bag of Coins" 499 → 1,400 ($4.99); `coins-chest` "Chest of Coins" 999 → 3,150 ($9.99).
  - From `COIN_PACKS.md`, written to the rule "COIN PACKS": each package fits one Credit pack (99 / 549 / 1,199); bigger packs give about +11% and +25%; the smallest buys about 3 full Hints. Replaces the 6 Dec suggestion (50 → 500, 99 → 1,200, 249 → 3,500).

## Coin packages (`COIN_PACKS.md`, on the Coins tab since 2026-12-07)

| id | title | credits | coins | ≈ US$ | bonus vs smallest | what it buys |
| --- | --- | --- | --- | --- | --- | --- |
| `coins-small` | Handful of Coins | 99 | 250 | $0.99 | — | 10 Hint steps (3 full Hints) or 25 Undos; about 17 levels at 3★ |
| `coins-bag` | Bag of Coins | 499 | 1,400 | $4.99 | about +11% | 56 Hint steps |
| `coins-chest` | Chest of Coins | 999 | 3,150 | $9.99 | about +25% | 126 Hint steps |

- Game prices: Undo 10, Hint step 25 (a full Hint is 75). A level pays 5 / 10 / 15 Coins.
- The popup shows the first 3 packages in console order.
- Open: if the planned Coins update changes the Hint or Undo prices, resize these packages with them.

## Testing levels
- URL switches `?unlock`, `?level=N`, `?autoplay`, `?speed=1-8`, `?bg=flat` (no `?seed`: no randomness). Off only when the SDK environment is `portal` (from 1.3.10).
- Tester mode: tap the version number in Settings 5 times.
- Console: `__sb.goto(n)`, `__sb.win()`, `__sb.lose()`, `__sb.unlockAll()`, `__sb.setCoins(n)`, `__sb.save`, `__sb.app`, `__sb.resetSave()`.
- `pnpm test` plays all 100 stored solutions to a win.

## Update plan (owner)
- **Next — Coins (approved):** tune prices and rewards; a bonus for a whole pack at 3★ and a small daily first-play bonus; total stars on Home.
- **Then — Packs 11–20 (approved, without Daily Puzzle):** 200 levels, boards up to 11×11 / 12×12; fix the Pack 2 difficulty dip; optional third song "Deep Garden".
- **Declined:** cosmetics; Daily Puzzle.

## Versions
- 1.7.1 (23 Dec): No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.
- 1.7.0 (20 Dec): login only from the Coin counter ("Log in to use Coins"); one 2-minute wait for both reward ads (`REWARD_AD_WAIT_MS`, `rewardWaitMs`, `coinAdNow` in `src/ads.ts`), started only by status "viewed"; the ad hint is the Hint button itself while offered (`buildHint` in `src/scenes/Play.ts`), "Next ad in m:ss" greyed meanwhile. 79/79 tests; tsc clean. Not seen in a browser: the Hint button countdown.
- 1.6.0 (18 Dec): SDK: no rounds or scores; play time from gameplayStart/Stop. `roundStart`/`roundEnd` (game.start/game.end) removed; `levelStart` + `firstInput` in `src/platform/darehop.ts` hold the start until the first slide or hint. New `darehop-sdk.d.ts`; tests in `tests/ads.test.ts`.
- 1.5.0 (16 Dec): Log in button for guests in the Coins popup (SDK 1.3); guest Coins are in the progress save; DareHop's pause and mute checked and fixed. Code: `login` in `src/platform/darehop.ts`, `setup` and `otherSaved` in `src/coins.ts`, `src/main-hooks.ts`; tests `tests/login.test.ts`.
  - Not seen in a browser yet: the popup with the button (both layouts, opened from a Hint without enough Coins too), a login in the SDK's test mode, a pause during a slide, a hint replay and the win celebration.
  - A level in progress is not saved, so a login during a level starts that level over.
- 1.4.0 (15 Dec): DareHop ads (owner asked for ads in every game). Code: `src/ads.ts`, `src/coin-ad-limit.ts`; tests `tests/ads.test.ts`.
  - Break ad: Next and Retry on Level Complete after 5 or more slides; never on Stuck, Restart, Home or Level Select, nor in tester mode or `?autoplay`.
  - "Watch ad" beside the Hint: one step per visit to a level; the stars treat it as a paid Hint.
  - "Watch ad · +30" in the Coins popup: 5 a day, 10 minutes apart; the limit is in the progress save and Reset progress keeps it.
  - Not checked in a browser: owner playtest (test portal: Settings → Test ads), both orientations.
- 1.3.9: Coins popup status line no longer covers the third pack button (`src/ui/coins-ui.ts`); "Purchase cancelled." only when the player declines DareHop's dialog.
- 1.3.8: packs asked for fresh each time the popup opens; busy servers / lost connections retried once; every outcome in words with Try again (`packsError()` in `src/coins.ts`). Platform causes: no packs or frozen → empty list; missing grant → `capability_denied`; build not live → "session expired".
- 1.3.7: music accepted; test tools; `CHOICES.md`; README "Testing levels and rounds".
- 1.3.6: original MIDI music with the game's own synthesiser; garden sound effects; DareHop pause and a hidden tab silence all sound; tester mode.
- 1.3.5: animated SVG head; Hint icon redrawn. 1.3.4: icons redrawn as SVG; Stuck restarts by itself; swipe between packs.
- 1.3.3: rotation keeps the level; pause menus return to the level; first-run How to Play; Flowers switch; cut art redrawn as SVG.
- 1.3.2: Home demo gets stuck before solving. 1.3.1: drift fix, more flowers. 1.3.0: flowers, live Home board. 1.2.0: DareHop Coins, stars by help used, Reset progress. 1.1.0: 100 levels.

## Still open
- The Home demo shows the full solutions of levels 6, 7, 8, 21, 24 and 27 (owner's choice).
- Pack 2 opens shorter than Pack 1 ends.
- Coin prices and rewards are first guesses.
- On a real phone, check: flowers, swipe feel, Stuck timing, head animations, music volume.
- The popup shows only the first three Coin packages; a fourth would need room in the popup.
