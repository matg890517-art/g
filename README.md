# DareHop games

All our DareHop games in one repo, plus a small test site: a portal page that shows every game as a card and plays it in an iframe, like DareHop does.

- Test site (after GitHub Pages is on): `https://matg890517-art.github.io/g/`
- One game in the portal: `…/play.html?g=stretchbug` · with test switches: `…/play.html?g=stretchbug&unlock&level=12&autoplay&speed=4`
- One game alone, full screen: `…/games/stretchbug/`

The test site runs each game **without** the DareHop SDK: saves stay in the browser, Coins are device Coins. Cloud saves, real Coins, pause/mute from DareHop and the upload checks are tested on DareHop's own test site before release.

## Games

| Game | Folder | Version |
|---|---|---|
| Stretchbug | `games/stretchbug` | 1.3.9 |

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
| `pnpm release stretchbug` | Tests → DareHop build → `games/stretchbug/release/stretchbug-<ver>-darehop.zip` → DareHop's 6 checks |

`pnpm site` rebuilds only games whose files changed; the rest come from `.site-cache/`. Pass slugs to force them: `node scripts/build-site.mjs stretchbug`.

## Portal

- **Cards** (`index.html`): cover, version, category, and how much one load downloads (gzip).
- **Play page** (`play.html`): the game in an iframe, the game's test switches as checkboxes, a 16:9 / 9:16 view to check both layouts, Reload, Full screen.
- **Traffic**: the play page counts what this browser actually downloaded (cached files count 0) for this load and this month. It is per browser; GitHub shows no bandwidth number for Pages. The Pages limit is a soft 100 GB per month.
- The build stops if the site grows past 800 MB (Pages allows 1 GB).

## Turn on GitHub Pages (once)

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. Every push to `main` then rebuilds the site (workflow "Test site"). Pages sites are public, even from a private repo, and Pages on a private repo needs a paid GitHub plan.

## Release a version

1. Bump `version` in `games/<slug>/package.json`, commit, push.
2. Tag and push the tag: `git tag stretchbug@1.3.10 && git push origin stretchbug@1.3.10`, or on github.com: **Releases → Draft a new release → Choose a tag → type `stretchbug@1.3.10` → Create new tag → Publish**.
3. The "Game release" workflow runs the tests, builds the DareHop zip, runs DareHop's 6 checks and attaches the zip to a GitHub Release named after the tag. If anything fails, there is no release.
4. Claude uploads it to DareHop and sets its Coin packs from the game's `COIN_PACKS.md`.

## Add a game

1. Copy its source into `games/<slug>/` (without `node_modules` and `package-lock.json`).
2. In `vite.config.ts`: `base: './'`, and a `pages` mode that builds to `dist-pages/` without the `/__darehop/sdk.js` script tag (copy Stretchbug's `noSdk` plugin).
3. Add `"build:pages": "vite build --mode pages"` and a `"darehop"` block to its `package.json` (see Stretchbug's).
4. Prefix every localStorage key with the slug.
5. `pnpm install`, then `pnpm site` and check the new card.

## Layout

```
games/<slug>/            one folder per game (own package.json, src, tests, README, COIN_PACKS.md)
portal/                  index.html, play.html, style.css — copied into site/
scripts/                 build-site.mjs, serve.mjs, dev.mjs, release.mjs
.github/workflows/       pages.yml (test site), release.yml (DareHop zip per tag)
CLAUDE.md                short rules Claude reads in this repo
```
