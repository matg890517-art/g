// package.mjs: zips dist/ into release/2048-<version>-darehop.zip (index.html at the zip root).
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const files = {};
// Zip entry names always use "/" (Windows gives "\", which DareHop's structure check rejects).
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : (files[relative("dist", p).split("\\").join("/")] = readFileSync(p)); } };
walk("dist");
mkdirSync("release", { recursive: true });
const out = `release/2048-${pkg.version}-darehop.zip`;
writeFileSync(out, zipSync(files, { level: 9 }));
console.log(out, Object.keys(files).length, "files");
