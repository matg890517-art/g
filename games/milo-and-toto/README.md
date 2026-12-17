# Milo & Toto

A two-player co-op puzzle platformer on one keyboard, set in a jungle temple. Milo the gorilla is big and strong: he pushes stone cubes, smashes cracked walls and throws Toto. Toto the monkey is small and quick: he jumps high, crawls through low gaps, pushes stone cubes too (slower) and throws coconuts at switches. Both must reach the treasure chest. Each level has 3 stars.

Version 5.5.0 has 27 levels in four chapters. Each level has 1 or 2 keys to find before the treasure chest opens.

- **Chapter 1, the jungle meadow:** 1 Jungle Courtyard, 2 Button Gate, 3 Crawlspace Crossing, 4 The Long Launch, 5 Hammer Passage, 6 Twin-Key Courtyard. One idea at a time.
- **Chapter 2, the canopy:** 7 High Switch, 8 Moving Stone Walk, 9 Cube Press, 10 Switchback Ruins, 11 Two Routes, 12 Canopy Relay. Brings hanging switches, moving stones and split routes.
- **Chapter 3, the ruins:** 13 Cracked Shortcut, 14 Split Courtyard, 15 Stone Lift, 16 Button and Switch, 17 Rope Route, 18 Temple Relay. Brings lifts and longer chains.
- **Chapter 4, the golden temple:** 19 Mirrored Halls, 20 Moving Stone Vault, 21 Precision Launch, 22 Switch and Cube Vault, 23 Temple Ascent, 24 Trapdoor Maze, 25 The Sealed Halls, 26 Guardian Stones, 27 The Lost Treasure. Everything together.

The heroes are solid to each other, and each can stand on the other's head. Milo can't jump a 2-block step, so he jumps from Toto's head, and then Toto jumps up by himself. Milo is heavy: while he stands on Toto's head, Toto can't walk, jump or crawl. Milo can carry Toto.

The level map shows one stone per level along the owner's path; finishing a level opens the next one.

Sizes follow one 40 px block. Milo is 2 blocks tall and jumps 1.8. Toto is 1.5 tall and jumps 2.5. Toto on all fours is 1 block.

All art is the owner's: the sprites and animation frames are cut from the owner's sheets and the backgrounds are the owner's four chapter pictures, and the stone is the owner's brick tile (`src/art/`). Levels are typed as block grids in `src/game/level.ts`. Sounds are made in code.

## Controls

| | Milo (big) | Toto (small) |
|---|---|---|
| Walk | A / D | ← / → |
| Jump / climb up | W | ↑ |
| Climb down | S | ↓ (also: crawl) |
| Action | E or Space: smash a cracked wall in front of him, else throw Toto if he is beside him or on his head | Enter or /: throw a coconut |

Esc pauses and shows a hint, R restarts the level.

On DareHop a break ad may play between two levels (SDK 1.2, paced by DareHop). There are no other ads.

Guests on DareHop get a **Log in** button on the title screen (`DareHop.player.login()`, SDK 1.3; hidden where DareHop can't do it). The stars are saved first (`src/shell/progress.ts`) and nothing is saved after that: DareHop moves the guest save to the account, only when the account has none, and starts the game again. Opening the game without finishing a level writes no save. Locally: `pnpm dev`, then add `?darehop_player=guest`.

## Development

From the repository root: `pnpm dev milo-and-toto`. Inside the game folder:

- `pnpm test` plays every level's recorded solve (all 3 stars, every key), checks the rules one by one, and checks that each solve stops winning when any one gate, trapdoor, lift or cracked wall never opens. The chest must stay locked while a key is missing.
- `pnpm typecheck`, `pnpm build` (DareHop).
- `tsx tools/trace.ts 30` prints both heroes while the recorded solve plays.
- Rules: `src/game/sim.ts`. Level layout: `src/game/level.ts`. Drawing: `src/game/view.ts`.

## Testing levels and rounds

URL switches work locally and are ignored for real players on DareHop.

| Switch | Hash form | What it does |
|---|---|---|
| `?level=N` | `#level-N` | Start in level N straight away (1–27) |
| `?autoplay` | `#autoplay` | The level plays its recorded solve |
| `?speed=N` | `#speed-N` | Run N times faster (1–8) |

`?unlock` opens every level. `?seed` is not used (nothing is random) and `?bg` is not used (painted backgrounds).

Console helper `window.__milo`: `goto(n)`, `win()`, `resetSave()`, `state()` (the live game state), `darehop()` (paused, muted, login, and what can be heard) and `hold(true/false)` (freeze or unfreeze the game). `unlockAll()`, `lose()` and `setCoins()` do nothing: there is one level, no way to lose and no coins (see [COIN_PACKS.md](COIN_PACKS.md)).

## DareHop New game form

| Field | Value |
|---|---|
| Title | Milo & Toto |
| Short description | Big Milo and small Toto team up in a jungle temple: smash walls, throw your friend, open the treasure. |
| Description | A two-player puzzle platformer for one keyboard. Milo the gorilla is big and strong: he pushes stone cubes onto buttons, smashes cracked walls and throws Toto up to high ledges. Toto the monkey is small and quick: he jumps high, crawls through low gaps, pushes stone cubes too (slower) and throws coconuts at switches out of reach. Work together to open the temple gate and bring both explorers to the treasure chest. Find all 3 stars in each level. |
| Controls | Milo: A / D walk, W jump and climb, S climb down, E smash / throw Toto. Toto: ← / → walk, ↑ jump and climb, ↓ crawl and climb down, Enter throw a coconut. Esc pauses and shows a hint, R restarts. |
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

`pnpm release milo-and-toto` from the repository root (after committing) makes `release/milo-and-toto-5.5.0-darehop.zip`, runs DareHop's 6 checks and makes the source zip. The owner approves each upload.
