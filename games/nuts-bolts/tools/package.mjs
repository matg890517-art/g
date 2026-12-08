// Builds the DareHop upload zip from dist/ (run `pnpm build` first; copied from games/stretchbug):
//  - leaves out dist/__darehop/ (DareHop serves its own /__darehop/sdk.js; the copy is only for local tests),
//  - removes outside web addresses from text files (Phaser's bundle names its website; DareHop's
//    "network" check refuses any http(s) address except XML namespaces),
//  - writes release/<name>-<version>-darehop.zip with index.html at the root.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const DIST = 'dist';
const TEXT = /\.(html?|m?js|css|json|svg|txt|xml)$/i;
const ALLOW = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];

const files = {};
let stripped = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(DIST, p).split('\\').join('/');
    if (rel === '__darehop' || rel.startsWith('__darehop/')) continue;
    if (statSync(p).isDirectory()) { walk(p); continue; }
    let bytes = readFileSync(p);
    if (TEXT.test(name)) {
      const text = bytes.toString('utf8').replace(/\bhttps?:\/\/[^\s"'`)<>\\]+/g, (url) => {
        if (ALLOW.some((a) => a.test(url))) return url;
        stripped++;
        return url.replace(/^https?:\/\//, '');
      });
      bytes = Buffer.from(text, 'utf8');
    }
    files[rel] = [new Uint8Array(bytes), { level: 9 }];
  }
})(DIST);

if (!files['index.html']) throw new Error('dist/index.html missing: run npm run build first');
mkdirSync('release', { recursive: true });
const tag = process.env.SB_TAG ? `-${process.env.SB_TAG}` : "";
const out = `release/${pkg.name}-${pkg.version}${tag}-darehop.zip`;
const zip = zipSync(files);
writeFileSync(out, zip);
console.log(`${out}: ${Object.keys(files).length} files, ${(zip.length / 1024 / 1024).toFixed(2)} MB zipped; ${stripped} outside address(es) removed`);
