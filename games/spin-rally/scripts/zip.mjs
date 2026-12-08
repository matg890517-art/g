// Makes release/<game>-<version>-darehop.zip (upload), -test.zip (playable test link) and -source.zip.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const SKIP = new Set(['node_modules', 'dist', 'dist-test', 'release', '.git', 'test-results', 'shots', 'dist-pages']);
function collect(dir, base, skipTop) {
  const out = {};
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (skipTop && d === dir && SKIP.has(f)) continue;
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(base, p).split('\\').join('/')] = [readFileSync(p), { level: 9 }];
    }
  };
  walk(dir);
  return out;
}
mkdirSync('release', { recursive: true });
const name = `${pkg.name}-${pkg.version}`;
const jobs = [
  [`release/${name}-darehop.zip`, collect('dist', 'dist', false)],
  [`release/${name}-test.zip`, collect('dist-test', 'dist-test', false)],
  [`release/${name}-source.zip`, Object.fromEntries(Object.entries(collect('.', '.', true)).map(([k, v]) => [`${name}/${k}`, v]))],
];
for (const [file, files] of jobs) {
  writeFileSync(file, zipSync(files));
  console.log(`${file}: ${Object.keys(files).length} files, ${(statSync(file).size / 1024).toFixed(0)} KB`);
}
