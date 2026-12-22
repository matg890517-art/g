# DareHop games

All our DareHop games in one repo, plus a small test site: a portal page that shows every game as a card and plays it in an iframe, like DareHop does.

- Test site (after GitHub Pages is on): `https://matg890517-art.github.io/g/`
- One game in the portal: `…/play.html?g=stretchbug` · with test switches: `…/play.html?g=stretchbug&unlock&level=12&autoplay&speed=4`
- One game alone, full screen: `…/games/stretchbug/`

The play page is a **fake DareHop**: the same page as the preview in the DareHop developer console. The game's real SDK talks to it, so it runs its DareHop code with a test player, Credits, Coins, Coin packages, the purchase and login windows, saves with revisions, rounds, ads, and Mute / Pause events. Everything stays in this browser, per game; no money. Opened alone ("Open the game alone") the game runs without DareHop (browser saves). Real servers and DareHop's upload checks are still tested on DareHop's test site before release.

## Games

| Game | Folder | Version |
|---|---|---|
| Puffling Pop | `games/puffling-pop` | 1.6.1 |
| Stretchbug | `games/stretchbug` | 1.7.0 |
| Voxel Volley | `games/voxel-volley` | 0.28.1 |
| Spin Rally | `games/spin-rally` | 0.18.1 |
| Tumble Tanks | `games/tumble-tanks` | 0.11.0 |
| Inkfist | `games/inkfist` | 1.9.1 |
| Zigzag Pilot | `games/zigzag-pilot` | 1.6.0 |
| Mallow Meadow | `games/mallow-meadow` | 1.8.0 |
| Ludo | `games/ludo` | 1.2.0 |
| 2048 | `games/2048` | 1.13.1 |
| Nuts & Bolts | `games/nuts-bolts` | 1.4.0 |
| Mayan Sudoku | `games/mayan-sudoku` | 0.5.0 |
| LOOPLINE | `games/loopline` | 0.8.0 |
| Tile Harbor | `games/tile-harbor` | 1.5.0 |
| Milo & Toto | `games/milo-and-toto` | 5.7.0 |
| Tipsy Tower | `games/tipsy-tower` | 1.6.1 |

See the [LOOPLINE prototype documentation](games/loopline/README.md) for controls, assets and verification.

## Setup (once)

Needs Node.js 22+ and pnpm 10 (`npm install -g pnpm`).

```
git clone https://github.com/matg890517-art/g
cd g
pnpm install
```

## Everyday commands

| Command | Does |
|---|---|
| `pnpm dev stretchbug` | Work on one game with live reload (http://localhost:5177; the phone address is printed too) |
| `pnpm site` | Build all games + the portal and open it at http://localhost:8080 (phones: the printed Wi-Fi address) |
| `pnpm site:build` | Only build `site/` |
| `pnpm test` | Run every game's tests (each game plays all its levels) |
| `pnpm test:scripts` | Test the repo's own scripts (source zip, which games a change touches, every game's `package.json`) |
| `pnpm release stretchbug` | Tests → DareHop build → `games/stretchbug/release/stretchbug-<ver>-darehop.zip` → DareHop's 6 checks → `stretchbug-<ver>-source.zip` next to it |
| `pnpm release:all` | Package every game locally. Keep going after failures and list them at the end |
| `pnpm source-zip stretchbug` | Only the source zip: `games/stretchbug/` as committed in git (no `node_modules`, builds or `release/`) |

The source zip holds the **last commit**, not files you haven't committed: commit first. If the game folder has uncommitted changes, both commands list them. Prebuilt games (below) have no source, so they get no source zip.

`pnpm site` rebuilds only games whose files changed; the rest come from `.site-cache/`. Pass slugs to force them: `node scripts/build-site.mjs stretchbug`.

## Portal

The site builder installs the shared SDK 1.3 from `scripts/darehop-sdk.js` in each game preview, including cached builds. Game source and release ZIPs are unchanged.

The play page is built on the shared preview of the darehop repo, copied into `portal/preview.js` and `portal/preview.css`. Never edit those two. When the preview or the SDK changes in darehop, run `node scripts/update-preview.mjs "<darehop folder>"`: it makes both files again and copies the SDK. `portal/play.js` adds what only this site has: the test switches, the packages of `COIN_PACKS.md` and the traffic counter.

- **Cards** (`index.html`): cover, version, category, and how much one load downloads (gzip).
- **Play page** (`play.html`): the game, its test switches above it (they are also in the address, so a link keeps them), three screen shapes, Signed in / Guest, Restart, Pause, Mute and Full screen. Beside it, four tabs:
  - **SDK calls**: the SDK inspector. Every call the game makes, with what it sent, the answer or error, and the time it took, and every event the page sent. Filter by errors, calls or events; Copy gives the list as text for a bug report.
  - **Coins**: the test player's Credits and Coins, the game's packages from `COIN_PACKS.md`, and more test packages. "Test with Coins: Off" is a game without the Coins grant.
  - **Ads**: how a pretend ad ends (watched, closed early, not available, ads off).
  - **Saves**: what the game saved, and "Start with a new player".
  - **Test a problem** makes the next save fail, or the next ad not show, once.
