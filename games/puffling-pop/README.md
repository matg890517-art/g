# Puffling Pop

A bubble shooter for DareHop. Baby puffins are trapped in bubbles on a windy sea cliff: aim, bounce off the walls and match 3 of a colour to free every puffling before the shots run out. 40 levels in two chapters: "Cliffside" (stone and ice bubbles) and "Lighthouse Bay" (fire and fish bubbles).

Version 1.6.1 · Phaser 4 + TypeScript + Vite · DareHop SDK 1.3 · landscape and portrait.

- Coin packs to enter in the developer console: [COIN_PACKS.md](COIN_PACKS.md)
- Choices made without the requirements doc: [CHOICES.md](CHOICES.md)

## Run it

```bash
pnpm install                 # once, at the repo root
pnpm dev puffling-pop        # http://localhost:5173 (also on your LAN address)
pnpm test                    # in games/puffling-pop: rules tests + the bot plays all 40 levels
pnpm release puffling-pop    # at the root: tests, build, DareHop checks (6/6), zips in release/
pnpm build:pages             # in games/puffling-pop: test-site build (dist-pages, SDK as ./__darehop/sdk.js)
pnpm levels                  # in games/puffling-pop: re-make and re-calibrate the 40 levels (scripts/gen-levels.ts)
pnpm art                     # in games/puffling-pop: re-draw the SVG art (fire, fish, rainbow, long-aim icon)
```

`pnpm dev puffling-pop` serves DareHop's SDK in test mode at `/__darehop/sdk.js`, so saves, play time, pause and mute work as on DareHop (test mode: you are signed in with 1000 Coins; open with `?darehop_player=guest` to be a guest: a tap on the Coin counter then shows "Log in to use Coins" and a Log in button in place of the packs; there is no other Log in in the game).

## DareHop New game form

### Card 1: Basics

| Field | Value |
|---|---|
| Title | Puffling Pop |
| Short description | Pop bubbles, free the baby puffins! Aim, bounce and match 3 before your shots run out. |
| Description | see below |
| Controls | see below |
| Main category | Puzzle |
| More categories | Bubble Shooter, Match 3, Casual, Animals, Kids, Touch Friendly |
| Tags | bubble shooter, bubble pop, match 3, puffins, animal rescue, color matching, aiming, cute |

**Description** (copy as is):

> Baby puffins got blown into floating bubbles over the sea cliffs, and Mama Puffin needs your help! Aim her clam-shell launcher, bounce shots off the walls and match 3 or more bubbles of the same colour to pop them. Pop bubbles next to a trapped puffling to set it free, or knock away what it hangs from and watch it fly home.
>
> Free all the pufflings in a level before the shots run out. Earn up to 3 stars per level for a high score, and save shots for a bonus.
>
> 40 levels in two chapters. Cliffside: stone bubbles never pop, so knock out what holds them; ice blocks crack when you pop bubbles next to them and show the colour inside; tall cliffs scroll as you clear the way. Lighthouse Bay: fire bubbles blast everything around them, and fish bubbles give you 3 more shots.
>
> Every try has a free rainbow bubble that matches any colour and a free long aim that shows where each shot bounces. Stuck? Each try also has a free hint and a free +5 shots, and you can skip a level after 5 tries. No lives, no waiting.

**Controls** (copy as is):

> Mouse: move to aim, click to shoot. Touch: drag to aim, let go to shoot (let go below the launcher to cancel). Tap the shell or the next bubble, or press Space, to swap bubbles. Lightbulb = hint. The two buttons above the hint load a rainbow bubble (matches any colour) or turn on long aim (the whole bounce path for 5 shots); each is free once per try.

### Card 2: How it plays

| Field | Value |
|---|---|
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet |
| Languages in the game | en |

### Card 3: Audience

| Field | Value |
|---|---|
| Age rating | Everyone |
| SDK version | 1.0 |

### Cover

`cover.png` (1024×1024, no title, from the approved art pack) is at the root of the build zip, so the form's cover can stay empty.

## Upload steps

1. `pnpm release puffling-pop` (repo root) — runs the tests, builds, applies the Phaser fixes, runs DareHop's 6 build checks (copied from DareHop's `checks.ts`) and writes `release/puffling-pop-1.6.1-darehop.zip`.
2. Developer console → New game → fill the form above → **Save and upload a build**.
3. Upload `puffling-pop-1.6.1-darehop.zip`; the 6 checks should all pass. (Puffling Pop is not on DareHop yet, so 1.3.0 is the first upload: New game.)
4. Coins tab: enter the packages from [COIN_PACKS.md](COIN_PACKS.md). Ask ops for the grants `economy.balance.read` and `economy.exchange`; without them Coins stay in the game save.
5. Open the preview, play a level, then send it to review.

## Ads (SDK 1.2)

DareHop plays the ads over the game, paces them, and pauses and mutes the game meanwhile. The game only asks (`src/game/ads.ts`):

| Ad | When | What the player gets |
|---|---|---|
| `ads.break("level_end")` | Next, play again or Try again after a try of 5+ shots | Nothing; the next try starts after it, ad or no ad |
| `ads.rewarded("extra_shots")` | Out of shots, once per try, after the free +5 | +5 shots. While this button shows, the popup has no Coin-priced +5 |
| `ads.rewarded("coins")` | Coins popup, 5 a day, 10 minutes apart | 15 Coins (a fixed amount, never a multiplier) |

Rewards only for an ad watched to the end; closed early or no ad gives a short message and nothing else. Both reward ads share a 2-minute wait (`REWARD_AD_WAIT_MS`), started only by an ad watched to the end; meanwhile the button is grey and says "Next ad in m:ss" (the Coin ad keeps its own 10 minutes too). Break ads only between tries, after play time stopped. The buttons show only where DareHop shows ads, never with `?autoplay` or in the editor. `pnpm dev` plays the SDK's pretend ad; add `?darehop_ads=nofill`, `dismiss` or `off` for the other outcomes.

