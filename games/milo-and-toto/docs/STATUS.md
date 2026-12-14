# Milo & Toto status

- 2026-12-13 · **5.2.0:** all 20 rooms redrawn as stacked rooms (2–3 floors, compartments, heroes start apart, gems in nooks) after the owner's "this is not similar… only idea cut, not map". Same names and ideas. Bot solves every room with 3 gems at ×1 and ×8; 116 tests pass, wrong ideas rewritten. Not checked in a browser: the owner playtests.
- 2026-12-13 · **5.1.0:** all 20 rooms (4 chapters × 5) on branch `milo-and-toto/zoombe-puzzles`. New trapdoors, snakes and stone hits; order of ideas learned from the owner's ZOOM-BE screenshots, layouts our own. Every room solved by the bot with 3 gems at ×1 and ×8; 116 tests pass. Not yet checked by a person in the browser.
- 2026-12-13 · **5.0.0:** rebuilt as ZOOM-BE-style rule-based co-op rooms on branch `milo-and-toto/zoombe-puzzles`. Chapter 1 (5 rooms) playable; chapters 2–4 show "Coming next". Rules and choices: [CHOICES.md](../CHOICES.md); rooms: [ROOMS.md](ROOMS.md).
- Open questions for the owner: does chapter 1 feel right (difficulty, one idea per room)? Should chapters 2–4 use watchmen (already in the engine) and which new objects?
- Entry point: `src/treasure/main.ts`. Rooms: `tools/author.ts` → `pnpm levels` → `src/levels/levels.json`.
