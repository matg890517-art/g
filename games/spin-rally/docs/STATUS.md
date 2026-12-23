# Spin Rally (Ping Pong Go lane, session 2) — status

## 0.18.2 — 23 Dec 2026 (no wait between reward ads)

- No wait between reward ads (owner, 2026-12-23): the next one can be watched at once. The 2-minute wait is gone. Coin ads keep 5 a day and 10 minutes apart. Rewards still come only for an ad watched to the end.

## 0.18.1 — 21 Dec 2026 (owner's ad rule)
- Coin ad gives 25 Coins (was 30), so 5 a day (125) stays below the smallest pack (150); owner's ad rule of 2026-12-21.
- Checks: tests, build and DareHop's 6 checks passed.

## 0.18.0 — 20 Dec 2026 (login + ad rules)
- Login only from the Coin shop: guests see "Log in to use Coins" and Log in (saves, then `player.login()`); no other Log in. Signed in: the packs.
- One 2-minute wait for the ad second chance and the Coin ad (`REWARD_AD_WAIT_MS`, `rewardWaitMs`, `withRewardWait` in `src/core/coin-ad.ts`), started only by status "viewed"; the buttons show "Next ad in m:ss" greyed. The Coin ad keeps its 10 minutes and 5 a day.
- Lost match: when the ad second chance is offered it stands alone (`chanceBtn` in `src/ui/views.ts`), no Coin price next to it.
- 157/157 tests; tsc clean. Not seen in a browser: the greyed second chance countdown.

