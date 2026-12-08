// Draws a bat thumbnail SVG for every bat in src/core/content.ts that has none yet, in the design package's
// style (art/source/source-svg/assets/bat-*.svg). Then run `node scripts/render-art.mjs --missing` for the PNGs.
//   npx tsx scripts/bat-art.ts          → only bats without an SVG
//   npx tsx scripts/bat-art.ts --force  → redraw the new bats too (never the design package's first 8)
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BATS, BatDef } from '../src/core/content';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'art/source/source-svg/assets');
const PACKAGE_BATS = ['starter', 'clover', 'tide', 'neon', 'sunny', 'mint', 'lava', 'galaxy'];

/** Pattern on the rubber, in the disc's 100-unit frame (centre 50,42, radius 34). */
function pattern(b: BatDef): string {
  const a = b.accent || b.edge;
  switch (b.pattern) {
    case 'plain': return '';
    case 'stripe': {
      let s = '';
      for (let x = -10; x <= 110; x += 14) s += `<rect x="${x}" y="-20" width="5" height="140" fill="${a}" transform="rotate(35 50 42)"/>`;
      return s;
    }
    case 'dots': {
      const pts = [[30, 26], [50, 22], [68, 38], [48, 42], [29, 48], [60, 58], [40, 64], [70, 20], [24, 36]];
      return pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.8" fill="${a}"/>`).join('');
    }
    case 'ring': return `<circle cx="50" cy="42" r="17" fill="none" stroke="${a}" stroke-width="6"/>`;
    case 'half': return `<rect x="10" y="42" width="80" height="40" fill="${a}"/>`;
    case 'wave': {
      let s = '';
      for (let y = 22; y <= 66; y += 11) s += `<path d="M 10 ${y} Q 20 ${y - 6} 30 ${y} T 50 ${y} T 70 ${y} T 90 ${y}" fill="none" stroke="${a}" stroke-width="3.6" stroke-linecap="round"/>`;
      return s;
    }
    case 'diag': return `<polygon points="90,2 90,82 10,82" fill="${a}"/>`;
    case 'zigzag': {
      let s = '';
      for (let y = 26; y <= 62; y += 18) {
        const pts: string[] = [];
        for (let x = 10, k = 0; x <= 90; x += 8, k++) pts.push(`${x},${y + (k % 2 ? -5 : 5)}`);
        s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${a}" stroke-width="4" stroke-linejoin="round"/>`;
      }
      return s;
    }
    case 'star': {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 8 : 19;
        const t = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(`${(50 + r * Math.cos(t)).toFixed(2)},${(42 + r * Math.sin(t)).toFixed(2)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${a}" stroke-linejoin="round"/>`;
    }
    case 'rays': {
      let s = '';
      for (let i = 0; i < 12; i += 2) {
        const t0 = (i * Math.PI) / 6, t1 = ((i + 1) * Math.PI) / 6;
        const p = (t: number) => `${(50 + 60 * Math.cos(t)).toFixed(2)},${(42 + 60 * Math.sin(t)).toFixed(2)}`;
        s += `<polygon points="50,42 ${p(t0)} ${p(t1)}" fill="${a}"/>`;
      }
      return s;
    }
    case 'check': {
      let s = '';
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2 === 0) s += `<rect x="${8 + i * 12}" y="${0 + j * 12}" width="12" height="12" fill="${a}"/>`;
      return s;
    }
  }
}

function svg(b: BatDef): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><g transform="translate(68 18) rotate(0) scale(3.75)">`
    + `<rect x="41" y="68" width="18" height="47" rx="6" fill="${b.handle}" stroke="#1d2140" stroke-opacity=".4" stroke-width="1.8"/>`
    + `<rect x="45" y="78" width="3" height="31" rx="2" fill="#ffffff" opacity=".22"/>`
    + `<circle cx="50" cy="42" r="38" fill="${b.edge}" stroke="#1d2140" stroke-width="2.2"/>`
    + `<circle cx="50" cy="42" r="34" fill="${b.face}" />`
    + `<defs><clipPath id="clip-${b.id}"><circle cx="50" cy="42" r="34"/></clipPath></defs>`
    + `<g clip-path="url(#clip-${b.id})">${pattern(b)}</g>`
    + `<path d="M 25 25 Q 43 9 65 17" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="3" stroke-linecap="round"/></g></svg>\n`;
}

const force = process.argv.includes('--force');
let n = 0;
for (const b of BATS) {
  if (PACKAGE_BATS.includes(b.id)) continue;
  const file = join(dir, `bat-${b.id}.svg`);
  if (existsSync(file) && !force) continue;
  writeFileSync(file, svg(b));
  n++;
}
console.log(`Wrote ${n} bat SVG(s).`);
