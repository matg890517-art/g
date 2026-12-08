import { readFileSync } from 'node:fs';
import { runBuildChecks } from './darehop/checks';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const tag = process.env.SB_TAG ? `-${process.env.SB_TAG}` : "";
const zipPath = process.argv[2] ?? `release/stretchbug-${pkg.version}${tag}-darehop.zip`;
const out = runBuildChecks(new Uint8Array(readFileSync(zipPath)), {
  title: 'Stretchbug',
  short_description: 'Slide the bug in a straight line until it stops. Fill every floor cell to win 100 garden puzzles.',
  category: 'puzzle',
  devices: ['desktop', 'mobile', 'tablet'],
  languages: ['en'],
  sdk_version: '1.0',
});
for (const r of out.results) {
  console.log(`${r.status.toUpperCase().padEnd(4)} ${r.key.padEnd(9)} ${r.summary}`);
  for (const d of r.details) console.log(`       ${d.file ?? ''}${d.line ? `:${d.line}` : ''} ${d.text}`);
}
console.log(`\n${out.results.filter((r) => r.status === 'pass').length}/6 passed · ${out.fileCount} files · ${(out.unpackedSize / 1024 / 1024).toFixed(1)} MB unpacked · cover: ${out.coverPath ?? 'none'} · SDK ${out.sdkVersion}`);
process.exit(out.passed ? 0 : 1);