## 0.17.0 — 18 Dec 2026 (play time)
- SDK: no rounds or scores; play time from gameplayStart/Stop. `startRound`/`endRound` (game.start/game.end) removed from `src/platform/platform.ts` and `src/game.ts`; `gameplay(true)` when a match is played (`play`: start, Resume, second chance), `gameplay(false)` at pause (also DareHop's), match over, menus and before the break ad. New `sdk.d.ts`.
- 153/153 tests; tsc clean.

## 0.16.0 — 16 Dec 2026 (Log in, SDK 1.3)
- "Log in" for guests in the Coin shop (`logIn` in `src/game.ts`, `login` in `src/platform/platform.ts`): save, login, then no more writes. Guest Coins become DareHop Coins once, also after a lost answer or a save from another tab.
- No save from only opening the game or closing the first help.
- Pause and mute checked and fixed (`src/render/sound.ts`, `hostPause` and `hostResume` in `src/game.ts`).
- 152/152 tests; DareHop checks 6/6. Not seen in a browser yet: the Coin shop for guests at 360x640 and 740x360, the real login window, sound after mute and pause.
- Open: logging in from a lost match that is not settled yet drops that loss, like closing the game does.

## 0.15.0 — 15 Dec 2026 (Coin ad)
- "Watch ad · +25" in the Coin shop: 5 per local day, 10 minutes apart (`src/core/coin-ad.ts`; `coinAd` in `src/game.ts`). Paid through `earn` + `save`, so DareHop gets `coinsDelta`. Apart from the ad second chance.
- The limit is in the save. Reset game data keeps it, and after a save conflict the stricter limit of both saves wins.
- The shop can be opened from a lost match that is not settled yet: the ad pays there too, and closing the shop shows the lost match again.
- Not checked in a browser: owner playtest.

## 0.14.0 — 15 Dec 2026 (DareHop ads, SDK 1.2)
- Rewarded: "Watch an ad" second chance in lost Quick and Career matches, after the free one, once per match (`adChanceOffered` in `src/core/content.ts`, `adChance` in `src/game.ts`). Hidden where DareHop shows no ads.
- Break: `breakAd` before the next match from a result screen (Next level, Replay, Play again, Next round), only after 20+ seconds of play. Not on Restart, Home or menus. A lost match is settled before the ad.
- `tools/darehop-sdk.js` is the repo's SDK 1.2 file. Analytics `ad_reward`, `ad_break`.
- Not checked in a browser: owner playtest (test portal: Settings → Test ads).

## 0.13.2 — 10 Dec 2026
- Added swept 3D blade contact, mouse grip anchoring and serve framing, the 30-bat UV pack, a compact Home screen, and staggered menu entrances.

## 0.13.1 — 10 Dec 2026
- Applied the shared slanted controls to the original home, menus and result screens. Career shows live opponent, round, and rank details. Awards and Bats have scrollable galleries, and Bats has All, Coin and World filters.

## 0.13.0 — 10 Dec 2026
- Quick Match now uses the reference setup and result layouts. The v2 sprite sheets supply game-wide branding, controls, world tiles, paddle finishes, and reward art. All 30 bat slots and 50 levels keep their existing progression.

## 0.12.3 — 10 Dec 2026
- World Reward appears on the first clear that unlocks a bat, followed by Level Complete with the actual score reward and any Perfect Rally bonus.

## 0.12.2 — 10 Dec 2026
- Matched the reference with a landscaped 3D Garden Court, a wider landscape table view, textured paddles, and a new match HUD. The court and equipment remain live Three.js objects.

## 0.12.1 — 10 Dec 2026
- Rebuilt the opening menu and first-match tutorial using the supplied artwork and live controls.

> Copied from the claude.ai project "Game EcoSystem" (claude/spin-rally-status.md) on 2026-12-08. This repo copy is now the source of truth. Other project docs: claude/spin-rally-chatgpt-prompts.md, claude/ping-pong-go-reference-analysis.md. Requirements: https://claude.ai/artifact/8mvQNvbLA59JtjDmCeTGoX

Our own one-finger 3D table tennis. Three.js + TypeScript + Vite, own ball math in metres. Week-1 cut: Arcade 3 worlds × 5 levels + Classic, 8 bats. Design package `spin-rally-design-and-assets.zip` is in `art/source/`. Test site: https://matg890517-art.github.io/g/play.html?g=spin-rally

## 0.12.0 — 10 Dec 2026
- Updated the responsive UI from the blue-and-orange design references, including Home, Arcade, Career, Quick Match, Bats, Awards, Settings, Coin Shop, and in-match overlays.

## 0.11.1 — 8 Dec 2026 (bat fix and look)
- Owner: "the paddle is hitting the board"; lean with the left/right position; paddle look from the reference pack.
- Fix (drawing only, rules unchanged): over the table a bat tilts its face open, then lifts just enough that no part of the blade or handle goes into the table. Off the table it stays where the game puts it.
- Lean: both bats roll outward with their distance from the centre line (0.9 rad per metre, at most 1.05 rad, smoothed), plus a little with sideways speed. The reference's bats do the same; our numbers.
- New 3D bat, after studying the reference pack's paddles (egg blade, picture face, outline, wooden handle): our own geometry; the face shows the bat's own menu picture (`public/art/bats/<id>.png`). Nothing from the pack is used (its README: study only).
- 102/102 tests; the new `tests/bat-pose.test.ts` checks every vertex of both bats over 2,970 positions, heights and leans.
- Not checked: the new bat in a browser (repo rule: the owner playtests).

## 0.11.0 — 8 Dec 2026 (full v1 scope)
- Arcade 10 worlds × 5 levels: Snowy Lodge, Canyon Ranch, Palm Beach, Maple Park, Neon Arcade, Moon Base, Grand Stadium added, each its own 3D scene and badge; CPU curve extended to level 50.
- Game modes: Career (rank from #500, 6-round seasons, countries, Coins 50 + 10/season + round, rank ±5–25), Quick match (= Classic), Target challenge (moving, shrinking ring; one miss ends the run), Bug Squash (60 s, +5 s a wave).
- 30 bats (22 new, drawn in code from the package style), 16 awards (25 Coins each), Settings with 5 swing sensitivities. Saves from 0.10.0 load with the new parts at their start values.
- COIN_PACKS.md resized for 30 bats: 99→150, 499→825, 999→1,900, 1,999→4,250.
- Test tools: `?mode=career|quick|target|bugs`, `?level` up to 50, `__pong.career() / target() / bugs()`.
- 98/98 tests (all 50 levels × 3 seeds, 12 career rounds and both challenges finished by autoplay); DareHop checks 6/6 (zip 1.8 MB, 58 files); `build:pages` OK. New worlds: 53–61 draw calls each in both orientations (headless Chrome, by the world builder); nothing tall near the table, the far half kept clear for the ring and bugs.
- Not checked: the new screens and popups in a browser (repo rule: the owner playtests), the ring and bugs together with the new scenery, real phones and tablets, sounds by ear, a signed-in DareHop purchase, difficulty of worlds 4–10 and the challenges by hand.

## 0.10.0 — 7 Dec 2026 (v1.0 candidate, art in)
- Art from the design package: cover, coin, 8 bat thumbnails, 3 world badges, stars, round buttons (128–256 px); screens follow the mockups. The package's button PNGs aren't used (HTML/CSS buttons match them and keep live text).
- 3D worlds toward the mockups: netted net, sky gradients, garden clouds and hills, sunset pier with sailboats and a lighthouse, night rooftop with stars, moon and string lights. Lower camera behind your end. 67–83 draw calls per world.
- Swipe made camera-independent: power in screen heights per second (3 = full power); swept hit check between frames; pointer event timestamps; front-to-back distance counts 60%. Difficulty curve unchanged (human-like autoplay wins 91% of points at level 1, 56% at level 15).
- 37/37 tests; checks 6/6 (1.9 MB, 29 files); headless Chrome both orientations, every screen and popup, pause/resume/mute, bat purchase, second chance, rotation; GPU memory flat over 26 restarts.
- Not checked: real phones and tablets (frame rate, swipe feel, difficulty), sounds by ear, a signed-in DareHop purchase.

## 0.9.0 — 7 Dec 2026
- Arcade 15 levels in 3 worlds (Garden Court, Harbour Pier, Night Rooftop), a bat per world; Classic vs CPU (Easy / Normal / Hard, 7 or 11 points, 1 game or best of 3, win by 2).
- Hit model: auto-hit in a reach circle that grows with swing speed; forward swipe → depth; sideways → aim; must bounce once on your side. CPU skill / power / spin by level; rubber band ±0.025 cap ±0.25; rally speeds up 2.5% a hit.
- Coins: 20 a level, 50 a world final, +50% Perfect, Classic 20 / 35 / 50. Classic second chance free once per match, then 30 / 60 / 120. 4 bats for 120–500 Coins. COIN_PACKS.md: 99→100, 499→550, 999→1,250, 1,999→2,800.
- Test tools: `?unlock ?level=N ?mode=classic(&diff &games) ?autoplay ?speed=N ?seed=N ?bg=flat`; console `__pong`.

## Open for the owner
- 0.11.0: Coin pack sizes (COIN_PACKS.md questions); award goals and Bug Squash Coins (CHOICES 23–24); the orange ball has less contrast on the pale sand of Canyon Ranch and Palm Beach.
- Name "Spin Rally" OK? Swipe feel and difficulty (tuning numbers in `src/core/constants.ts`).
- Own platform layer (`src/platform/`), save key `spin-rally:save`.

## Next
Owner play of 0.11.0 → tune → 1.0.0 → upload to DareHop and set the Coin packs.
