# Milo & Toto: Lost Treasure

A two-player puzzle game on one keyboard. Milo is big and strong; Toto is small and quick. Each room is one screen, and you solve it only by using both of them: Toto climbs onto Milo's head, Milo holds the heavy plates, Toto slips through low tunnels, Milo kicks stones and cracked walls. Both have to reach the treasure chest. Each room has 3 gems.

Version 5.x rebuilds the game around these rules: 20 rooms in four chapters (Jungle Edge, Treetop Canopy, Outer Temple Ruins, Lost Treasure Sanctum), with plates, levers, lifts, stones, trapdoors, watchmen and snakes. Room design notes are in [docs/ROOMS.md](docs/ROOMS.md); decisions are in [CHOICES.md](CHOICES.md).

## Controls

| | Milo (big) | Toto (small) |
|---|---|---|
| Walk | A / D | ← / → |
| Jump | W | ↑ |
| Kick | S | — |

Esc pauses and shows a hint (it gets more detailed after a couple of tries), R restarts the room.

## Development

From the repository root: `pnpm dev milo-and-toto`. Inside the game folder:

- `pnpm test` plays every room's recorded solve at normal and 8× speed, checks the rules (jump heights, weights, kicks, tunnels, levers, lifts), plays each room's tempting wrong idea to make sure it does **not** win, and checks the save merge.
- `pnpm levels` rebuilds `src/levels/levels.json` from `tools/author.ts` (the room layouts and the scripted solves) and checks every solve. `pnpm levels 1-3` rebuilds one room.
- `pnpm typecheck`, `pnpm build` (DareHop), `pnpm build:pages` (test site).

## Testing levels and rounds

URL switches work locally and on the test site; they are ignored for real players on DareHop.

| Switch | Hash form | What it does |
|---|---|---|
| `?unlock` | `#unlock` | Every room open in Level Select (the save is not changed) |
| `?level=N` | `#level-N` | Start in room N (1 = 1-1 … 5 = 1-5) |
| `?autoplay` | `#autoplay` | The room plays its recorded solve |
| `?speed=N` | `#speed-N` | Run N times faster (1–8) |
| `?bg=flat` | `#flat` | Plain background |

`?seed` is not used: nothing in the game is random.

Console helper `window.__milo`: `unlockAll()`, `goto(n)` (number or id such as `"1-4"`), `win()`, `lose()`, `resetSave()`. `setCoins()` does nothing: the game has no coins (see [COIN_PACKS.md](COIN_PACKS.md)).

## DareHop New game form

| Field | Value |
|---|---|
| Title | Milo & Toto: Lost Treasure |
| Short description | Big Milo and small Toto team up in 20 brain-teasing co-op temple rooms: plates, gates, watchmen and snakes. |
| Description | A two-player puzzle game for one keyboard. Milo is big: he pushes heavy stones, holds the big plates and kicks. Toto is small: he jumps higher, fits through low tunnels and climbs on Milo's head. Every room is one screen with one idea to find, and only the two of them together can reach the treasure. Find the 3 gems in each of the 20 rooms across four chapters, with watchmen to sneak past and snakes to outwit. |
| Controls | Milo: A / D walk, W jump, S kick. Toto: ← / → walk, ↑ jump. Esc pauses and shows a hint, R restarts the room. |
| Main category | Puzzle |
| Tags | co-op, two-player, puzzle, logic, platformer, jungle, treasure |
| More categories | Two-player |
| Orientation | Both |
| Devices | Desktop (it needs a keyboard) |
| Languages | en |
| Age rating | Everyone |
| SDK version | 1.0 |
| Cover | `art/cover.png` (also shipped as `cover.png` in the zip) |

## Upload

`pnpm release milo-and-toto` from the repository root (after committing) makes `release/milo-and-toto-5.1.0-darehop.zip`, runs DareHop's 6 checks and makes the source zip. The owner approves each upload; it is done from the developer console as described in `docs/DAREHOP.md`.
