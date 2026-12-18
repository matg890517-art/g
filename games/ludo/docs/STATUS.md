# Ludo — status

> Copied from the claude.ai project "Game EcoSystem" (claude/ludo-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/ludo-music-brief.md, claude/ludo-reference-analysis.md.

Classic Ludo for 2–4 players on one device (vs Computer, or Local pass-and-play). Light track: our own requirements doc (Ludo — Game Requirements v1, classic rules: https://claude.ai/artifact/9AL61tvtPtxQSHv1nQjybK) → ChatGPT designs (16 screens × landscape + portrait) → sprite sheets → build. Test site: https://matg890517-art.github.io/g/play.html?g=ludo

## 1.2.0 — 2026-12-18 (current): play time
SDK: no rounds or scores; play time from gameplayStart/Stop. `game.start`/`game.end` removed from `src/platform/darehop.ts`; play time now also stops as soon as a match ends. Test in `tests/pause.test.ts`.

## 1.1.1 — 2026-12-16: pause and mute fixes
Found in a check of the DareHop events, and fixed: a quick pause and resume could leave the game silent (`AudioContext.state` lags behind), mute faded out instead of stopping at once, sounds started during a pause came after it, taps during a DareHop pause still worked (Resume then started the match under an ad or dialog, and DareHop never got `gameplayStart`), events during `init()` were missed. Code: `src/audio.ts` `apply`/`clock`, `src/ui/widgets.ts` `pressable`, `src/platform/darehop.ts` `init`. Tests: `tests/pause.test.ts`. No login button: no Coins, and a guest's match and settings already stay in the browser. Not seen in a browser yet.

## 1.1.0 — 2026-12-15: DareHop break ad
**Play Again** on the Result screen asks DareHop for a break ad (`match_end`), then the next match always starts. Only after a finished match with at least 1 minute of play; a full match takes several minutes, so in practice only a match rushed with `?speed` is under it. Not on Home, on Restart in Pause, or on Continue. No rewarded ad: help for one player is unfair to the others. No Coins in this game, so no Coin ad. Code: `src/platform/nextmatch.ts`, `Result.playAgain`. Not seen in a browser yet.

## 1.0.4 — 2026-12-08: added to the monorepo
Same game and music as 1.0.3. Pages build; `darehop` block (Strategy, both orientations, switch `speed`); save keys `ludo:settings` / `ludo:setup` / `ludo:match` (DareHop keys changed, hence the bump); `?speed` and `__ludo` off only in `portal`; README updated; `CHANGELOG.md`; no `COIN_PACKS.md` (no coins). 31/31 tests; release 6/6 (8.0 MB unpacked); 7.0 MB per load. Not tagged yet.

## 1.0.3 — 2026-12-06: music from the team's MIDI pack
- Home, Loading, Setup, Who starts, Result: **09 StarlightMenu** at 96 BPM; match: **03 CloudHop** at 100 BPM without crash cymbals. Rendered with FluidSynth + GeneralUser GS (`tools/music/build_music.py`), MP3 112 kbps, −18 LUFS, seamless loops from `music.json`, music at 0.42 under the effects.
- Open: written confirmation that the MIDI pack is the team's to ship; CloudHop is shared with Nuts & Bolts.

## 1.0.2 — 2026-12-03
- Autoplay only rolls the dice for you (you still pick the token; a single possible move plays itself after 250 ms).
- No WebGL: a clear message instead of a stuck loading screen; DareHop `game.loading(1)` and `init()` still sent.

## 1.0.1 — 2026-12-02
- Block rule (C5 changed to "blocks only stop landing"): other colours can jump over a block. With "no land, no pass", 88% of 4,000 AI matches had a player stuck 3+ turns.
- Autoplay setting (default off, vs Computer only); DareHop pause holds everywhere; UI fixes (legal-move ring, Thinking bubble, close button, faded unused bases, Start button); navy entry arrows.
- 31/31 tests; checks 6/6; requirements doc updated (Block row, C5, test cases 8/9).

## 1.0.0 — 2026-12-02
Phaser 4.2.1 + TS + Vite 7; landscape 1920×1080 and portrait 1080×1920; rules engine with doc choices C1–C10; computer player Normal; fair crypto dice; every screen and popup; synthesised sounds; DareHop SDK 1.0.

## Choices made in the build (not decided by the doc)
1. Base tokens sit on the base art's circles. 2. A 6 with no legal move still earns the extra roll and counts toward three 6s. 3. A roll waiting for a pick is saved. 4. Default names You / Green / Yellow / Blue (vs) and Player 1–4 (Local). 5. No avatar portrait (Human icon). 6. Every panel has its own dice. 7. Mini tokens: bright = still to bring home. 8. vs Computer end ranking: tokens home, steps, seat order. 9. No score sent with rounds. 10. How to Play shown before the first game. 11. Restart re-draws the starter. 12. Space rolls, Esc pauses; `?speed=N`. 13. Font Baloo 2. 14. Phaser `window.top` / `new Function` / URL patched for DareHop's checks. 15–18: Auto pill position, pause during the first fade, `platform.ready()` = `init()`, music level 0.42. 19. 1.0.4 bump for the new save keys.

## Next
- Owner playtest on the test site or a phone (landscape + portrait, sound on); then tag `ludo@1.2.0`.
- Confirm or change choices 2, 5, 6 and 7.
- Later: Easy/Hard computer, online play, final name (C11).
