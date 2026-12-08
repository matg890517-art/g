/** Packs dist/ into release/zigzag-pilot-<version>-darehop.zip with index.html at the root. */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = {};
for (const f of walk('dist')) {
  const name = relative('dist', f).split('\\').join('/');
  const level = /\.(png|jpe?g|webp|woff2)$/i.test(name) ? 0 : 9;
  files[name] = [new Uint8Array(readFileSync(f)), { level }];
}
mkdirSync('release', { recursive: true });
const out = `release/zigzag-pilot-${pkg.version}-darehop.zip`;
writeFileSync(out, zipSync(files));
console.log(`${out}: ${Object.keys(files).length} files`);
// 1.2: the store-page cover, for uploading on its own (it is also in the zip root).
if (existsSync('dist/cover.jpg')) { copyFileSync('dist/cover.jpg', 'release/cover.jpg'); console.log('release/cover.jpg'); }
