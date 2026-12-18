# DareHop games monorepo — rules for Claude

Web games for DareHop (our Poki-style site). One folder per game in `games/<slug>/`. This file is the short version. Full docs are in the repo (source of truth; don't edit the claude.ai project copies):
- `docs/RULES.md` (all rules), `docs/PIPELINE.md` (stages and prompts), `docs/DAREHOP.md` (platform, SDK, Coins, New game form, upload), `docs/README-FORM.md`, `docs/README.md` (index).
- Each game: `games/<slug>/docs/STATUS.md` (decisions, open questions) — read it before changing a game, and add a dated line to it and to `CHANGELOG.md` for each version.

## Keep usage low
- Read only the files the task needs. Don't re-read the whole game.
- Don't open a browser or take screenshots unless the owner asks; the owner playtests.
- Batch the owner's bug list into one pass. Run `pnpm test` in the game, not long manual checks.
- No status essays: one dated line in the game's `CHANGELOG.md` (or README "Versions") per version.

## Commands (repo root)
- `pnpm dev <slug>` — live-reload dev server for one game.
- `pnpm site` — build every game's test build + portal into `site/`, serve at http://localhost:8080.
- `pnpm release <slug>` — tests → DareHop build → `games/<slug>/release/<slug>-<ver>-darehop.zip` → DareHop's 6 checks → `<slug>-<ver>-source.zip` (the game folder as committed in git; commit first). `pnpm source-zip <slug>` makes only the source zip.
- `node scripts/update-preview.mjs "<darehop folder>"` — copies the shared preview and the SDK from the darehop repo after they change (`portal/preview.js`, `portal/preview.css`: never edit by hand).
- `pnpm test:scripts` — tests of the repo scripts. The "Tests" workflow runs them plus the tests of each game a PR or push to `main` touches.
- Inside a game: `pnpm test`, `pnpm build` (DareHop), `pnpm build:pages` (test site, no SDK).

## Every game must
- Stack: Phaser 4 + TypeScript + Vite (Three.js for 3D). 60 fps on phones; landscape + portrait; rotation keeps state.
- `vite.config.ts`: `base: './'`; `mode === 'pages'` → outDir `dist-pages`, SDK shipped as `./__darehop/sdk.js` (the portal is a fake DareHop host, `portal/preview.js`). Asset paths relative (never start with `/`).
- Save keys prefixed with the slug (`stretchbug:save`) — all games share one origin on the test site.
- Never use `window.top`, `window.parent`, `document.cookie`, `eval`, `new Function`, or any http(s) URL to another site.
- DareHop SDK 1.0 with a local fallback (works without the SDK): loading, gameplayStart/Stop, one round at a time, storage with expectedRevision + coinsDelta, pause stops play AND sound, settings mute.
- Coins: packages come from `economy.getPackages()`, never hardcoded. `COIN_PACKS.md` in the game folder.
- Test tools: `?unlock`, `?level=N`, `?autoplay`, `?speed=N`, `?seed=N`, `?bg=flat` (only those that fit) + `window.__<short>` helper; off only when the SDK environment is `portal` (real players), on in `preview` (test portal) and without the SDK. `pnpm test` plays every level.
- `package.json` → `"darehop": { title, short, category, orientation, cover, switches }` (the portal reads it); the portal's Coin packages start from the JSON block in `COIN_PACKS.md`.
- README: DareHop New game form values, "Testing levels and rounds", link to COIN_PACKS.md.
- Nothing from a reference game ships (art, sounds, levels, code, names, numbers). Free fonts only.

## Versions and release
- Semver in the game's `package.json`. Commit message: `<slug>: <what> (x.y.z)`.
- Release = tag `<slug>@<x.y.z>` and push the tag; the Release workflow runs `pnpm release <slug>` and attaches the DareHop zip and the source zip to a GitHub Release.
- Upload to DareHop and Coin packs: done from the claude.ai project (Claude in Chrome), not from here.

## Working in this repo
- Several sessions push to `main`: `git pull --rebase` before pushing; on a `pnpm-lock.yaml` or README conflict, resolve, re-run `pnpm install`, commit.
- A game's postbuild that deletes `__darehop/` (to keep the SDK out of the DareHop zip) must skip that for `dist-pages`, or the test portal has no SDK.
- DareHop test console: https://dev.test.darehop.com/console (studio "Puss Studio"); uploads go through the owner's signed-in Chrome (see `docs/RULES.md` "UPLOAD AND COIN PACKS").

## Prebuilt games (built zip only, no source)
`pnpm add-prebuilt <zip> <slug> "Title" Category` → `games/<slug>/build/` + scripts that copy it (`scripts/prebuilt.mjs`). Never edit files in `build/`; to change such a game, its source must be added first.

## Adding a game
Copy its source to `games/<slug>/` (no `node_modules`, no `package-lock.json`), apply "Every game must" above, add the `darehop` block, run `pnpm install` at the root, `pnpm site` to check it appears.
