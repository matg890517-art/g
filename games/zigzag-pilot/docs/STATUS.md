# Zigzag Pilot — status

> Copied from the claude.ai project "Game EcoSystem" (claude/zigzag-pilot-status.md) on 2026-12-08. This repo copy is now the source of truth; newer versions are in `../CHANGELOG.md`. Other project docs: claude/zigzag-pilot-new-elements-ideas.md, claude/zigzag-pilot-effects-art-request.md, claude/space-waves-reference-analysis.md, claude/neon-challenge-legends-reference-analysis.md.

One-button wave flyer for DareHop (hold = up 45°, release = down 45°). Original track: our requirements doc (Zigzag Pilot — Game Requirements v1, Dec 3 2026) → 36 WebP designs → asset sheets + manifest → build. Space Waves / Neon Challenge Legends were studied only for the genre; nothing from them is in the build. In the repo: 1.4.0. Test site: https://matg890517-art.github.io/g/play.html?g=zigzag-pilot

## 1.6.1 — 23 Dec 2026 (no wait between reward ads)

- No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

## 1.6.0 — 2026-12-20: login only from the Coin counter, ad limit
- A guest's Coins window shows "Log in to use Coins" and Log in in place of the packs; cancelled closes it (`loginOffer` in `src/ui/coins.ts`, `AdFlow.login`). No other Log in.
- Crash popups: when the ad revive is offered it stands alone (no Coin revive next to it); without it the Coin revive / Get Coins is as before. 2 minutes between reward ads after an ad watched to the end (`src/engine/adwait.ts`, `AdFlow.wait`); the buttons show "Next ad in m:ss" (the crash popup redraws each second).
- Checks: `npm test` 285, build ok. Not seen in a browser.

## 1.5.0 — 2026-12-18: SDK: no rounds or scores
- SDK: no rounds or scores; play time from gameplayStart/Stop. `roundStart/roundEnd` are gone from `src/platform.ts` and `src/scenes/Play.ts` (the game's own `run_end` event stays); `src/darehop-sdk.d.ts` is the new one. Play time runs only while the ship flies, as before (after the 3-2-1 count; stops for Pause, DareHop's pause, a crash or the finish, and the menus). A test in `tests/host.test.ts` checks it, and that `game.start/end` are never called.

## 1.4.0 — 2026-12-16: Log in, pause and mute
- **Log in** for guests in the Coins window (`AdFlow.login`, `loginOffer` in `src/ui/coins.ts`). Saved first, then no more writes; guest coins move once (`src/engine/store.ts`).
- **Pause and mute** (`src/host.ts`, `src/audio.ts`): tested with a fake DareHop (`tests/host.test.ts`). `__zp.status()` shows the state.
- Not seen in a browser yet: the Coins window for guests in both orientations, the login itself, and the sound by ear.

## 1.3.0 — 2026-12-15: DareHop ads
- **Break ad** (`run_end`): on Next, Retry, Back to level and Practice again in a result window, after a cleared level or a crash with at least 15 s flown in that run. Most crashes are quicker, and their Retry stays instant. Not on Restart in Pause, Home, Shop or the Practice button of the crash window.
- **Ad revive** (`revive`): **Revive · WATCH AD** beside the Coin revive in Classic and Endless, once per run, only when no free checkpoint continue is waiting. Counted apart (`Run.adRevives`), so the Coin price stays 50, 100, 200.
- **Coin ad** (`coins`): +150 Coins in the Coins window, 10 minutes apart, 5 per local day; the limit is in the save (`coinAdAt`, `coinAdDay`, `coinAdCount`), the stricter one wins on a save conflict.
- Off with `?autoplay` and in TEST MODE; hidden without the SDK or on hosts without ads. Code: `src/adflow.ts`, `src/engine/rules.ts` ("1.3 ads"). Not tested in a browser: the look of the new buttons and the Coin ad row in both orientations.

