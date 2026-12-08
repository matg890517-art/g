/** Zips dist/ into release/mallow-meadow-<version>-darehop.zip with index.html at the root. */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = {};
for (const f of walk("dist")) files[relative("dist", f).split("\\").join("/")] = [new Uint8Array(readFileSync(f)), { level: /\.(webp|png|woff2)$/.test(f) ? 0 : 9 }];
if (!files["index.html"]) throw new Error("dist/index.html missing");
mkdirSync("release", { recursive: true });
const out = `release/mallow-meadow-${pkg.version}-darehop.zip`;
writeFileSync(out, zipSync(files));
console.log(`${out}: ${Object.keys(files).length} files`);
