// pnpm release <game>  →  the game's own "release" script (tests, DareHop build, DareHop zip, DareHop's 6 checks),
// then the source zip (scripts/source-zip.mjs). Both land in games/<game>/release/:
//   <game>-<version>-darehop.zip   the build to upload to DareHop
//   <game>-<version>-source.zip    games/<game>/ as committed in git (prebuilt games have no source, so no zip)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { listGames } from './changed-games.mjs';
import { report, sourceZip } from './source-zip.mjs';

function releaseGame(slug) {
  const dir = `games/${slug}`;
  const result = spawnSync('pnpm run release', { cwd: dir, stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error(result.error?.message ?? `Release failed for ${slug} (${result.signal ?? result.status}).`);
    return result.status ?? 1;
  }

  const { version, darehop } = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  const zip = `${dir}/release/${slug}-${version}-darehop.zip`;
  if (!existsSync(zip)) {
    console.error(`The game's release script did not make ${zip}`);
    return 1;
  }
  console.log(`\nReady: ${zip}`);
  if (darehop?.prebuilt) console.log('No source zip: prebuilt game (built zip only).');
  else report(sourceZip(slug));
  return 0;
}

function tryRelease(slug) {
  try {
    return releaseGame(slug);
  } catch (error) {
    console.error(`${slug}: ${error.message}`);
    return 1;
  }
}

const slug = process.argv[2];
const games = listGames(process.cwd());
if (slug === '--all') {
  const failed = [];
  for (const [index, game] of games.entries()) {
    console.log(`\n[${index + 1}/${games.length}] Packaging ${game}`);
    if (tryRelease(game) !== 0) failed.push(game);
  }
  console.log(`\nPackaged ${games.length - failed.length}/${games.length} games.`);
  if (failed.length) console.error(`Failed: ${failed.join(', ')}`);
  process.exitCode = failed.length ? 1 : 0;
} else if (games.includes(slug)) {
  process.exitCode = tryRelease(slug);
} else {
  console.error(`Usage: pnpm release <game> or pnpm release:all\nGames: ${games.join(', ')}`);
  process.exitCode = 1;
}
