# Inkfist

A paper-and-ink stickman brawler for DareHop. Punch, kick, lift and throw furniture, pick up swords and bows, level up mid-stage and pick 1 of 3 abilities, then topple the Ink Warlord.

Built with Phaser 4 + TypeScript + Vite; physics with Planck.js. The stickmen, their ragdolls, the HUD and all panels are drawn in code; stage backgrounds, props, pickups and ability icons are ChatGPT art (`public/art/`, WebP, see "Art" below). Sounds are made in code with WebAudio. Font: Baloo 2 (SIL Open Font License), bundled from `@fontsource/baloo-2`.

- Version: see `package.json` (semver). Changes: [CHANGELOG.md](CHANGELOG.md).
- Coin packages for the developer console: [COIN_PACKS.md](COIN_PACKS.md)
- Choices Claude made without the requirements doc: [CHOICES.md](CHOICES.md)

## Run it

From the repo root (`pnpm install` once):

```
pnpm dev inkfist        # live reload
pnpm release inkfist    # tests → DareHop build → release/inkfist-<version>-darehop.zip → DareHop's 6 checks
pnpm site               # all games in the test portal at http://localhost:8080
```

Inside `games/inkfist/`: `pnpm test`, `pnpm build` (DareHop build in `dist/`), `pnpm build:pages` (test-site build in `dist-pages/`, ships the SDK as `./__darehop/sdk.js` so the portal can act as DareHop), `pnpm check` (DareHop's own checks on the release zip).

Test site: `https://matg890517-art.github.io/g/play.html?g=inkfist`. On localhost the DareHop SDK runs in its debug mode (saves in this browser under `dh:debug:`).

Versions: [CHANGELOG.md](CHANGELOG.md).

## DareHop New game form

### Card 1: Basics

| Field | Value |
|---|---|
| Title | Inkfist |
| Short description | Punch, kick and throw furniture through a paper-and-ink stickman brawl, then topple the Ink Warlord. |
| Description | Inkfist is a side-view stickman brawler drawn in ink on paper. Fight through 4 stages: Bamboo Path, Rice Terraces, Mountain Gate and the Warlord's Hall. Chain punches into a 4-hit combo, sweep low to knock enemies down, lift crates, barrels and benches and throw them, or grab a sword or a bow. When an enemy is worn down a hand appears over them: grab them, lift them overhead and toss them into their friends. Jump onto wooden platforms to reach the archers, or drop back down. Every knockout gives XP: each new level pauses the fight so you pick 1 of 3 abilities that last the whole stage (life steal, thicker health, harder punches, stronger throws, a chance to block, faster attacks and more). Three kinds of enemies fight back: Inklings rush you, Quills shoot arrows from afar, and Blot Guards block punches from the front. At the end waits the Ink Warlord with his sword, his leaping slam and his summoned helpers. You get one free get-up each stage; Coins you collect are always kept, even when a run ends. |
| Controls | Desktop: A/D or arrows to move, W/Space/Up to jump, S + jump to drop through a platform, click or J to attack (keep clicking for a combo), hold S + attack for a low sweep, attack in the air for a flying kick, E to lift, throw or drop items and to toss a worn-down enemy (when a hand shows over them). Right-click also lifts/throws. Esc or P pauses. Touch: stick on the left to move (push down + ✊ to sweep, push up to jump, down + ⤒ to drop), ✊ attack, ⤒ jump, ✋ lift / throw / toss. |
| Main category | Action |
| Tags | stickman, brawler, fighting, physics, ragdoll, beat em up, roguelike, boss |
| More categories | Arcade |

### Card 2: How it plays

| Field | Value |
|---|---|
| Orientation | Both |
| Devices | Desktop, Mobile, Tablet (checked in desktop Chrome and phone/tablet emulation; confirm on a real phone before ticking) |
| Languages in the game | en |

### Card 3: Audience

| Field | Value |
|---|---|
| Age rating | Everyone (cartoon stickman fighting, no blood; see CHOICES.md) |
| SDK version | 1.0 |

### Cover

`cover.png` (1280 × 720, 0.9 MB) sits at the root of the build zip, so the store uses it when no image is uploaded in the form. Upload the same file in the form's Cover box.

## Upload steps

1. `pnpm release inkfist` (repo root) must end with `6/6 checks passed`.
3. DareHop developer console → New game → fill the form above → **Save and upload a build**.
4. Upload `release/inkfist-<version>-darehop.zip`; wait for the 6 automatic checks.
5. Open the preview, play a stage with sound, check pause and mute from DareHop's bar.
6. Coins tab: type in the packages from [COIN_PACKS.md](COIN_PACKS.md). Ask ops for the grants `economy.balance.read` and `economy.exchange` (without them the game keeps Coins in its own save).
7. Submit for review.

## Testing levels and rounds

Run `pnpm dev inkfist` at the repo root and open the printed localhost address (the examples below use http://localhost:5173/). The same switches work on the test site (`play.html?g=inkfist&…`, where the portal's DareHop is a preview host). They are ignored only when the game runs on DareHop for real players (SDK environment `portal`), so a real save never changes.

| Switch | What it does | Try it |
|---|---|---|
| `?unlock` | every stage open on the stage map (save not changed) | http://localhost:5173/?unlock |
| `?level=N` | start straight in stage N (1–4; 4 is the boss) | http://localhost:5173/?level=4 |
| `?autoplay` | the bot plays: walks, fights, throws props at guards and the boss, picks cards, uses the free get-up; after a stage it goes on to the next | http://localhost:5173/?level=1&autoplay |
| `?speed=N` | game time × N (1–8) | http://localhost:5173/?level=3&autoplay&speed=4 |
| `?seed=N` | same seed = same spawns' choices, drops, damage rolls and card offers | http://localhost:5173/?level=2&seed=7 |
| `?bg=flat` | plain paper background, no painted parallax layers (slow computers, less memory) | http://localhost:5173/?level=1&bg=flat |
| `?god` | the hero can't drop below 1 HP (for checking a stage to the end) | http://localhost:5173/?level=4&god |

Combine them: http://localhost:5173/?unlock&level=4&autoplay&speed=4&seed=2

Console helper `__brawl` (browser console, not available to real DareHop players):

```
__brawl.help()
__brawl.stage(3)          // or goto(3): start stage 3
__brawl.win()             // clear the stage (kills everything, walks into the portal)
__brawl.lose()            // or die(): hero goes down → the get-up popup
__brawl.xp(100)           // add XP → level-up cards
__brawl.give('sword')     // 'bow', or drop a prop: 'crate', 'vase', 'barrel', 'chair', 'bench'
__brawl.sim.tossable(f)   // can this enemy be tossed right now (weakened, close, in front, not the boss)
__brawl.coins             // current Coins
__brawl.setCoins(500)
__brawl.unlockAll()       // every stage open this session
__brawl.god(true)
__brawl.state()           // stage, HP, level, abilities, kills, Coins, enemies left, portal
__brawl.resetSave()       // fresh save
__brawl.save / __brawl.sim / __brawl.app
```

Reset the save: `__brawl.resetSave()`, or on localhost `DareHop.debug.clearStorage()` and reload.

What `npm test` checks:
- The bot clears all 4 stages at seeds 1 and 2 with `?god` off (it may use the one free get-up, like a player).
- The toss finisher lifts a weakened enemy and throws it into another; one-way platforms can be jumped through, stood on and dropped from; every locked arena encloses its wave's spawns.
- The requirements test cases: combo damage × attack and push; a held prop changes the attack and a thrown prop hurts; props break after their hit count (vase at once); enemies drop XP and Coins; a level-up pauses and offers 3 different abilities that apply at once; at 0 HP the run stops and the get-up restores half health; the portal opens only after the stage is cleared; same seed = same game; guards block punches from the front but not sweeps.

What it can't check: whether fights feel good, whether the difficulty is right for people (the bot is more precise than a player), touch comfort on a real phone, and sound. Those need a hand playtest.

## Art

- `public/art/*.webp`, from the art handoff `inkfist-art-v2` (numbered PNGs 01–29), trimmed and resized: backgrounds 2048 × 683, props 320 px, icons 160 px, pickups 128 px. `public/cover.png` = handoff 30.
- Backgrounds: each stage loads only its own 3 layers (far / mid / near, moving at 10 / 30 / 60% of the camera) and frees the other stages' layers, to save phone memory. They draw in their own scene behind the play camera.
- `?bg=flat` skips the painted layers (plain paper). If a background file fails to load, the old code-drawn layers are used; if a prop, pickup or icon file is missing, its code-drawn shape is used.
- Prop physics sizes in `props.json` follow the art's proportions.

## Code map

- `src/core/` – the game rules, no Phaser: `sim.ts` (physics, combat, enemies, drops, XP, cards, revive, portal), `pose.ts` (stickman skeleton, poses, used for ragdolls), `bot.ts` (autoplay), `data/*.json` (attacks, props, enemies, abilities, stages, hero – our own numbers).
- `src/game/` – Phaser: `scenes/` (Boot loader, Menu, Bg = painted layers, Play, Hud), `art.ts` (art keys and loading), `draw.ts` (everything drawn in code), `platform.ts` (DareHop SDK + local fallback, saves, Coins), `switches.ts`, `debug.ts` (`__brawl`), `audio.ts`, `controls.ts`.
- New stages, enemies, props and abilities are data: add an entry to the JSON files.
