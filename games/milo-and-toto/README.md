# Milo & Toto

A two-player co-op puzzle platformer on one keyboard, set in a jungle temple. Milo the gorilla is big and strong: he pushes the heavy stone. Toto the monkey is small and quick: he jumps much higher. Both must reach the green portal. Each level has 3 stars.

Version 2.1.0 has level 1, **The Laser Gate**:
- Milo pushes the stone onto the red button, and two stone slabs slide out of their carved blocks.
- Toto takes the key, crosses the slabs to the high road and unlocks the door.
- Toto climbs down and pulls the lever, which switches off the laser so Milo can walk to the portal. The lever is a switch: touch it again and the laser comes back on.

All art is the owner's: the sprites and animation frames are cut from the owner's sheets and the background is the owner's level picture with the moving pieces removed (`src/art/`). Sounds are made in code.

## Controls

| | Milo (big) | Toto (small) |
|---|---|---|
| Walk | A / D | ← / → |
| Jump / climb up | W | ↑ |
| Climb down | S | ↓ |

Esc pauses and shows a hint, R restarts the level.

## Development

From the repository root: `pnpm dev milo-and-toto`. Inside the game folder:

- `pnpm test` plays level 1's recorded solve (all 3 stars), checks the rules, and plays the tempting wrong ideas (jumping over the laser, skipping the key, and so on) to make sure they do **not** win.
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

Console helper `window.__milo`: `goto(n)`, `win()`, `lose()`, `resetSave()`, `state()` (the live game state) and `hold(true/false)` (freeze or unfreeze the game). `unlockAll()` and `setCoins()` do nothing: there is one level and no coins (see [COIN_PACKS.md](COIN_PACKS.md)).

## DareHop New game form

| Field | Value |
|---|---|
| Title | Milo & Toto |
| Short description | Big Milo and small Toto team up to cross a jungle temple: push stones, grab the key, beat the laser. |
| Description | A two-player puzzle platformer for one keyboard. Milo the gorilla is big and strong: he pushes the heavy stone onto buttons. Toto the monkey is small and quick: he jumps high, grabs keys and pulls levers. Work together to switch off the temple laser, unlock the door and bring both explorers to the green portal. Find all 3 stars in each level. |
| Controls | Milo: A / D walk, W jump and climb, S climb down. Toto: ← / → walk, ↑ jump and climb, ↓ climb down. Esc pauses and shows a hint, R restarts. |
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

The red button, lever and gate are drawn in code: `pnpm art` runs `tools/make-svg-art.ts`. It writes `art/svg/`, `art/manifest.json` and `art/contact-sheet.png` for review, and the 3x PNGs in `src/art/` that the game uses. Change the script, not its output.

`pnpm release milo-and-toto` from the repository root (after committing) makes `release/milo-and-toto-2.1.0-darehop.zip`, runs DareHop's 6 checks and makes the source zip. The owner approves each upload.
