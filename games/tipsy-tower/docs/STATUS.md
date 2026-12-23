# Tipsy Tower (our Bloxorz) — status

> Copied from the claude.ai project "Game EcoSystem" (claude/tipsy-tower-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/bloxorz-play-study.md. Requirements: https://claude.ai/artifact/1iqsvgnXZfZWb2HqhWBEtd

Session 7, week of 7 Dec 2026. Working name "Tipsy Tower" (final name open). Built on the DareHop game shell 1.0 (`src/darehop/`). Test site: https://matg890517-art.github.io/g/play.html?g=tipsy-tower

## 1.6.2 — 23 Dec 2026 (no wait between reward ads)

- No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

## 1.6.1 — 21 Dec 2026 (owner's ad rule)
- A break ad after a level only after 20 s in it (`BREAK_MIN_MS`, `breakAllowed` in `src/core/ad-wait.ts`); owner's ad rule of 2026-12-21.
- Checks: tests, build and DareHop's 6 checks passed.

## 1.6.0 — 20 Dec 2026 (login only from the Coin counter, ad limit)
- Login only from the Coin counter: no Log in button; a guest's Shop / + / Need more Coins popup shows "Log in to use Coins" and Log in in place of the packs (saves first, then `player.login()`). 2-minute wait between reward ads after an ad watched to the end, "Next ad in m:ss" on the button (`src/core/ad-wait.ts`).
- Checks: `pnpm test` 152, tsc clean, build ok.

## 1.5.0 — 18 Dec 2026 (SDK: no rounds or scores)
- SDK: no rounds or scores; play time from gameplayStart/Stop. `Platform.roundStart/roundEnd` and the local `game.start/end` are gone; `gameplayStart()` now waits for the first move of a level (before: when the level appeared), and the editor's test win stops it too. `src/darehop/sdk-types.ts` is the new `sdk.d.ts`.
- Checks: `pnpm test` 145 (play-time test in `test/pause.test.ts`), tsc clean, build ok.

## 1.4.0 — 16 Dec 2026 (login button, pause and mute check)
- Guests can log in from the Shop and Need more Coins popups (`game.ts` `login`, `darehop/save.ts` `login`). Coins of the guest save move to the DareHop balance at the next start, once; `coins` in a save was never a copy of the balance, so old saves move too.
- Lost answers: two in a row no longer count a Coin change twice. Two guest tabs: Coins of both add up (before, the higher number won).
- Pause and mute checked in the code and with a fake DareHop. Fixed: taps and keys during a DareHop pause (Undo, Hint, Restart, Esc), a pause that came before the SDK had answered, a tap during a pause starting the audio, no second try when a phone refuses to resume the sound.
- Checks: `pnpm test` 144 (`test/login.test.ts`, `test/pause.test.ts` new), tsc clean. Not seen in a browser yet.

## 1.3.0 — 15 Dec 2026 (Coin ad)
- "Watch an ad: +30 Coins" in the Shop and Need more Coins popups (`core/coin-ad.ts`, `game.ts` `coinAd`): 5 a day, 10 minutes apart, limit in the save (`core/progress.ts` merges two saves to the stricter one).
- The Coins popup now scrolls on short screens and lists the ads before the packs. Not seen on a screen yet (no browser run): phone portrait and landscape with both ads and 4 packs.
- Checks: `pnpm test` 126 (`test/coin-ad.test.ts` new), tsc clean.

## 1.2.1 — 14 Dec 2026 (ad button visible with ad blockers)
- Found on the local DareHop in the owner's Chrome: an ad blocker hid `.ad-hint` and `#ad-note` inside the game frame (renamed `watch-hint` / `reward-note` showed). Renamed; `test/ads.test.ts` fails on any `ad-` class or id.
- With a blocker that also blocks the ad itself, the button shows and the player gets "No ad right now"; the game goes on.

## 1.2.0 — 13 Dec 2026 (DareHop ads; first game on SDK 1.2)
- Break ad: Next on the win popup asks `DareHop.ads.break("level_end")` before the next level (`game.ts` `breakAd`). DareHop decides whether one plays and pauses/mutes the game through its pause event (reason "ad"), which the shell already handles.
- Rewarded ad: "Watch an ad: free hint" in the Need more Coins popup, shown only when `DareHop.ads.enabled` (`adHint`). Watched to the end → the next solver move, free; it doesn't count as a used hint (the Coin price stays). Closed early or no ad → a short note, no hint.
- Shell: `platform.adsEnabled / adBreak / adRewarded` never throw and answer "no ad" on hosts or SDK files without ads and in the local fallback. `dev/sdk.js` = darehop `feat/game-ads-sdk` SDK 1.2.
- Needs the darehop branch `feat/game-ads-sdk` (not live): on today's DareHop sites the buttons stay hidden and no ad plays.
- Checks: `pnpm test` 115 (5 new in `test/ads.test.ts`), tsc clean.

## 1.1.0 — 9 Dec 2026 (80 levels, owner's art, fall fix; waiting for owner play)
- 80 levels = 4 worlds of 20 (Sky Temple, Frozen Steps, Twin Gardens, Starlight Summit; `src/core/worlds.ts`). Levels 25–80 taken from the owner's `tipsy-tower-1.1.0-80-levels-source.zip` (only `levels.ts` + its tests; the rest of that zip matched 1.0.0).
- Art from the owner's sheets in `art/` (UI kit, block sheet; 4 screen mock-ups as the layout reference). `tools/cut-sprites.mjs` cuts them into WebP sprites in `src/assets/`. Title (no 3D board), level select pages, HUD, d-pad, popups, Shop (Coin packages) and Settings follow the mock-ups.
- Bug fix: falls no longer clip through tiles.
- Checks: `pnpm test` 110, tsc clean. Not checked: how it looks on screen (no browser run), phones, sound.

## 1.0.0 — 8 Dec 2026 (v1.0: the requirements doc's full scope, waiting for owner play)
- 24 levels: 16–24 found with `scripts/gen.ts` and picked by hand (24–40 moves). The search now throws out decoration: in 13–24 every switch, bridge, ice field and split pad changes the shortest route (checked by taking each away). 16 two keys, 17 close-only button, 18 split + button, 19 toggle, 20 ice + plate, 21 split, 22 plate + close-only + ice, 23 two toggles, 24 everything (40 moves).
- `?edit` level editor (`src/editor/`, loaded only with `?edit`): paint on a 2D grid, switches/bridges, live 3D preview, Solve (fills `best`), Play with the HUD (no save or Coins), Export/Import of the `levels.ts` text, undo, draft in the browser. `__blox.editor()`.
- 0.9 saves that cleared level 15 open level 16. Store description, README, COIN_PACKS (24 levels pay 720 Coins), CHOICES #12, #13, #22 updated.
- Checks: `pnpm test` 52 (new: editor export/import of every level, painting, resize); DareHop 6/6 (437 KB zip, 12 files); headless Chrome (no screenshots): editor in landscape and portrait (load, solve, play to the hole, back, paint, undo, export, pause → Editor), save untouched by test play, 24 levels in the grid, `?level=16&autoplay&speed=8` cleared 16–24 at best moves, 30 draw calls, no console errors.
- Not checked: a real phone or tablet; sound by ear; the editor on a touch screen; whether 16–24 are fun (needs a hand playtest).

## 0.9.0 — 7 Dec 2026 (v1.0 candidate, waiting for owner play)
- Real 3D (Three.js + TS + Vite) rolling-block puzzle, 15 own levels (1–12 hand-made, one idea each; 13–15 found with `scripts/gen.ts` and picked by hand): standing / lying tower, thin ice, soft buttons, heavy plates, toggle/open/close bridges, split pad with 2 cubes (swap, join).
- Undo always free (also after a fall), restart, hint = next solver move (1 free per level, then 30/60/120… Coins), skip after 5 fails, stars vs solver best, saves with merge, Coins (+20 first clear, +5 replay, +10 first 3 stars).
- HTML overlay: title, level select, HUD, d-pad, swipe, tap-a-cube, pause, win, Coins popup. Art all in code (3D shapes + canvas textures, SVG icons, cover from a render + Fredoka).
- Test tools: `?unlock ?level=N ?autoplay ?speed=N ?bg=flat` (`?seed` unused, `?edit` planned for v1.1); console `__blox` (goto, win, lose, move, swap, solve, state, memory). `npm test` 38 tests: doc cases 1–10 + every level solved, replayed and best checked.
- Checks 6/6 (0.9 MB, 10 files); Chrome landscape and portrait, no console errors; `?autoplay&speed=8` cleared all 15 levels with 3 stars; pause/resume/mute; rotation keeps state; 26 draw calls; memory flat over 10 restarts.
- Not checked: a real phone or tablet; sound by ear.

## Open questions
Final name; hint price 30; 3 or 4 Coin packages; goal tile holds a lying tower (our choice, CHOICES.md #2).

## Next
Owner playtest of 16–24 and the editor; then upload 1.0.0 after approval.
