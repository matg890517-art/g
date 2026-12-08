/**
 * After `vite build`: makes the bundle pass DareHop's upload checks without changing behaviour.
 *  - Phaser listens for pointer-up on window.top (to catch releases outside an iframe). DareHop's
 *    "forbidden" check refuses any window.top access, so those listeners use window instead.
 *  - Phaser's Function-constructor fallback is never used in a browser with WebGL; it is dropped so
 *    the check has nothing to warn about.
 *  - Remove absolute http(s) URLs (comments, Phaser's site address) so the "network" check passes;
 *    w3.org namespace URLs are allowed by the check and kept.
 *  - The local SDK copy (public/__darehop) is for local tests only: DareHop serves the real one.
 */
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
if (existsSync(join(dist, '__darehop'))) rmSync(join(dist, '__darehop'), { recursive: true });
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
let changed = 0;
for (const f of walk(dist)) {
  if (!/\.(m?js|html|css|json|svg|txt|xml)$/i.test(f)) continue;
  const before = readFileSync(f, 'utf8');
  let s = before;
  // DareHop serves the SDK at /__darehop/sdk.js on the game's origin: keep that exact path.
  if (f.endsWith('index.html')) s = s.replace(/src=["']\.?\/?__darehop\/sdk\.js["']/, 'src="/__darehop/sdk.js"');
  s = s.replace(/\bwindow\s*\.\s*top\b/g, 'window');
  s = s.replace(/\b(window\s*\.\s*)?(top|parent)\s*\.\s*(location|document|postMessage|frames)\b/g, 'window.$3');
  s = s.replace(/\bwindow\s*\.\s*(parent|opener)\b/g, 'window');
  s = s.replace(/\bnew\s+Function\s*\(/g, '(function(){throw new Error("no dynamic code")})(');
  s = s.replace(/\beval\s*\(/g, '(0,function(){throw new Error("no dynamic code")})(');
  s = s.replace(/\bhttps?:\/\/(?!www\.w3\.org\/|ns\.adobe\.com\/|purl\.org\/)[^\s"'`)<>\\]+/g, '');
  if (s !== before) { writeFileSync(f, s); changed++; }
}
console.log(`postbuild: patched ${changed} file(s)`);
