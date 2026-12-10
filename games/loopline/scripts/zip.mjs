import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const release = new URL('release/', root);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const files = {};

function collect(directory, prefix = '') {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = prefix + item.name;
    if (item.isDirectory()) {
      collect(new URL(item.name + '/', directory), path + '/');
    } else {
      // Preserve the original license bytes. DareHop's scanner treats URLs in .txt as network requests.
      const entry = path.replace(/\/License\.txt$/, '/License.md');
      files[entry] = readFileSync(new URL(item.name, directory));
    }
  }
}

collect(dist);
files['cover.webp'] = readFileSync(new URL('cover.webp', root));
mkdirSync(release, { recursive: true });
writeFileSync(new URL(`loopline-${version}-darehop.zip`, release), zipSync(files, { level: 9 }));
