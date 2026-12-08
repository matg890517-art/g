#!/usr/bin/env node
/*
 * release.mjs — after `vite build`, makes the three hand-over zips in release/ and runs the checks:
 *   <slug>-<version>-darehop.zip   the build for DareHop (index.html at the root)
 *   <slug>-<version>-testlink.zip  the same build without the SDK line (playable anywhere, local saves)
 *   <slug>-<version>-source.zip    the source without node_modules, dist and release
 * `npm run release` = build + npm test + this script. Fails if the 6 checks don't pass.
 */
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";
import { runChecks, formProblems } from "./check-build.mjs";

const root = process.cwd();
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const manifest = JSON.parse(readFileSync("darehop.json", "utf8"));
const slug = manifest.slug ?? pkg.name;
const ver = pkg.version;
mkdirSync("release", { recursive: true });

function walk(dir, skip = () => false, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const rel = relative(root, p).split("\\").join("/");
    if (skip(rel, n)) continue;
    if (statSync(p).isDirectory()) walk(p, skip, out); else out.push(p);
  }
  return out;
}
const zipOf = (files, base, edit = (_r, b) => b) => {
  const o = {};
  for (const f of files) { const r = relative(base, f).split("\\").join("/"); o[r] = [edit(r, new Uint8Array(readFileSync(f))), { level: 9 }]; }
  return zipSync(o);
};

const distFiles = walk(join(root, "dist"));
const dh = zipOf(distFiles, join(root, "dist"));
const dhName = `release/${slug}-${ver}-darehop.zip`;
writeFileSync(dhName, dh);

const enc = new TextEncoder(), dec = new TextDecoder();
const test = zipOf(distFiles, join(root, "dist"), (r, b) =>
  r === "index.html" ? enc.encode(dec.decode(b).replace(/\s*<script[^>]+src=["']\/__darehop\/sdk(?:-v\d+)?\.js["'][^>]*><\/script>/i, "")) : b);
writeFileSync(`release/${slug}-${ver}-testlink.zip`, test);

const SKIP_DIRS = new Set(["node_modules", "dist", "release", ".git", ".vite", "test-results"]);
const src = zipOf(walk(root, (rel, n) => SKIP_DIRS.has(n) || n === ".DS_Store"), root);
writeFileSync(`release/${slug}-${ver}-source.zip`, src);

const res = runChecks(dh, manifest);
for (const r of res) {
  console.log(`${r.status.toUpperCase().padEnd(4)}  ${r.key.padEnd(10)} ${r.summary}`);
  for (const d of r.details) console.log(`        ${d.file ?? ""}${d.line ? ":" + d.line : ""} ${d.text ?? ""}`);
}
const passed = res.filter((r) => r.status !== "fail").length;
const form = formProblems(manifest);
console.log(`\n${passed}/6 DareHop checks passed · form ${form.length ? "has problems" : "OK"} · cover ${res.cover ?? "none"}`);
console.log(`release/: ${slug}-${ver}-darehop.zip (${(dh.length / 1024).toFixed(0)} KB), -testlink.zip, -source.zip (${(src.length / 1024).toFixed(0)} KB)`);
if (passed !== 6) process.exit(1);
