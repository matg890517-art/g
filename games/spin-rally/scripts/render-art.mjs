// Renders art SVGs from art/source/source-svg/assets/ to the 256 px PNGs the game loads.
//   node scripts/render-art.mjs world-snow bat-frost   → those files
//   node scripts/render-art.mjs --missing              → every bat-*/world-* SVG whose PNG does not exist yet
// bat-<id>.svg → public/art/bats/<id>.png; world-<name>.svg → public/art/icons/world-<name>.png.
// The design package's own PNGs (first 8 bats, first 3 badges) are never overwritten unless named.
// Uses @resvg/resvg-js; this game does not list it (art is rendered once and the PNGs are committed), so it is
// borrowed from Tipsy Tower's install in this monorepo.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { Resvg } = createRequire(join(root, '../tipsy-tower/package.json'))('@resvg/resvg-js');
const src = join(root, 'art/source/source-svg/assets');
const SIZE = 256;

function target(stem) {
  if (stem.startsWith('bat-')) return join(root, 'public/art/bats', `${stem.slice(4)}.png`);
  if (stem.startsWith('world-')) return join(root, 'public/art/icons', `${stem}.png`);
  return null;
}

const args = process.argv.slice(2);
let stems = args.filter((a) => !a.startsWith('--'));
if (args.includes('--missing')) {
  stems = readdirSync(src)
    .filter((f) => f.endsWith('.svg'))
    .map((f) => f.slice(0, -4))
    .filter((s) => target(s) && !existsSync(target(s)));
}
if (!stems.length) {
  console.log('Nothing to render.');
  process.exit(0);
}
for (const stem of stems) {
  const out = target(stem);
  if (!out) throw new Error(`Not a bat-* or world-* SVG: ${stem}`);
  const svg = readFileSync(join(src, `${stem}.svg`), 'utf8');
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: SIZE }, background: 'rgba(0,0,0,0)' }).render().asPng();
  writeFileSync(out, png);
  console.log(`${stem}.svg → ${out.slice(root.length + 1)} (${png.length} bytes)`);
}
