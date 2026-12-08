// pnpm dev <game>  →  that game's Vite dev server with live reload (also reachable from phones on the same Wi-Fi)
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const slug = process.argv[2];
const games = readdirSync('games').filter((g) => existsSync(`games/${g}/package.json`));
if (!slug || !games.includes(slug)) {
  console.error(`Usage: pnpm dev <game>\nGames: ${games.join(', ')}`);
  process.exit(1);
}
const r = spawnSync('pnpm', ['exec', 'vite', '--host', ...process.argv.slice(3)], { cwd: `games/${slug}`, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
