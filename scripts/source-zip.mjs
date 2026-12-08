// Source zip of one game: games/<game>/ exactly as committed in git (HEAD), inside a <game>/ folder.
// git leaves out what .gitignore lists (node_modules, dist, dist-pages, release, …) and every file that
// isn't committed, so the zip matches the commit that was tested and released.
//   pnpm source-zip <game>   →  games/<game>/release/<game>-<version>-source.zip
// pnpm release <game> runs this after the DareHop zip. Prebuilt games (built zip only) have no source.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function sourceZip(slug, { root = ROOT, outDir } = {}) {
  const dir = `games/${slug}`;
  const pkgFile = join(root, dir, 'package.json');
  if (!existsSync(pkgFile)) throw new Error(`No ${dir}/package.json`);
  const { version, darehop } = JSON.parse(readFileSync(pkgFile, 'utf8'));
  if (darehop?.prebuilt) throw new Error(`${slug} is a prebuilt game (built zip only): it has no source to zip`);

  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    git('cat-file', '-e', `HEAD:${dir}`);
  } catch {
    throw new Error(`${dir} is not committed yet: commit it, then make the source zip`);
  }
  const file = join(outDir ?? join(root, dir, 'release'), `${slug}-${version}-source.zip`);
  mkdirSync(dirname(file), { recursive: true });
  // Line endings as stored in the repo, so a zip made on Windows has the same files as one made on GitHub.
  git('-c', 'core.autocrlf=false', 'archive', '--format=zip', `--prefix=${slug}/`, '-o', file, `HEAD:${dir}`);

  // Changed or new files in the game folder: the zip has the committed version only.
  const uncommitted = git('-c', 'core.quotepath=false', 'status', '--porcelain', '--untracked-files=all', '--', dir)
    .split('\n').filter(Boolean).map((line) => line.slice(3));
  return { file, bytes: statSync(file).size, uncommitted };
}

export function report({ file, bytes, uncommitted }) {
  console.log(`Source: ${relative(process.cwd(), file).split('\\').join('/')} (${(bytes / 1024 / 1024).toFixed(2)} MB, from the last commit)`);
  if (uncommitted.length) {
    console.warn(`WARNING: ${uncommitted.length} file(s) in the game folder are not committed, so the source zip doesn't have them:`);
    for (const f of uncommitted.slice(0, 10)) console.warn(`  ${f}`);
    if (uncommitted.length > 10) console.warn(`  … and ${uncommitted.length - 10} more`);
    console.warn('Commit them and run `pnpm source-zip <game>` again if they belong to this version.');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const slug = process.argv[2];
  if (!slug) {
    console.error('Usage: pnpm source-zip <game>');
    process.exit(1);
  }
  try {
    report(sourceZip(slug));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