## 1.2.0 — 2026-12-06: DareHop Coins and Coin packs, cover, test tools
- **DareHop Coins:** signed-in player with `economy.balance.read` sees DareHop Coins; earned/spent go out with each save as one `coinsDelta`; conflicts retry without double counting; older save coins moved once; guests keep coins in their save.
- **Coin packs:** the coin counter's **+** opens the Coins window (balance, where coins are kept, up to 4 packs); every error has its own sentence; Retry after 10 s or a lost connection; **Get Coins** replaces Revive when the player can't afford it. Buying needs `economy.exchange`.
- **Cover:** `cover.jpg` 1200×1200 from our own art (`tools/make_cover.py`).
- **Test tools:** `?unlock`, `?level=N`, `?test`, `?autoplay`, `?speed`, `?bg=flat`; TEST MODE (tap the version in Settings 5 times: Prev, Win, Lose, Next); console `__zp`. Off on DareHop for real players.
- 231/231 tests; checks 6/6. Not tested: real DareHop Coins and packs (need grants and packs on DareHop first).

### Proposed Coin packs (Claude's proposal, 2026-12-06; not decided by the owner)
Prices sized against: ships Comet 1,200, Orbiter 1,400, Flux 1,600, Prism 1,800, Eclipse 3,200 (all five 9,200); Revive 50 doubling within a run.

| Order | Title | Coins | Credits | Bonus | Sized for |
|---|---|---|---|---|---|
| 1 | Revive Pack | 500 | 5 | none | 3 revives in one run (350), with change |
| 2 | Starter Pack | 2,000 | 20 | none | One mid ship plus a revive or two |
| 3 | Pilot Pack | 4,000 | 35 | ~14% | The Eclipse plus a 4-revive run |
| 4 | Fleet Pack | 10,000 | 80 | 25% | All five ships plus a 4-revive run |

Note: this proposal predates the rule "COIN PACKS" (each package priced to fit one Credit pack: up to 99 / 549 / 1,199 / 2,599 Credits); resize before entering. Earned by play: levels 1–10 pay 1,300 coins, 1–18 pay 3,780, all 72 pay 54,000.

## 1.1.0 — 2026-12-05: 72 levels, timed rings, big coins, live How to Play, music
- 72 levels in four chapters (Neon Basics, Star Lanes, Deep Space, Edge of Space); no coin cap.
- Timed rings: Reverse 4 s, Boost 3 s, Steep 3 s (HUD badge with draining bar).
- Big coin replaces the gold bonus ring (pays once per level in Classic).
- How to Play: ten live-gameplay pages.
- Music from the owner's MIDI pack ("Jumper 3D"): Starlight Menu, Neon Bounce (1–36), Turbo Fever (37–72), Retro Arcade (Endless), played by our own WebAudio synth. Assumes the owner holds the rights.

## 1.0.x — 2026-12-03 to 12-05
Steep, bonus, checkpoint and warp rings; gentler boost (1.15×); 3-2-1 launch; rings and mines; lit walls; coin revive (50, doubling); 36 levels and paged Level Select; portals; own neon world; UI sizes; art v2. 1.0.0: Phaser 4.2.1 + TS + Vite 7, WebGL only, Baloo 2, synthesised sounds; Classic, Practice (3 attempts, one checkpoint), Endless generator, Shop with 6 ships; physics 6 units/s, ±45°, 240 Hz steps; path-first level generator with replay tests; DareHop SDK 1.0.

## Open for the owner
1. Doc conflict: test case 18 says a clear after a paid 40% best pays "80"; the Economy formula gives 72. The build follows the formula.
2. Confirm the build choices C1–C12 (`CHOICES.md`), the revive price, the ring rules, and the rights to the Jumper 3D MIDI pack.
3. Pick the blockers for the next step (project doc claude/zigzag-pilot-new-elements-ideas.md).
4. Confirm or change the Coin packs above before entering them on the Coins tab.

## Next
- Owner playtest of the ads on the test portal (both orientations).
- Set up the Coins grants and packs on DareHop, then test a buy in the preview.
- Owner playtest on a phone (sound on).
- Blockers (owner to pick).
