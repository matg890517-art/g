# 2048 — status

> Copied from the claude.ai project "Game EcoSystem" (claude/2048-status.md) on 2026-12-08. This repo copy is now the source of truth; newer versions are in `../CHANGELOG.md`. Other project docs for this game: claude/2048-v1.4-spec.md, claude/2048-variant-ideas.md, claude/2048-reference-analysis.md.

Classic 2048 for DareHop with our own look (glazed ceramic tiles; Light and Dark looks). Built from the stage-1 doc "2048 — reference analysis and requirements (stage 1)" (Dec 4, 2026); the ChatGPT stages were skipped at the owner's request: all art is our own SVG drawn from code (`tools/make_assets.py`), all music and sounds composed in code. Nothing from the Poki/Cirulli build ships. Not Phaser: TypeScript + Vite, DOM + SVG.

Developer console (test site): https://dev.test.darehop.com/console/games/ccec238d-2f89-4e20-817b-d795b3332343 — **Live · 1.8.0** (first release Dec 7, 2026), Coins enabled. Test site: https://matg890517-art.github.io/g/play.html?g=2048

## 1.13.2 — 23 Dec 2026 (no wait between reward ads)

- No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

## 1.13.1 — 21 Dec 2026 (owner's ad rule)
- Coin ad gives 15 coins (was 30), so 5 a day (75) stays below the smallest pack (100); owner's ad rule of 2026-12-21.
- Checks: tests, build and DareHop's 6 checks passed.

## 1.13.0 — 20 Dec 2026 (owner's login and ad rules)
- Login only from the Coin counter: a guest's Coins popup shows "Log in to use Coins" and Log in in place of the packs; no other Log in or "log in to keep" text.
- Reward ads only by ad and one wait for all: 2 minutes after an ad watched to the end, "Next ad in m:ss" meanwhile. Second chance and extra undo: the ad while it is on offer, the Coin price only after it. Coin ad kept (30, 10 minutes, 5 a day).
- Not seen in a browser yet: the "Out of undos" window and the greyed buttons.

## 1.12.0 — 18 Dec 2026 (play time)
- SDK: no rounds or scores; play time from gameplayStart/Stop. Play time starts at the first move, not when a board opens.

## 1.11.0 — 16 Dec 2026 (login button)
- Guests can log in from the Coins popup (SDK 1.3). First of the g games with it; the owner tries it before it is uploaded.
- Checked in the browser with the SDK's test mode: login window closed, login with an empty account (board, score and 240 coins moved, balance 1,000 → 1,240), login with an account that has a game (that game is kept), and the popup at 360×640 and 740×360.
- Mute and pause checked in the built game with DareHop's host code, measuring the sound that comes out: silent while paused or muted, also after quick changes; no moves while paused.
- Not checked: the real login window on DareHop, and a real phone.

## 1.10.1 — 15 Dec 2026 (fix: Rush end screen)
- Buying Coins after a Rush game showed the Classic end screen (`fillPacks` called `showOver`). Now `refreshChance` in `src/main.ts` only updates the second chance button, for packs and the Coin ad. Checked by reading: `main.ts` cannot run in the unit tests.

## 1.10.0 — 15 Dec 2026 (coin ad)
- The owner asked for an ad for Coins in every game: "Watch an ad: +30 coins" in the Coins popup, 5 a day, 10 minutes apart. Rules in `src/coinAd.ts`, button in `showCoins` (`src/main.ts`); limit in the save, stricter one kept on a save conflict (`platform.onConflict`).
- Not seen in a browser yet: the popup with both ad buttons on a phone, portrait and landscape (it scrolls if it is too tall).

## 1.9.0 — 14 Dec 2026 (DareHop ads, SDK 1.2)
- Break ad between games; rewarded "free second chance" (once per game) and "+1 undo" (up to 3 per game) in Classic. Rules in `src/rewards.ts`, calls in `src/platform.ts`, screens in `src/main.ts`.
- Checked in the browser (dev server, SDK debug mode): the break ad pauses with reason "ad" and the new game starts after it; a quick restart has no ad; both rewards given only for a watched ad, paid prices unchanged, no Coins spent; "closed early" note in portrait; with ads off no buttons; no console errors.
- Needs the darehop branch `feat/game-ads-sdk` (not on the live sites): there the buttons stay hidden and no ad plays.
- 54 tests (8 new in `tests/rewards.test.ts`), tsc clean.

