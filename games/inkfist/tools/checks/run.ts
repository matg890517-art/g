// Runs DareHop's own build checks (copied from darehop-dev packages/modules/src/checks.ts) on a zip.
// Usage: node --experimental-strip-types tools/checks/run.ts [release/inkfist-x.y.z-darehop.zip]
import { readFileSync } from "node:fs";
import { runBuildChecks } from "./checks.ts";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const file = process.argv[2] ?? `release/inkfist-${pkg.version}-darehop.zip`;
const out = runBuildChecks(new Uint8Array(readFileSync(file)), {
  title: "Inkfist",
  short_description: "Punch, kick and throw furniture through a paper-and-ink stickman brawl, then topple the Ink Warlord.",
  category: "action",
  devices: ["desktop", "mobile", "tablet"],
  languages: ["en"],
  sdk_version: "1.0",
});
let pass = 0;
for (const r of out.results) {
  if (r.status !== "fail") pass++;
  console.log(`${r.status.padEnd(4)}  ${r.key.padEnd(9)}  ${r.summary}`);
  for (const d of r.details.slice(0, 5)) console.log(`        ${d.file ?? ""}${d.line ? ":" + d.line : ""} ${d.text}`);
}
console.log(`\n${pass}/6 checks passed · ${out.fileCount} files · ${(out.unpackedSize / 1024 / 1024).toFixed(2)} MB · cover: ${out.coverPath ?? "none"}`);
process.exit(pass === 6 ? 0 : 1);