## Testing levels and rounds



| Switch | Does | Example |
|---|---|---|
| `?unlock` | Every level open in Level select (the save is not changed) | http://localhost:5173/?unlock |
| `?level=N` | Start straight in level N (1–40; 21–40 is chapter 2) | http://localhost:5173/?level=27 |
| `?autoplay` | The bot plays: aims, shoots, takes the free +5 shots, goes on to the next level | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | Animations and timers N times faster (1–8) | http://localhost:5173/?level=16&autoplay&speed=4 |
| `?seed=N` | Same bubble queue every time (same seed + same shots = same game) | http://localhost:5173/?level=5&seed=42 |
| `?bg=flat` | Plain background for slow computers | http://localhost:5173/?bg=flat&level=20 |
| `?edit` | Opens the level editor (below) | http://localhost:5173/?edit |

Combined: http://localhost:5173/?unlock&level=12&autoplay&speed=4&seed=7

### Level editor (`?edit`)

Open http://localhost:5173/?edit (or the test site or test link with `?edit`, or `__bubble.edit()`). Inside DareHop, for real players, it is ignored like every switch.

- Pick a bubble in the palette (5 colours, puffling, 5 iced colours, stone, fire, fish, eraser) and click or drag on the grid to paint. **Load** opens any of levels 1–40 to start from; **New** starts empty. Name, shots, star targets and tip are fields; rows can be added or removed (up to 24).
- The panel lists problems as you go (no pufflings, bubbles not hanging from the top, star targets out of order, …), from the same checks `pnpm test` uses.
- **Play test** plays the level as it is (no Coins, no stars saved, no DareHop play time); the end popup has **Back to editor**, **Play again** and, on a loss, **+5 shots**.
- **Bot check** plays it with 20 seeds, with a perfect bot and a careful-player bot, and suggests shots and star targets (**Use suggestion** fills them in).
- **Copy level code** gives the level as the text block used in `src/levels/levels.ts`; paste it there (replacing the level with the same id, or adding a new one), then run `pnpm test`.
- The draft is kept in the browser (`puffling-pop:editor`), so a reload doesn't lose it.

**Console helper** (browser console, any page of the game):

```js
__bubble.goto(14)        // open level 14
__bubble.win()           // free every puffling now (win popup, stars and Coins as usual)
__bubble.lose()          // run out of shots now (out-of-shots popup)
__bubble.shots(3)        // set shots left
__bubble.next("purple")  // set the bubble in the shell (red, green, blue, yellow, purple, rainbow or 0–5)
__bubble.setCoins(500)   // set the Coin balance
__bubble.unlockAll()     // open every level for this session (save unchanged)
__bubble.state()         // level, seed, shots left, score, stars, pufflings left, queue, boosts left, fish shots won
__bubble.resetSave()     // wipe progress (then reload)
__bubble.edit()          // open the level editor
__bubble.run             // the running level (board, queue, score)
```

**Reset the save:** `__bubble.resetSave()` and reload. In test mode you can also run `DareHop.test.clearStorage()`; on the test site, clear the site's local storage.

**DareHop events in test mode:** `__bubble.coins()` opens the Coins popup and `__bubble.host()` shows pause, mute and sound. `DareHop.test.emit("pause")` opens the pause popup and stops sound; `DareHop.test.emit("settings", { muted: true, language: "en" })` mutes.

**What `pnpm test` checks** (118 tests; `tests/ads.test.ts` covers the ads, `tests/login.test.ts` the login and guest Coins, `tests/host.test.ts` pause and mute): every rule in the test cases (shot snapping, wall bounce = aim line, 3+ pop, 2 don't, falling, pufflings freed by a pop next to them or by falling, stone, ice, fire blasts and chains, fish caught by a pop or a fall (+3 shots), rainbow and long aim (counts, unlock levels, a rainbow shot is free), shots and losing, stars, queue colours, seeds, revive and help prices, level format) and that all 40 levels are valid, sit in two chapters of 20, bring new bubble types at levels 6 / 11 / 21 / 27, and can each be won by the bot (at least 1 of 20 seeds). It can't check fun or difficulty: the level curve was tuned with a bot that aims like a careful player, so it still needs a hand playtest on a phone.

## Project layout

| Path | What |
|---|---|
| `src/logic/` | Rules only, no drawing: hex grid, shots, board, a level try, bot |
| `src/levels/levels.ts` | The 40 levels (text grids, shots, star targets, tips) |
| `src/levels/chapters.ts` | The two chapters (name, level range) |
| `src/game/` | Phaser scenes (home, level select, play, level editor), popups, code art, sounds, save |
| `src/platform/` | DareHop SDK hookup with local fallback, test switches |
| `scripts/gen-levels.ts` | Level layout and calibration tool (`pnpm levels`) |
| `tools/prep_art.py` | Cuts the approved ChatGPT art pack into `public/art/` (`python3 tools/prep_art.py <unzipped pack>`) |
| `tools/make-svg-art.ts` | Draws the 1.1 art as SVG in code (`pnpm art`): fire, fish, rainbow bubble, long-aim icon; never hand-edit its output |
| `public/art/` | Game textures: PNGs from the art pack (bubbles, ice, stone, pufflings, Mama, shell, buttons, icons, coin, stars) and the SVGs above |
| `art/` | `manifest.json` and `contact-sheet.png` / `.svg` for the SVG art (for the owner's review; not shipped) |
| `scripts/release.ts` | Build fixes, DareHop checks, zips |
| `tests/` | `pnpm test` |
