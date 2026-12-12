# Milo & Toto: Lost Treasure

Jungle Temple contains 24 selectable rounds and 72 optional relics. The player entry is
`src/treasure/temple.ts`. The previous 12-room platformer remains in source for reference
and regression tests. Its [notes](docs/legacy-platformer.md) describe the older build.

## Play

From the repository root run `pnpm dev pip-and-rumble`. Choose Play or Levels.

- Milo moves with A and D and turns wheels with E.
- Toto moves with left and right arrows and turns wheels with down.
- Tap an adjacent stop to move, or the current wheel to turn it.
- Z undoes a step, including dial changes and relic pickups. Escape pauses.
- Both explorers must reach their chests. They can leave the chest to help a partner.

The two trails share the dials above them. A gold A+B wheel advances both
values together. After the last value each dial returns to zero.
A gate marked A1 B0 requires A at 1 and B at 0 when entering from either direction.
It's safe to wait on a gate that closes. Match a relic code at any time and
finish to save it. Relics accumulate across clears. Progress uses a separate
`milo-toto.jungle24.v1` save so old room completions remain intact.

## Round design

The mechanisms (water, light, weights, sentries and lifts) are represented by discrete
dial states. There are no time steps, jump arcs, collisions or hazards on a clock.
In `src/treasure/jungle.ts` each room defines the dial values, Milo's path,
Toto's path and three optional targets. Lowercase tokens change dials and
uppercase tokens require values (default 1). Some rooms also limit shared power.
The hint button uses breadth-first search from the current position. If neither
route can reach the chests, undo until a route becomes available.

## Verification

Run `pnpm --filter pip-and-rumble test` from the repository root. The campaign tests
search for a sequential solution with all three relics, verify the shortest
ordinary route takes fewer steps, and rule out either player using fewer than
two wheel turns. Each path also requires a nonzero dial controlled exclusively
by the other explorer. Replay strings in the test output use a/d/e for Milo
and l/r/f for Toto (left/right/turn).

Use `pnpm --filter pip-and-rumble build:pages` for standalone play or
`pnpm --filter pip-and-rumble release` for the hosted package.
