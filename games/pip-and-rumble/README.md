# Milo & Toto: Lost Treasure

Jungle Temple is a 24-room local-co-op puzzle adventure. Both explorers have to help open the route and arrive at the same treasure chest. All rooms are in Jungle Temple. Players can choose any room from **Levels**.

- **Milo:** A / D to walk, W to jump or climb, S to kick, use equipment or pick up/throw Toto. Hold W and tap S for a head-step. Milo can walk while carrying Toto.
- **Toto:** ← / → to walk, ↑ to jump or climb, ↓ to use a mechanism, step onto Milo, or throw a coconut. Hold ↑ and tap ↓ to hold or set Milo down without moving. Walk into a switch or hit it with a coconut to flip it; hold plates stay momentary.
- Follow matching names on plates, bridges and shutters. A **HOLD** plate works only while its explorer stays on it; a **STONE** socket latches when a heavy rock reaches it.
- Gems are optional. Esc pauses and shows a room-specific hint.

Rooms 1–6 introduce the tools. Rooms 7–24 use routes across the whole room, with upper paths, lower loops and cross-floor handoffs. No countdowns or tight jump sequences are required. Both heroes must reach the same chest. The campaign keeps existing room IDs and save data.

## DareHop listing

| Field | Value |
| --- | --- |
| Main category | Puzzle |
| More categories | 2 Player, Co-op, Adventure, Brain, Strategy |
| Tags | two player, cooperative puzzle, teamwork, jungle temple, treasure hunt, logic, local multiplayer, puzzle adventure |

## Development

From the repo root use `pnpm dev pip-and-rumble`. The player entry is `src/treasure/main.ts`; the room layouts and mechanism requirements are selected in `src/treasure/expedition.ts` and authored in `src/treasure/temple-routes.ts` for Rooms 7–24. The older platformer levels and separate 3.0 dial puzzle stay in source for regression tests, not as player-facing modes.

`pnpm --filter pip-and-rumble test` replays real puzzle inputs across all 24 player rooms. Each rebuilt room is checked with two idle timings, both players traveling across the map, all three elevations visited, and both players required at the treasure. `pnpm --filter pip-and-rumble build:pages` and `pnpm --filter pip-and-rumble release` produce standalone and hosted builds.
