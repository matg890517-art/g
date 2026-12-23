# Mallow Meadow — status

> Copied from the claude.ai project "Game EcoSystem" (claude/mallow-meadow-status.md) on 2026-12-08. This repo copy is now the source of truth; newer versions are in `../CHANGELOG.md`. Reference study: project doc claude/match3-reference-analysis.md.

Match-3 for DareHop (original track). Source of truth for rules: GAME-REQUIREMENTS-v1.md (Dec 4, 2026), designs 01–12 (24 images), mallow-meadow-assets-v1 pack.

**On DareHop (test):** live as 1.4.1 (first release Dec 7, 2026), Coins enabled. Console: https://dev.test.darehop.com/console/games/90ed4f56-d387-44d6-a66f-005dfa8de832 · In the repo: 1.8.0.

## Coin packs (set on DareHop Dec 7, 2026 by Claude, owner's Windows Chrome)

| id | title | credits | coins | ≈ US$ | bonus | buys |
| --- | --- | --- | --- | --- | --- | --- |
| `seed-pouch` | Seed Pouch | 99 | 600 | $0.99 | – | two +5 moves, or about 3 boosters |
| `flower-basket` | Flower Basket | 499 | 3,300 | $4.99 | about +10% | eleven +5 moves |
| `greenhouse-chest` | Greenhouse Chest | 999 | 7,500 | $9.99 | about +25% | twenty-five +5 moves |

- Earn/spend: +5 moves costs 300 (first one each day free); boosters 150–250; a level pays 10 per star plus 20 on the first clear. The Seed Pouch ≈ 15 level wins.
- The Coins window lists 3 packs; a 4th (Garden Vault, 1,999 → 17,000) needs a 2 × 2 window first.
- Not checked yet: buying a pack inside the live game.

## Versions
- **1.8.1 (23 Dec 2026):** No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.
- **1.8.0 (repo, 20 Dec 2026):** owner's rules: login only from the Coins window ("Log in to use Coins" + Log in in place of the packages, `coins()` in `src/scenes/PopupScene.ts`); 2-minute wait between reward ads after one watched to the end (`rewardAdWait` in `src/state/ads.ts`, `rewardAdAt` in the save); Out of Moves: the ad +5 has no Coin price beside it (`outOfMovesWithAd`). Tests R-AD18–20 and the login checks in `tests/unit/login.test.ts`. Not seen in a browser yet.
- **1.7.0 (repo, 18 Dec 2026):** SDK: no rounds or scores; play time from gameplayStart/Stop. Code: `gameplay` in `src/platform/darehop.ts`, `resumePlay` in `src/scenes/GameScene.ts`, tests `tests/unit/login.test.ts`.
- **1.6.0 (repo, 16 Dec):** Log in button for guests in the Coins window (SDK 1.3), and DareHop's pause and mute checked and fixed. Code: `login` in `src/platform/darehop.ts`, `otherSaved` in `src/state/wallet.ts`, `open` and `followHost` in `src/state/store.ts`, tests `tests/unit/login.test.ts`.
  - Not seen in a browser yet: the Coins window with the button (both orientations), a login in the SDK's test mode, pause during a level, a popup and the win celebration.
  - The Playwright tests were changed for SDK 1.3 but not run.
  - A level in progress is not saved, so a login from Out of Moves → Shop → Coins ends that attempt.
- **1.5.0 (repo, 15 Dec):** DareHop ads (owner asked for ads in every game). Code: `src/state/ads.ts`, numbers in `AD_RULES` (`src/config/rules.ts`), tests `tests/unit/ads.test.ts`.
  - Break ad: Next and Retry on Level Complete, Retry on Level Failed; not after fewer than 5 moves, not on Restart from Pause or Map, not in tester mode (`?unlock`, `?tester`).
  - "Watch ad · +5" on Out of Moves: after the free daily chance, once per level attempt; since 1.8.0 in place of the 300 coins (not beside them), 2 minutes after the last reward ad.
  - "Watch ad · +50" in the Coins window: 5 a day, 10 minutes apart, limit kept in the save.
  - Not checked in a browser: owner playtest (test portal: Settings → Test ads), both orientations.
- **1.4.2 (repo, 8 Dec):** added to the monorepo (save key `mallow-meadow:progress`, old `progress` read once; console helper `__mm`; switches `?unlock`, `?level=N`, `?tester`).
- **1.4.1 (Dec 6):** square store cover `cover.jpg` 1200 × 1200 made from the pack's art (`tools/make_cover.py`); COIN_PACKS.md; full New game form values in the README. Known gap: the rule TEST TOOLS asks for `?autoplay`, `?speed` and `__mm.goto()/win()`; the game has its own tester mode instead.
- **1.4.0:** DareHop Coins (coinsDelta with each save; existing coins moved over once; save-id guard against double counting); Coins window with up to 3 packs; sign-in reload banner. Code: `src/state/wallet.ts`, `src/platform/darehop.ts`.
- **1.3.0:** our own music (Greenhouse Waltz, Garden Path, Sugar Bloom, Honeybee Hop, win/fail jingles), written in `tools/songs.mjs`, rendered with GeneralUser GS, all at −16 LUFS. Owner: "sounds good".
- **1.2.0:** tester mode (`?tester`, `?level=N`, TEST bar); two-finger tap undo on touch; speed check (4–6 ms per frame on a 4× slowed CPU).
- **1.1.0:** 120 levels (1–30 by hand, 31–120 from `tools/gen-levels.ts`, move limits set by the bot); 15 map pages.
- **1.0.3:** falling animation rewritten (gravity, spaced refill, squash and bounce); booster art polished.
- **1.0.2:** real boosters: Trowel 200, Garden Rake 250, Watering Can 250, Breeze 150; pre-game Extra Moves 150 (from level 8), Striped Seed 200, Bomb Bulb 250; one of each free once.
- **1.0.1:** portrait map nodes on the path; 13 SVG effect textures. **1.0.0 (Dec 5):** Phaser 4.2 + TS + Vite; screens 01–12 both orientations; Fredoka; synthesised sound effects.

## Open decisions for the owner
1. Undo gesture: should the tutorial mention the two-finger tap?
2. Placeholders to replace: the seven combo recipes, blocker rules (2 hits each), star thresholds (15% / 30% of moves left), coin amounts; booster prices need balancing.
3. Free daily chance: the first second chance of the day shows "Free" instead of 300.
4. Coins: still to check a pack purchase inside the live game.
5. Level 1: 30 moves and 5 colours (the design's example was 25 moves).
6. Frame rate: drawing speed still needs a check on a real phone.

The full list of build choices is in the README, "Choices made in this build".
