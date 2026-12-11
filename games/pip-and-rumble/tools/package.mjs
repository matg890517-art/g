// Builds the DareHop upload zip from dist/ (run `pnpm build` first): leaves out dist/__darehop/
// (DareHop serves its own /__darehop/sdk.js), writes release/pip-and-rumble-<version>-darehop.zip.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";
import "./release-audit.mjs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative("dist", p).split("\\").join("/");
    if (rel === "__darehop" || rel.startsWith("__darehop/")) continue;
    if (statSync(p).isDirectory()) { walk(p); continue; }
    files[rel] = [new Uint8Array(readFileSync(p)), { level: 9 }];
  }
})("dist");
if (!files["index.html"]) throw new Error("dist/index.html missing: run pnpm build first");
mkdirSync("release", { recursive: true });
const out = `release/pip-and-rumble-${pkg.version}-darehop.zip`;
const zip = zipSync(files);
writeFileSync(out, zip);
console.log(`${out}: ${Object.keys(files).length} files, ${(zip.length / 1048576).toFixed(2)} MB zipped`);
