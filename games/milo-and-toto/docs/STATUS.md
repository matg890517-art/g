# Milo & Toto status

- 2026-12-13 · **5.0.0:** rebuilt as ZOOM-BE-style rule-based co-op rooms on branch `milo-and-toto/zoombe-puzzles`. Chapter 1 (5 rooms) playable; chapters 2–4 show "Coming next". Rules and choices: [CHOICES.md](../CHOICES.md); rooms: [ROOMS.md](ROOMS.md).
- Open questions for the owner: does chapter 1 feel right (difficulty, one idea per room)? Should chapters 2–4 use watchmen (already in the engine) and which new objects?
- Entry point: `src/treasure/main.ts`. Rooms: `tools/author.ts` → `pnpm levels` → `src/levels/levels.json`.