- **Login**: `DareHop.player.login()` opens a test login window. After a login the game starts again, signed in; the guest's saves move to the account when it has none for that game.
- **Traffic** (home page panel): what this browser downloaded this month and today, game loads, and per game (cached files count 0). Per browser only: GitHub shows no bandwidth number for Pages; its soft limit is 100 GB per month for all visitors together.
- The build stops if the site grows past 800 MB (Pages allows 1 GB).

## Turn on GitHub Pages (once)

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. Every push to `main` then rebuilds the site (workflow "Test site"). Pages sites are public, even from a private repo, and Pages on a private repo needs a paid GitHub plan.

## Tests on GitHub

The "Tests" workflow runs on every pull request and every push to `main`: first `pnpm test:scripts`, then the tests of each game the change touches (`scripts/changed-games.mjs`). A change to the root `package.json`, `pnpm-lock.yaml` or `pnpm-workspace.yaml` tests every game; a change only to the portal, docs or scripts tests no game. A pull request shows the result as a check before it's merged.

## Release a version

1. Bump `version` in `games/<slug>/package.json`, commit, push.
2. Tag and push the tag: `git tag stretchbug@1.3.10 && git push origin stretchbug@1.3.10`, or on github.com: **Releases → Draft a new release → Choose a tag → type `stretchbug@1.3.10` → Create new tag → Publish**.
3. The "Game release" workflow runs `pnpm release <slug>`: tests, DareHop zip, DareHop's 6 checks, source zip. It attaches both zips to a GitHub Release named after the tag. If anything fails, there is no release.
4. Claude uploads it to DareHop and sets its Coin packs from the game's `COIN_PACKS.md`.

## Add a game

1. Copy its source into `games/<slug>/` (without `node_modules` and `package-lock.json`).
2. In `vite.config.ts`: `base: './'`, and a `pages` mode that builds to `dist-pages/` and ships the SDK as `./__darehop/sdk.js` (copy Stretchbug's `pagesSdk` plugin). Test switches must stay on unless the SDK's environment is `portal` (the fake host reports `preview`).
3. Add `"build:pages": "vite build --mode pages"` and a `"darehop"` block to its `package.json` (see Stretchbug's).
4. Prefix every localStorage key with the slug.
5. `pnpm install`, then `pnpm site` and check the new card.

## Add a game that has only a built zip (no source code)

```
pnpm add-prebuilt "C:/path/to/ludo-1.0.3-darehop.zip" ludo "Ludo" Strategy
```

It unpacks the build into `games/<slug>/build/` and writes a `package.json` whose scripts copy that build: `build:pages` puts it on the test site with the fake DareHop (SDK at `./__darehop/sdk.js`), `release` zips it unchanged for DareHop. Fill in `short` (and `switches` if the build has test switches) in its `darehop` block, then `pnpm install` and push.

A prebuilt game **can't be edited**. To change it, get its source code back first, then add it to the folder the normal way ("Add a game") and delete `build/`:

1. **Find the source zip.** Every build we made also delivered a `<game>-<version>-source.zip`. Look in the chat or Claude session that built that version, or in your Downloads.
2. **Rebuild from the requirements doc.** The game's requirements doc and status doc are in the claude.ai project "Game EcoSystem". A new session can rebuild the game from them as the next version, using the prebuilt build to compare against.
3. **Last resort: read the build back.** The built JavaScript can be turned into readable code with rea (github.com/morluto/rea), as we do for reference games. The result runs, but it is plain JavaScript without the original TypeScript, names and comments, so it is harder to maintain. Use it only when 1 and 2 are impossible. Builds made with absolute paths (`/assets/…`) may not load under `/g/games/<slug>/`; the script warns about it. Old builds may also use save keys without the slug prefix.

## Layout

```
games/<slug>/            one folder per game (own package.json, src, tests, README, COIN_PACKS.md)
portal/                  index.html, play.html, play.js, the shared preview (preview.js, preview.css) — copied into site/
scripts/                 build-site.mjs, serve.mjs, dev.mjs, release.mjs, source-zip.mjs, changed-games.mjs, update-preview.mjs (+ *.test.mjs)
.github/workflows/       pages.yml (test site), release.yml (DareHop + source zip per tag), test.yml (tests per PR and push)
CLAUDE.md                short rules Claude reads in this repo
```
