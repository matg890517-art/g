# Milo & Toto: Lost Treasure

Jungle Edge is six shared-keyboard cooperative puzzles. Both players must reach the treasure. Chapters 2–4 are shown on the chapter map as planned, not playable. See [Jungle Edge](docs/JUNGLE-EDGE.md) and the [chapter map](docs/CHAPTER-MAP.md).

- **Milo:** A / D to move, W to jump or climb, S to kick, use equipment, head-step at marked spots, or pick up and throw Toto.
- **Toto:** ← / → to move, ↑ to jump or climb, ↓ to interact, head-step, or throw a coconut.
- Gems are optional; Esc pauses and shows a room-specific hint.

## Development

From the repository root, use `pnpm dev milo-and-toto`. The player entry is `src/treasure/main.ts`. Run `pnpm --filter milo-and-toto test` for cooperative replays, `pnpm --filter milo-and-toto build:pages` for the standalone build, or `pnpm --filter milo-and-toto release` for a versioned package.

[FairPlay test site](https://matg890517-art.github.io/g/play.html?g=milo-and-toto). Existing play links are supported as aliases and existing progress remains in the same save slot.
