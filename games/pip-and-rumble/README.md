# Milo & Toto: Lost Treasure

Jungle Temple is a 24-room local-co-op puzzle adventure. Both explorers have to help open the route and arrive at the same treasure chest. All rooms are in Jungle Temple. Players can choose any room from **Levels**.

- **Milo:** A / D to walk; E to use a seal, lever or lift.
- **Toto:** ← / → to walk; ↓ to use a seal, lever or lift.
- Stand on a plate until your partner is through. Plates have no countdown.
- The letters mark what a shutter needs. Two letters together mean both, a slash means either, and a minus means off.
- The 24 relics are optional. Esc pauses; the pause screen has a room-specific hint.

No jump sequences, countdowns, moving enemies, or simultaneous button presses are required. The heroes walk through the painted rooms, including physical shutters, movable counterweights, and lifts that only move when called. The chest never opens for only one hero. The world and three previous save formats are not overwritten by the new campaign.

## DareHop listing

| Field | Value |
| --- | --- |
| Main category | Puzzle |
| More categories | 2 Player, Co-op, Adventure, Brain, Strategy, Escape |
| Tags | two player, cooperative puzzle, teamwork, jungle temple, treasure hunt, logic, local multiplayer, puzzle adventure |

## Development

From the repo root use `pnpm dev pip-and-rumble`. The player entry is `src/treasure/main.ts`; the room layouts and mechanism requirements are in `src/treasure/expedition.ts`. The older platformer levels and separate 3.0 dial puzzle stay in source for regression tests, not as player-facing modes.

`pnpm --filter pip-and-rumble test` finds co-op routes, checks that neither explorer can power the room alone, and replays the solutions in the real room simulation. It tries the same routes with different idle times and checks the optional relics. `pnpm --filter pip-and-rumble build:pages` and `pnpm --filter pip-and-rumble release` produce standalone and hosted builds.
