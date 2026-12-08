// Adds a game that exists only as a built DareHop zip (no source code):
//   node scripts/add-prebuilt.mjs <path/to/game-1.2.0-darehop.zip> <slug> ["Title"] [Category]
// It unpacks the build into games/<slug>/build/ and writes a package.json whose scripts copy that build
// (they cannot rebuild it). The game can be played on the test site and released, not edited.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { unzipSync } from 'fflate';

const [zipPath, slug, title, category = 'Casual'] = process.argv.slice(2);
if (!zipPath || !slug || !/^[a-z0-9-]{1,40}$/.test(slug)) {
  console.error('Usage: node scripts/add-prebuilt.mjs <zip> <slug> ["Title"] [Category]');
  process.exit(1);
}
const dir = join('games', slug);
if (existsSync(dir)) { console.error(`${dir} already exists`); process.exit(1); }
const stem = basename(zipPath).replace(/(-darehop|-build)?(\s*\(\d+\))?\.zip$/i, '');
const version = (stem.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)$/) || [])[1] || '1.0.0';

let files = unzipSync(new Uint8Array(readFileSync(zipPath)));
// A zip with one top folder: strip it, so index.html sits at build/index.html.
const names = Object.keys(files).filter((n) => !n.endsWith('/'));
const tops = new Set(names.map((n) => n.split('/')[0]));
if (!files['index.html'] && tops.size === 1) {
  const top = [...tops][0] + '/';
  files = Object.fromEntries(Object.entries(files).filter(([n]) => n.startsWith(top)).map(([n, b]) => [n.slice(top.length), b]));
}
if (!files['index.html']) { console.error('No index.html in the zip'); process.exit(1); }
for (const [name, bytes] of Object.entries(files)) {
  if (name.endsWith('/') || name.startsWith('__darehop/')) continue;
  const out = join(dir, 'build', name);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
}

const html = new TextDecoder().decode(files['index.html']);
const warnings = [];
if (/(?:src|href)="\/(?!__darehop\/)/.test(html)) warnings.push('index.html loads files from "/" (absolute paths): it may not work under /g/games/<slug>/.');
if (!/__darehop\/sdk\.js/.test(html)) warnings.push('index.html does not load the DareHop SDK: the fake DareHop host will not be used.');
const cover = ['cover.png', 'cover.jpg', 'cover.webp'].find((c) => files[c]);

writeFileSync(join(dir, 'package.json'), JSON.stringify({
  name: slug, version, private: true, type: 'module',
  scripts: {
    'build:pages': 'node ../../scripts/prebuilt.mjs pages',
    release: 'node ../../scripts/prebuilt.mjs release',
    test: 'echo "prebuilt game: no source, no tests"',
  },
  darehop: { title: title || slug, short: '', category, orientation: 'both', cover: cover ? `build/${cover}` : undefined, switches: [], prebuilt: true },
}, null, 2) + '\n');
writeFileSync(join(dir, 'README.md'), `# ${title || slug} (prebuilt)

Added from the built DareHop zip \`${basename(zipPath)}\` on ${new Date().toISOString().slice(0, 10)}. **There is no source code here**: the game can be played on the test site and released as it is, but not changed. To change it, add the source code to this folder (see the root README "Add a game") and remove \`build/\`.
`);
writeFileSync(join(dir, 'CHANGELOG.md'), `# ${title || slug} changelog\n\n- ${version} (${new Date().toISOString().slice(0, 10)}): added as a prebuilt game (no source).\n`);
console.log(`Added ${dir} (${version}, ${Object.keys(files).length} files)${cover ? ', cover ' + cover : ''}`);
for (const w of warnings) console.warn('WARNING: ' + w);
console.log('Fill in "short" and "category" in its package.json, then run pnpm install and pnpm site:build.');
