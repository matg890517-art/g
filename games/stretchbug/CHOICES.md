# Stretchbug — choices Claude made itself

Choices the owner did not specify, so they can be checked and changed. Owner decisions are in the README and in
`claude/stretchbug-review.md`.

## Rules and progression
- **Stars by help used, not by swipes:** every win takes exactly the length of a winning line, so swipe counts could not rank players.
  - 3★ = no Hint and no Undo, cleared within 3 tries.
  - 2★ = no Hint.
  - 1★ = a Hint was used.
- **A try** starts each time the level restarts, whether from Restart or from being stuck. A hint's replay is not a try.
- **Hints** come in three steps (1/3, 2/3, 3/3 of the solution), each replayed from the start.
- **Pack difficulty:** each pack starts at least as hard as the previous pack's easiest level. Levels ramp up inside a pack.
- **Clearing a whole pack** makes Level Select open on the next pack.

## Coins (first guesses; tuning is planned)
- Welcome gift: 50.
- Rewards: 1★ 5, 2★ 10, 3★ 15. A replay pays only the difference to the best result.
- Prices: Undo 10 per slide, Hint 25 per step.

- **Coin packs** (`COIN_PACKS.md`): Handful 99 Credits → 250 Coins, Bag 499 → 1,400, Chest 999 → 3,150. Each fits one DareHop Credit pack; base ≈2.5 Coins per Credit so the smallest buys about 3 full Hints; bonuses about +11% and +25% (project rule, 7 Dec). Replaces the 6 Dec suggestion (50 → 500, 99 → 1,200, 249 → 3,500).

## Ads (1.4.0, 15 Dec 2026)
- **Break ad** only after a level with at least 5 slides by the player (the shortest level needs 5), so a level finished by hint replays alone never leads to one.
- **Hint ad:** a small "Watch ad" button with the Hint bulb, under the Hint button (landscape) or above it (portrait). One step per visit to a level; Retry is a new visit. It counts as a Hint for the stars.
- **Hint ad (1.7.0, owner rules 20 Dec 2026):** no "ad or Coins" for the same reward: while the ad step is offered, the Hint button itself is the ad ("Watch ad", no price tag), and the small button is gone; after the ad step the Coin Hint comes back in the same place. One 2-minute wait for the hint ad and the Coin ad, after an ad watched to the end only; the Hint button is grey with "Next ad in m:ss" meanwhile.
- **Coin ad:** 30 Coins = two levels at 3 stars, or one Hint step. The limit survives Reset progress, so a reset gives no extra ads.
- **Coins popup open during a DareHop pause:** no Pause menu opens behind it any more; play is already stopped.

## Login (1.5.0, 16 Dec 2026)
- **Log in sits in the Coins popup only** (1.7.0: with "Log in to use Coins" above it), as a cream button where the Coin packs are for signed-in players. It is never pushed during play. The line under it says before the login that an account's own save wins.
- **Guest Coins moved into the progress save**, because DareHop moves only the save. When the account has its own save, the guest Coins stay with the guest save (before, they were added to any account used on the device).

## Look and feel
- **Cut art was redrawn as SVG** in the same look: tray, Loading bar, How to Play arrow, and the whole navy icon family, so no icon looks different from the others.
- **Bug head** (owner asked for animated SVG without the green block). The details are Claude's:
  - Idle: the antennae sway, the eyes blink every 2.2–4.8 s, the face breathes, and the antennae lean back on a slide.
  - Happy: ^ ^ eyes, a big smile and wiggling antennae.
  - Sad: worried eyes with a slanted lid, a frown, and antennae drooping and trembling.
  - The face fills about 85% of the green head tile.
  - On Level Select, a still head peeks over the corner of the next level.
  - On Level Complete, the bug on its block peeks over the card's right edge.
- **Stuck:** "Stuck!" shows for 1.3 s, then the board fades and restarts as a new try.
- **Swipe in Level Select:**
  - a drag of 160 px, or a quick flick, changes pack;
  - shorter drags spring back;
  - there is resistance past the first and last pack;
  - a tap that moved more than 16 px is not a level tap.
- **Flowers switch "off"** keeps about half the effects instead of none, so the game still feels alive.

## Music and sound
- **Two original songs** written by `tools/compose-music.py` to `claude/stretchbug-music-brief.md`. Claude chose the style, keys, tempos, form and every note. The owner listened and accepted them on 2026-12-06.
- **Instruments are synthesised in code** instead of a sample bank, so nothing is loaded from outside and there are no licence questions. The songs are inlined into the bundle as data URLs.
- **Mix:**
  - the level song sits about 2 dB under the menu song;
  - music drops to 40% under Pause and the Coins popup;
  - music dips to 30% for 1.5–1.8 s under the win and stuck sounds;
  - menus and levels crossfade in 0.8 s.
- **Sound effects:** marimba notes climbing the F-major pentatonic as blocks fill, a wooden knock on a blocked slide, drooping kalimba notes when stuck, a celesta run on a win.

## Test tools
- **Two ways in:** URL switches for local runs, and 5 taps on the version number in Settings for the claude.ai test link, which may not pass URL switches through.
- **`?autoplay`** goes on to the next level after 2.2 s on Level Complete, so the whole game can be watched.
- **`?unlock`** also turns on tester mode (free Undo/Hint, TEST bar), because that is what a tester wants with it.
- **`?seed`** is left out: there is no randomness that changes play.

**1.7.1 (owner, 2026-12-23):** no wait between reward ads any more. This replaces the 2-minute wait described above; Coin ads keep 5 a day and 10 minutes apart.
