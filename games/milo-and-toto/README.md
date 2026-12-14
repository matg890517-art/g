# Milo & Toto

A two-player co-op puzzle platformer on one keyboard, set in a jungle temple. Milo the gorilla is big and strong: he pushes stone cubes, smashes cracked walls and throws Toto. Toto the monkey is small and quick: he jumps high, crawls through low gaps, pulls Milo up and throws coconuts at switches. Both must reach the treasure chest. Each level has 3 stars.

Version 2.2.0 has level 1, **The Temple Gate**:
- Milo pushes the stone cube onto the button, and his slab slides out.
- Toto crawls under the low wall and climbs up. Milo smashes the cracked wall, picks Toto up and throws him onto the high ledge.
- Toto jumps at the hanging switch: the second slab slides out. A coconut flips the high switch and the gate slides up.
- Toto pulls Milo up onto the slab, and both go through the gate to the treasure chest.

Sizes follow one 40 px block. Milo is 2 blocks tall and jumps 1.8. Toto is 1.5 tall and jumps 2.5. Toto on all fours is 1 block.

All art is the owner's: the sprites and animation frames are cut from the owner's sheets and the background is the owner's level picture with the moving pieces removed (`src/art/`). Sounds are made in code.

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

- `pnpm test` plays level 1's recorded solve (all 3 stars), checks the rules, and plays the tempting wrong ideas (Toto jumping the cracked wall or reaching the high ledge alone, Milo climbing onto the slab alone, and so on) to make sure they do **not** win.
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

The button, switches, gate and coconut are drawn in code: `pnpm art` runs `tools/make-svg-art.ts`. It writes `art/svg/`, `art/manifest.json` and `art/contact-sheet.png` for review, and the 3x PNGs in `src/art/` that the game uses. Change the script, not its output.

`pnpm release milo-and-toto` from the repository root (after committing) makes `release/milo-and-toto-2.2.0-darehop.zip`, runs DareHop's 6 checks and makes the source zip. The owner approves each upload.
