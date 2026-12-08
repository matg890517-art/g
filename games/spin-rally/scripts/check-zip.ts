// Runs DareHop's own build checks (checks.ts, copied from darehop-dev) on the release zip.
// Usage: npm run check [path/to.zip]
import { readFileSync } from 'node:fs';
import { runBuildChecks } from './darehop-checks/checks';
import pkg from '../package.json' with { type: 'json' };

const zipPath = process.argv[2] ?? `release/spin-rally-${pkg.version}-darehop.zip`;
const out = runBuildChecks(new Uint8Array(readFileSync(zipPath)), {
  title: 'Spin Rally',
  short_description: 'One-finger 3D table tennis: swipe to smash, win the stars, beat the CPU!',
  category: 'sports',
  devices: ['desktop', 'mobile', 'tablet'],
  languages: ['en'],
  sdk_version: '1.0',
});
let passed = 0;
for (const r of out.results) {
  if (r.status !== 'fail') passed++;
  console.log(`${r.status.toUpperCase().padEnd(5)} ${r.key.padEnd(10)} ${r.summary}`);
  for (const d of r.details) console.log('      ', JSON.stringify(d));
}
console.log(`\n${zipPath}: ${passed}/${out.results.length} checks passed`);
if (!out.passed) process.exit(1);