## Coin packages (live on dev.test.darehop.com since 2026-12-07)
Entered on the test console's Coins tab at the owner's request (owner's Windows Chrome): "Coin packages saved". Not yet checked: buying a pack in the live game as a signed-in player.

Each pack is sized to a step of the in-game price ladder (second chance 100 × 2ⁿ and extra undo 30 × 2ⁿ within one game). Limit 6 packages per game; 4 used.

| Id | Title | Credits | Coins | What it buys in one game | Bonus |
|---|---|---|---|---|---|
| `chance` | One more chance | 20 ($0.20) | 100 | 1 second chance, or 2 extra undos (30 + 60) | – |
| `rescue` | Rescue pack | 55 ($0.55) | 300 | 2 second chances (100 + 200) | +9% |
| `comeback` | Comeback pack | 120 ($1.20) | 700 | 3 second chances (100 + 200 + 400) | +17% |
| `marathon` | Marathon pack | 249 ($2.49) | 1,500 | 4 second chances (100 + 200 + 400 + 800) | +20% |

- Base value 5 coins per Credit. Earning, for scale: a normal 4×4 game ≈ 50–150 coins; a game that reaches 2048 ≈ 250–300.
- Note: these packs predate the rule "COIN PACKS" (each package priced to fit one Credit pack, 99 / 549 / 1,199 / 2,599); they are much cheaper than that rule.
- Four packs show as a 2 × 2 grid on desktop and phone.

## Versions
- **1.8.0 (2026-12-06):** coin packs in the Coins window; earn/spend rules moved to How to play (Undo & coins page). When packs can't be bought, the spot says why (signed out, not on sale, Coins couldn't load, not on DareHop). 46/46 tests; checks 6/6. `CHOICES.md` 26. Store "More categories": Brain, Classic, Casual, Relaxing.
- **1.7.2:** Coins window says where coins are kept. Checked with DareHop's real SDK (test mode): game coins reach the DareHop balance exactly. Coins fall back to the browser for the playtest link, guests, a game without `economy.balance.read`, and a failed load.
- **1.7.1:** Home no longer shifts between Classic and Rush (both notes keep the taller height).
- **1.7.0:** full rules guide (How to play: Basics, Merging, Score & end, Undo & coins, Rush, Controls), numbers read from the rules code.
- **1.6.1:** Settings icon is a gear. **1.6.0:** Daily removed; background music composed in code (calm 78 BPM; Rush 120 BPM); coin packages also need `economy.exchange`.
- **1.5.0:** Light / Dark looks; largest tile per board 2^(cells+1); milestone coins capped at 1,000.
- **1.4.0:** light style, Rush (2:00 clock, +5 s per 128+ merge, max 5:00), stats and achievements. **1.2.0:** coin reasons, landscape layout. **1.1.0:** coins (earn on 128+ merges, milestones, 1 per 200 points, board factor; spend: extra undo 30 doubling, second chance 100 doubling). **1.0.x:** first build, celebrations, Boards button.

## Choices made in the build (full list in `CHOICES.md`)
DOM + SVG instead of Phaser; name "2048"; Home with size cards; undo keeps 3 positions and restores the random state; New game asks first mid-game; one DareHop round per stay on a board; U/Z undo and mouse drag; tiles above 131072 reuse that art; coin numbers and prices; Light default; music style; rules guide layout; coin packs replace the earn/spend lists.

## Plan
| Version | What | Status |
|---|---|---|
| Check | Open 2048 on the test player site signed in: Coins window lists the 4 packs; buy one | Next |
| next | 3×3 goal (3×3 can never reach 2048; owner picks: 512 proposed, or 1,024, or no win) | Waiting for the owner |
| 2.0.0 — Orbit 2048 | Requirements doc first, then the "lines" rules engine, ring board, curved tile art | Later |
| 2.1.0 — Hex 2048 | Hexagon board on the lines engine | After 2.0 |
