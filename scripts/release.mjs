// pnpm release <game>  →  tests, DareHop build, upload zip, DareHop's 6 checks (the game's own "release" script).
// The zip lands in games/<game>/release/<game>-<version>-darehop.zip.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const slug = process.argv[2];
const games = readdirSync('games').filter((g) => existsSync(`games/${g}/package.json`));
if (!slug || !games.includes(slug)) {
  console.error(`Usage: pnpm release <game>\nGames: ${games.join(', ')}`);
  process.exit(1);
}
const r = spawnSync('pnpm', ['run', 'release'], { cwd: `games/${slug}`, stdio: 'inherit', shell: process.platform === 'win32' });
if (r.status !== 0) process.exit(r.status ?? 1);
const { version } = JSON.parse(readFileSync(`games/${slug}/package.json`, 'utf8'));
console.log(`\nReady: games/${slug}/release/${slug}-${version}-darehop.zip`);
