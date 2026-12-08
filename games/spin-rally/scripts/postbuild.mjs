// After vite build: scan dist for anything DareHop's checks refuse, then make dist-test (same build, no SDK line).
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
walk('dist');
const bad = [];
const ALLOW = [/^https?:\/\/www\.w3\.org\//];
for (const f of files.filter((p) => /\.(html?|m?js|css|json|svg|txt|xml)$/i.test(p))) {
  const t = readFileSync(f, 'utf8');
  for (const m of t.matchAll(/\bhttps?:\/\/[^\s"'`)<>\\]+/g)) if (!ALLOW.some((a) => a.test(m[0]))) bad.push(`${f}: URL ${m[0]}`);
  if (/document\s*\.\s*cookie/.test(t)) bad.push(`${f}: document.cookie`);
  if (/\bwindow\s*\.\s*(top|parent|opener)\b/.test(t)) bad.push(`${f}: window.top/parent/opener`);
  if (/\beval\s*\(/.test(t)) bad.push(`${f}: eval(`);
  if (/\bnew\s+Function\s*\(/.test(t)) bad.push(`${f}: new Function(`);
}
const html = readFileSync('dist/index.html', 'utf8');
if (!html.includes('<script src="/__darehop/sdk.js"></script>')) bad.push('dist/index.html: SDK script tag missing');
if (bad.length) { console.error('postbuild: blocked\n' + bad.join('\n')); process.exit(1); }
const total = files.reduce((s, f) => s + statSync(f).size, 0);
console.log(`postbuild: ${files.length} files, ${(total / 1024 / 1024).toFixed(2)} MB, no outside URLs or forbidden code`);
rmSync('dist-test', { recursive: true, force: true });
cpSync('dist', 'dist-test', { recursive: true });
writeFileSync('dist-test/index.html', html.replace(/\s*<script src="\/__darehop\/sdk.js"><\/script>/, '').replace(/ crossorigin/g, ''));
console.log('postbuild: dist-test/ written (playable test link build, no SDK line)');
