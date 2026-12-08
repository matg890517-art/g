// Scripts of a prebuilt game (run from games/<slug>/, see add-prebuilt.mjs):
//   node ../../scripts/prebuilt.mjs pages    build/ → dist-pages/ with the SDK at ./__darehop/sdk.js (test portal)
//   node ../../scripts/prebuilt.mjs release  build/ → release/<slug>-<version>-darehop.zip (the build as it is)
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const mode = process.argv[2];

if (mode === 'pages') {
  rmSync('dist-pages', { recursive: true, force: true });
  cpSync('build', 'dist-pages', { recursive: true });
  const html = readFileSync('dist-pages/index.html', 'utf8').replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/, '<script src="./__darehop/sdk.js"></script>');
  writeFileSync('dist-pages/index.html', html);
  mkdirSync('dist-pages/__darehop', { recursive: true });
  cpSync(join(here, 'darehop-sdk.js'), 'dist-pages/__darehop/sdk.js');
  console.log(`dist-pages ready (${pkg.name} ${pkg.version}, prebuilt)`);
} else if (mode === 'release') {
  const files = {};
  (function walk(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p); else files[relative('build', p).split('\\').join('/')] = [new Uint8Array(readFileSync(p)), { level: 9 }];
    }
  })('build');
  mkdirSync('release', { recursive: true });
  const out = `release/${pkg.name}-${pkg.version}-darehop.zip`;
  writeFileSync(out, zipSync(files));
  console.log(`${out}: ${Object.keys(files).length} files (prebuilt: the original build, unchanged)`);
} else {
  console.error('Usage: prebuilt.mjs pages|release');
  process.exit(1);
}
