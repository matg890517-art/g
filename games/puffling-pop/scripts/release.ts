/**
 * npm run release — after `vite build`:
 *  1. Phaser fixes in dist (window.top → window, outside URLs removed, new Function dropped).
 *  2. Scan dist for http(s):// left over.
 *  3. Zip dist as release/puffling-pop-<v>-darehop.zip and run DareHop's 6 build checks on it.
 *  4. Make the playable test link build (same build without the SDK line) and its zip.
 *  5. Zip the source.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync, strToU8 } from "fflate";
import { runBuildChecks } from "./darehop/checks";
import { VERSION } from "../src/version";
import { STORE } from "./store-page";

// fileURLToPath, not URL.pathname: on Windows .pathname is "/D:/…%20…" and breaks every path below.
const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const out = join(root, "release");
mkdirSync(out, { recursive: true });

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// 1. Phaser fixes.
let fixes = 0;
for (const f of walk(dist).filter((f) => /\.(js|html|css)$/.test(f))) {
  let s = readFileSync(f, "utf8");
  const before = s;
  s = s.replace(/window\.top/g, "window");
  s = s.replace(/https?:\/\/(?!www\.w3\.org\/)[^\s"'`)<>]+/g, "");
  s = s.replace(/new Function\(/g, "(function(){throw new Error('no new Function')})(");
  if (s !== before) { fixes++; writeFileSync(f, s); }
}
console.log(`Phaser fixes applied to ${fixes} file(s)`);

// 2. Scan.
const left = walk(dist).filter((f) => /\.(js|html|css|json|svg)$/.test(f)).flatMap((f) => {
  const m = readFileSync(f, "utf8").match(/https?:\/\/[^\s"'`)<>]+/g) ?? [];
  return m.filter((u) => !u.startsWith("http://www.w3.org/")).map((u) => `${relative(dist, f)}: ${u}`);
});
if (left.length) { console.error("Outside URLs left in dist:\n" + left.join("\n")); process.exit(1); }

/** Zip entry names always use "/" (on Windows path.relative gives "\", which DareHop rejects). */
function rel(from: string, f: string): string {
  return relative(from, f).split("\\").join("/");
}

function zipDir(dir: string, prefix = ""): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  for (const f of walk(dir)) files[prefix + rel(dir, f)] = readFileSync(f);
  return zipSync(files, { level: 9 });
}

// 3. DareHop zip + checks.
const name = `puffling-pop-${VERSION}`;
const dhZip = zipDir(dist);
writeFileSync(join(out, `${name}-darehop.zip`), dhZip);
const res = runBuildChecks(dhZip, {
  title: STORE.title, short_description: STORE.shortDescription, category: STORE.category.toLowerCase(),
  devices: STORE.devices.map((d) => d.toLowerCase()), languages: [...STORE.languages], sdk_version: STORE.sdkVersion,
});
for (const r of res.results) console.log(`  ${r.status.toUpperCase().padEnd(4)} ${r.key.padEnd(9)} ${r.summary}${r.details.length ? "\n        " + r.details.map((d) => `${d.file ?? ""}${d.line ? ":" + d.line : ""} ${d.text}`).join("\n        ") : ""}`);
const passed = res.results.filter((r) => r.status === "pass").length;
console.log(`DareHop checks: ${passed}/6 pass${res.passed ? "" : " — FAILED"}`);
if (!res.passed) process.exit(1);

// 4. Test link build: no SDK line, so it runs anywhere with the local fallback.
const tl = join(root, "dist-testlink");
rmSync(tl, { recursive: true, force: true });
cpSync(dist, tl, { recursive: true });
const idx = join(tl, "index.html");
writeFileSync(idx, readFileSync(idx, "utf8").replace(/\s*<script src="\/__darehop\/sdk\.js"><\/script>/, ""));
writeFileSync(join(out, `${name}-testlink.zip`), zipDir(tl));

// 5. Source zip.
const skip = /^(node_modules|dist|dist-pages|dist-testlink|dist-artifact|release)(\/|$)|\.DS_Store$/;
const src: Record<string, Uint8Array> = {};
// Skip node_modules and builds before walking into them (they are large, and full of links on pnpm).
for (const top of readdirSync(root).filter((t) => !skip.test(t))) {
  const p = join(root, top);
  for (const f of statSync(p).isDirectory() ? walk(p) : [p]) {
    const r = rel(root, f);
    if (!skip.test(r)) src[`puffling-pop/${r}`] = readFileSync(f);
  }
}
writeFileSync(join(out, `${name}-source.zip`), zipSync(src, { level: 9 }));
const kb = (f: string) => Math.round(statSync(join(out, f)).size / 1024);
console.log(`release/: ${name}-darehop.zip (${kb(`${name}-darehop.zip`)} KB), ${name}-testlink.zip, ${name}-source.zip (${kb(`${name}-source.zip`)} KB)`);
void strToU8; void existsSync;
