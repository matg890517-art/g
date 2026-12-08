// Runs DareHop's own build checks (copied from darehop-dev packages/modules/src/checks.ts) on a zip.
// Usage: node --experimental-strip-types tools/checks/run.ts release/<game>-x.y.z-darehop.zip
import { readFileSync } from "node:fs";
import { runBuildChecks } from "./checks.ts";

const file = process.argv[2];
const zip = new Uint8Array(readFileSync(file));
const out = runBuildChecks(zip, {
  title: "Voxel Volley",
  short_description: "Turn-based tank duels in a voxel world you can blow apart. Aim, fire, and dig your enemy out!",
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
