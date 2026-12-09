# Tipsy Tower — versions

- 1.1.0 — 9 Dec 2026: 80 levels in 4 worlds of 20 (levels 25–80 from the owner's 1.1.0 source; a test checks every new switch, bridge, ice field and split pad changes the route). Owner's UI kit and block art (sprites cut by `tools/cut-sprites.mjs`), sky scenery, title / level select / HUD / popups after the mock-ups, Shop and Settings. Fix: a falling tower no longer passes through tiles (drops through its empty cells, or tips over the held tile's edge first). 110 tests. Waiting for owner play.

- 1.0.0 — 8 Dec 2026: v1.0 scope done. Levels 16–24 (every switch, bridge, ice field and split pad must change the route), `?edit` level editor, 0.9 saves open level 16. 52 tests, DareHop checks 6/6. Waiting for owner play.

- 0.9.0 — 7 Dec 2026: v1.0 candidate (session 7). 15 levels, 3D (Three.js), shell 1.0, 38 tests, DareHop checks 6/6. Moved into the games monorepo on 8 Dec (save key now `tipsy-tower:progress`, `--mode pages` test build). Waiting for owner play.
