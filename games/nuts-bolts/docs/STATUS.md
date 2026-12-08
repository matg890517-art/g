# Nuts & Bolts — status

> Started in the repo on 2026-12-08. The claude.ai project has no status doc for this game; related project docs: claude/nuts-bolts-reference-analysis.md (the genre study), claude/nuts-bolts-music-brief.md. (Clockwork Workshop, claude/clockwork-workshop-status.md, is a different screw-puzzle build.)

- **1.0.9 (8 Dec 2026):** added to the monorepo. Plain ES modules + Matter.js, not bundled; Vite only serves it and copies `index.html`, `style.css`, `cover.png`, `src/`, `assets/`, `vendor/` into the build. SDK in `tools/darehop/sdk.js`; checks and `tools/package.mjs` from Stretchbug. Save keys `nuts-bolts:progress` (DareHop; was `progress`, not migrated) and `nuts-bolts:save` (browser; was `nuts-bolts-v1`). Switches `?unlock`, `?level=N`, dev bar (Unlock all, +100 💎), helper `__nb`, all off only in `portal`. `pnpm test` = unit tests (19); the level bot is `pnpm test:levels`. Checks 6/6; 6.8 MB per load.
- **On DareHop (test):** 1.0.9 live (from the zip, old save key `progress`). COIN_PACKS.md = the 4 packs live on the test site (pocket / toolbox / workbench / warehouse).
- **Not tagged** in the repo yet.
