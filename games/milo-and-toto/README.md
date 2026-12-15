# Milo & Toto

A two-player co-op puzzle platformer on one keyboard, set in a jungle temple. Milo the gorilla is big and strong: he pushes stone cubes, smashes cracked walls and throws Toto. Toto the monkey is small and quick: he jumps high, crawls through low gaps, pulls Milo up and throws coconuts at switches. Both must reach the treasure chest. Each level has 3 stars.

Version 4.1.0 has all 24 levels of the owner's plan in four chapters. Each level has 1 or 2 keys to find before the treasure chest opens.

Chapter 1, the jungle meadow:
1. **Jungle Courtyard**: ledges and a ladder; Toto's high jump.
2. **Button Gate**: a gate that stays open only while someone stands on a button.
3. **Crawlspace Crossing**: Toto crawls under a wall to open Milo's gate.
4. **The Long Launch**: Milo throws Toto over a gap too wide to jump.
5. **Hammer Passage**: Milo smashes cracked walls; the key is behind one.
6. **Twin-Key Courtyard**: two keys. There is a stone cube to put on the button, a pocket only Toto fits into, and a throw over the pit.

Chapter 2, the canopy: 7 High Switch, 8 Moving Stone Walk, 9 Cube Press, 10 Switchback Ruins, 11 Two Routes, 12 Canopy Relay. Brings hanging switches, moving stones and two routes.

Chapter 3, the ruins: 13 Cracked Shortcut, 14 Split Courtyard, 15 Stone Lift, 16 Button and Switch, 17 Rope Route, 18 Temple Relay. Brings ropes and lifts.

Chapter 4, the golden temple: 19 Mirrored Halls, 20 Moving Stone Vault, 21 Precision Launch, 22 Switch and Cube Vault, 23 Temple Ascent, 24 The Lost Treasure. Everything together.

The level map shows one stone per level along the owner's path; finishing a level opens the next one.

Sizes follow one 40 px block. Milo is 2 blocks tall and jumps 1.8. Toto is 1.5 tall and jumps 2.5. Toto on all fours is 1 block.

All art is the owner's: the sprites and animation frames are cut from the owner's sheets and the backgrounds are the owner's four chapter pictures, and the stone is the owner's brick tile (`src/art/`). Levels are typed as block grids in `src/game/level.ts`. Sounds are made in code.

## Controls

| | Milo (big) | Toto (small) |
|---|---|---|
| Walk | A / D | ← / → |
| Jump / climb up | W | ↑ |
| Climb down | S | ↓ (also: crawl) |
| Action | E or Space: throw Toto if carrying him, else smash a cracked wall, else pick Toto up | Enter or /: pull Milo up if he is just below, else throw a coconut (Enter again hops off Milo's shoulders) |

Esc pauses and shows a hint, R restarts the level.

## Development

From the repository root: `pnpm dev milo-and-toto`. Inside the game folder:

- `pnpm test` plays every level's recorded solve (all 3 stars, every key), checks the rules one by one, and tries the tempting wrong ideas (Toto jumping the long gap, Milo squeezing through the crawlspace, getting past a gate nobody holds open, opening the chest with a key missing, and so on) to make sure they do **not** work.
- `pnpm typecheck`, `pnpm build` (DareHop).
- `tsx tools/trace.ts 30` prints both heroes while the recorded solve plays.
- Rules: `src/game/sim.ts`. Level layout: `src/game/level.ts`. Drawing: `src/game/view.ts`.

## Testing levels and rounds

URL switches work locally and are ignored for real players on DareHop.

| Switch | Hash form | What it does |
|---|---|---|
| `?level=N` | `#level-N` | Start in level N straight away (only 1 so far) |
| `?autoplay` | `#autoplay` | The level plays its recorded solve |
| `?speed=N` | `#speed-N` | Run N times faster (1–8) |

`?unlock` is not needed (there is one level), `?seed` is not used (nothing is random) and `?bg` is not used (one painted background).

Console helper `window.__milo`: `goto(n)`, `win()`, `resetSave()`, `state()` (the live game state) and `hold(true/false)` (freeze or unfreeze the game). `unlockAll()`, `lose()` and `setCoins()` do nothing: there is one level, no way to lose and no coins (see [COIN_PACKS.md](COIN_PACKS.md)).

## DareHop New game form

| Field | Value |
|---|---|
| Title | Milo & Toto |
| Short description | Big Milo and small Toto team up in a jungle temple: smash walls, throw your friend, open the treasure. |
| Description | A two-player puzzle platformer for one keyboard. Milo the gorilla is big and strong: he pushes stone cubes onto buttons, smashes cracked walls and throws Toto up to high ledges. Toto the monkey is small and quick: he jumps high, crawls through low gaps, pulls Milo up and throws coconuts at switches out of reach. Work together to open the temple gate and bring both explorers to the treasure chest. Find all 3 stars in each level. |
| Controls | Milo: A / D walk, W jump and climb, S climb down, E smash / pick up / throw Toto. Toto: ← / → walk, ↑ jump and climb, ↓ crawl and climb down, Enter throw a coconut / pull Milo up. Esc pauses and shows a hint, R restarts. |
| Main category | Puzzle |
| Tags | co-op, two-player, puzzle, platformer, jungle, temple |
| More categories | Two-player |
| Orientation | Landscape |
| Devices | Desktop (it needs a keyboard) |
| Languages | en |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | `art/cover.png` (also shipped as `cover.png` in the zip) |

## Upload

The button, switches, gates (2-block and 1-block) and coconut are drawn in code; the ladder is the owner's picture (`src/art/ladder-top.png` and `ladder-mid.png`). Drawn parts: `pnpm art` runs `tools/make-svg-art.ts`. It writes `art/svg/`, `art/manifest.json` and `art/contact-sheet.png` for review, and the 3x PNGs in `src/art/` that the game uses. Change the script, not its output.

`pnpm release milo-and-toto` from the repository root (after committing) makes `release/milo-and-toto-2.2.0-darehop.zip`, runs DareHop's 6 checks and makes the source zip. The owner approves each upload.
