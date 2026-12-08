// pnpm release <game>  →  the game's own "release" script (tests, DareHop build, DareHop zip, DareHop's 6 checks),
// then the source zip (scripts/source-zip.mjs). Both land in games/<game>/release/:
//   <game>-<version>-darehop.zip   the build to upload to DareHop
//   <game>-<version>-source.zip    games/<game>/ as committed in git (prebuilt games have no source, so no zip)
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { report, sourceZip } from './source-zip.mjs';

const slug = process.argv[2];
const games = readdirSync('games').filter((g) => existsSync(`games/${g}/package.json`));
if (!slug || !games.includes(slug)) {
  console.error(`Usage: pnpm release <game>\nGames: ${games.join(', ')}`);
  process.exit(1);
}
const r = spawnSync('pnpm run release', { cwd: `games/${slug}`, stdio: 'inherit', shell: true });
if (r.status !== 0) process.exit(r.status ?? 1);

const { version, darehop } = JSON.parse(readFileSync(`games/${slug}/package.json`, 'utf8'));
const zip = `games/${slug}/release/${slug}-${version}-darehop.zip`;
if (!existsSync(zip)) {
  console.error(`\nThe game's release script did not make ${zip}`);
  process.exit(1);
}
console.log(`\nReady: ${zip}`);
if (darehop?.prebuilt) {
  console.log('No source zip: prebuilt game (built zip only).');
} else {
  try {
    report(sourceZip(slug));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
