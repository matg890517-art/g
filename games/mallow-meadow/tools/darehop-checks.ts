/**
 * Runs DareHop's six automatic upload checks (the platform's own checks.ts) on the release zip.
 * Usage: npx tsx tools/darehop-checks.ts [zip]   (default: release/mallow-meadow-<version>-darehop.zip)
 * The store-page fields are the ones in README "DareHop New game form".
 */
import { readFileSync } from "node:fs";
import { runBuildChecks } from "./darehop-checks/checks";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const zipPath = process.argv[2] ?? `release/mallow-meadow-${version}-darehop.zip`;
const out = runBuildChecks(new Uint8Array(readFileSync(zipPath)), {
  title: "Mallow Meadow",
  short_description: "Match-3 in a magical greenhouse garden. Swap candy-flower pieces, make specials, and clear handcrafted puzzles.",
  category: "puzzle",
  devices: ["desktop", "mobile", "tablet"],
  languages: ["en"],
  sdk_version: "1.0",
});
let passed = 0;
for (const r of out.results) {
  if (r.status === "pass") passed++;
  console.log(`${r.status === "pass" ? "PASS" : r.status.toUpperCase()}  ${r.key.padEnd(10)} ${r.summary}`);
  for (const d of r.details) console.log(`        ${d.file ?? ""}${d.line ? `:${d.line}` : ""} ${d.text}`);
}
console.log(`\n${passed}/${out.results.length} checks passed · ${out.fileCount} files · ${(out.unpackedSize / 1024 / 1024).toFixed(1)} MB · cover: ${out.coverPath ?? "none"}`);
process.exit(passed === out.results.length ? 0 : 1);
