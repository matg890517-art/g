/**
 * DareHop's six upload checks (structure, size, sdk, network, forbidden, manifest), run locally
 * on the release zip with the same rules as DareHop's checks.ts (packages/modules/src/checks.ts).
 * Usage: npm run checks [-- path/to.zip]   (default: the zip for the package.json version)
 */
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const zipPath = process.argv[2] ?? `release/zigzag-pilot-${pkg.version}-darehop.zip`;
const manifest = JSON.parse(readFileSync('darehop-manifest.json', 'utf8'));

const MAX_UNPACKED_BYTES = 50 * 1024 * 1024, MAX_FILES = 1500, SDK_VERSIONS = ['1.0'];
const TEXT_EXT = /\.(html?|m?js|css|json|svg|txt|xml)$/i;
const IGNORED = (p) => p.startsWith('__MACOSX/') || p.split('/').some((s) => s === '.DS_Store' || s === 'Thumbs.db');
const URL_ALLOW = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];
const SDK_RE = /<script[^>]+src=["']\/__darehop\/sdk(?:-v(\d+))?\.js["']/i;
const FORBIDDEN = [
  { re: /document\s*\.\s*cookie/g, label: 'document.cookie', level: 'fail' },
  { re: /\b(window\s*\.\s*)?(top|parent)\s*\.\s*(location|document|postMessage|frames)\b/g, label: 'access to the portal window', level: 'fail' },
  { re: /\bwindow\s*\.\s*(top|parent|opener)\b/g, label: 'window.top / parent / opener', level: 'fail' },
  { re: /\beval\s*\(/g, label: 'eval()', level: 'warn' },
  { re: /\bnew\s+Function\s*\(/g, label: 'new Function()', level: 'warn' },
];
const results = [];
const add = (key, status, summary, details = []) => results.push({ key, status, summary, details: details.slice(0, 25) });

const zip = new Uint8Array(readFileSync(zipPath));
let declared = 0, count = 0;
const unsafe = [];
const raw = unzipSync(zip, { filter: (f) => {
  if (f.name.endsWith('/') || IGNORED(f.name)) return false;
  declared += f.originalSize; count++;
  if (f.name.includes('..') || f.name.startsWith('/') || f.name.includes('\\')) { unsafe.push(f.name); return false; }
  return declared <= MAX_UNPACKED_BYTES && count <= MAX_FILES;
} });
const files = new Map(Object.entries(raw));
if (unsafe.length) add('structure', 'fail', 'Some paths try to leave the game folder', unsafe.map((f) => ({ file: f })));
else if (!files.has('index.html')) add('structure', 'fail', 'No index.html at the top of the zip');
else add('structure', 'pass', 'index.html at the root');
if (declared > MAX_UNPACKED_BYTES || count > MAX_FILES) add('size', 'fail', `${(declared / 1048576).toFixed(1)} MB in ${count} files`);
else add('size', 'pass', `${(declared / 1048576).toFixed(1)} MB in ${count} files (limit 50.0 MB, 1500 files)`);
const dec = new TextDecoder('utf-8', { fatal: false });
const texts = new Map();
for (const [n, b] of files) if (TEXT_EXT.test(n)) texts.set(n, dec.decode(b));
const sdk = SDK_RE.exec(texts.get('index.html') ?? '');
const sdkVersion = sdk ? (sdk[1] === undefined || sdk[1] === '1' ? '1.0' : `${sdk[1]}.0`) : null;
if (sdk && SDK_VERSIONS.includes(sdkVersion)) add('sdk', 'pass', 'DareHop SDK loaded from index.html');
else add('sdk', 'fail', 'index.html does not load the DareHop SDK');
const urls = [];
for (const [n, t] of texts) for (const m of t.matchAll(/\bhttps?:\/\/[^\s"'`)<>\\]+/g)) if (!URL_ALLOW.some((a) => a.test(m[0]))) urls.push({ file: n, text: m[0].slice(0, 120) });
add('network', urls.length ? 'fail' : 'pass', urls.length ? `${urls.length} outside addresses found` : 'No outside addresses', urls);
const bad = [];
let worst = 'pass';
for (const [n, t] of texts) {
  if (!/\.(m?js|html?)$/i.test(n)) continue;
  for (const f of FORBIDDEN) for (const m of t.matchAll(f.re)) { bad.push({ file: n, text: f.label }); worst = f.level === 'fail' ? 'fail' : worst === 'pass' ? 'warn' : worst; break; }
}
add('forbidden', worst, worst === 'pass' ? 'Nothing forbidden found' : 'Findings', bad);
const missing = ['title', 'short_description', 'category', 'devices', 'languages'].filter((k) => !manifest[k] || (Array.isArray(manifest[k]) && !manifest[k].length));
if (missing.length) add('manifest', 'fail', `Missing: ${missing.join(', ')}`);
else if (sdkVersion && manifest.sdk_version !== sdkVersion) add('manifest', 'fail', `Store page says SDK ${manifest.sdk_version}, the build loads SDK ${sdkVersion}`);
else add('manifest', 'pass', 'Store page fields are complete');

const passed = results.filter((r) => r.status !== 'fail').length;
for (const r of results) {
  console.log(`${r.status === 'pass' ? 'PASS' : r.status.toUpperCase()}  ${r.key.padEnd(9)} ${r.summary}`);
  for (const d of r.details) console.log(`        ${d.file ?? ''} ${d.text ?? ''}`);
}
console.log(`\n${zipPath}: ${passed}/6 checks passed${results.some((r) => r.status === 'warn') ? ' (with warnings)' : ''}`);
process.exit(passed === 6 ? 0 : 1);
