import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';

const release = process.argv.includes('--release');
const destination = new URL(release ? './dist/' : './dist-pages/', import.meta.url);
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
for (const item of ['style.css', 'platform.js', 'offers.js', 'game.js', 'assets']) {
  cpSync(new URL(item, import.meta.url), new URL(item, destination), { recursive: true });
}
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const sdkPath = release ? '/__darehop/sdk.js' : './__darehop/sdk.js';
writeFileSync(new URL('./index.html', destination),
  html.replace('<!-- DareHop injects its SDK in packaged builds. -->', `<script src="${sdkPath}"></script>`));
if (release) {
  cpSync(new URL('assets/cover.webp', destination), new URL('cover.webp', destination));
  const entries = {};
  function collect(folder, prefix = '') {
    for (const item of readdirSync(folder, {withFileTypes: true})) {
      const path = prefix + item.name;
      if (item.isDirectory()) collect(new URL(item.name + '/', folder), path + '/');
      else entries[path] = readFileSync(new URL(item.name, folder));
    }
  }
  collect(destination);
  const {version} = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  const releases = new URL('./release/', import.meta.url);
  mkdirSync(releases, {recursive: true});
  writeFileSync(new URL(`mayan-sudoku-${version}-darehop.zip`, releases), zipSync(entries));
} else {
  const sdk = new URL('./__darehop/', destination);
  mkdirSync(sdk);
  cpSync(new URL('../../scripts/darehop-sdk.js', import.meta.url), new URL('sdk.js', sdk));
}
