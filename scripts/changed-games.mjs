// Which games a push or pull request changed, for the Tests workflow:
//   node scripts/changed-games.mjs <base-commit>   →  prints "list=<game> <game> …" (a GitHub step output)
// A change under games/<game>/ tests that game. A change to the root package.json, pnpm-lock.yaml or
// pnpm-workspace.yaml can change every game's packages, so it tests all games; so does a base commit git
// can't compare with (a new branch, a force push). Anything else (portal, docs, scripts) tests no game.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ALL_GAMES_FILES = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'];

export function listGames(root = ROOT) {
  return readdirSync(join(root, 'games')).filter((g) => existsSync(join(root, 'games', g, 'package.json'))).sort();
}

export function gamesFromPaths(paths, games) {
  if (paths.some((p) => ALL_GAMES_FILES.includes(p))) return [...games];
  const hit = new Set(paths.map((p) => /^games\/([^/]+)\//.exec(p)?.[1]).filter(Boolean));
  return games.filter((g) => hit.has(g));
}

// Files changed between base and HEAD, or null when there is no usable base.
export function changedPaths(base, root = ROOT) {
  if (!base || /^0+$/.test(base)) return null;
  try {
    const out = execFileSync('git', ['-c', 'core.quotepath=false', 'diff', '--name-only', base, 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return out.split('\n').filter(Boolean);
  } catch {
    return null;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const games = listGames();
  const paths = changedPaths(process.argv[2]);
  const list = paths === null ? games : gamesFromPaths(paths, games);
  console.error(paths === null ? `No base commit to compare with: testing all ${games.length} games.` : `${paths.length} changed file(s); games to test: ${list.join(', ') || 'none'}`);
  console.log(`list=${list.join(' ')}`);
}
