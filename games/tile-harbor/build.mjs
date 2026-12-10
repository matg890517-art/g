import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';
import pkg from './package.json' with { type: 'json' };

const dist = new URL('./dist/', import.meta.url);
const release = new URL('./release/', import.meta.url);

function collect(folder, prefix = '') {
  const entries = {};
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    const name = prefix + item.name;
    if (item.isDirectory()) {
      Object.assign(entries, collect(new URL(item.name + '/', folder), name + '/'));
    } else {
      entries[name] = [readFileSync(new URL(item.name, folder)), { mtime: new Date(1980, 0, 2) }];
    }
  }
  return entries;
}

const entries = collect(dist);
entries['cover.webp'] = readFileSync(new URL('./art/source/target-menu.webp', import.meta.url));
mkdirSync(release, { recursive: true });
writeFileSync(new URL(`tile-harbor-${pkg.version}-darehop.zip`, release), zipSync(entries, { level: 9 }));
