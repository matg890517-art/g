// After `vite build`: fail on anything DareHop's checks would block, and make the playable test
// link build (dist-test: the same files without the SDK line, so it runs with the local fallback).
import { readdirSync, readFileSync, statSync, writeFileSync, rmSync, cpSync } from "node:fs";
import { join } from "node:path";

const DIST = "dist";
const bad = [];
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(DIST);
for (const f of files) {
  if (!/\.(html?|m?js|css|json|svg|txt|xml)$/i.test(f)) continue;
  const t = readFileSync(f, "utf8");
  for (const m of t.matchAll(/https?:\/\/[^\s"'`)<>]+/g)) {
    if (/^https?:\/\/(www\.w3\.org|ns\.adobe\.com|purl\.org)\//.test(m[0])) continue;
    bad.push(`${f}: URL ${m[0].slice(0, 80)}`);
  }
  if (/document\s*\.\s*cookie/.test(t)) bad.push(`${f}: document.cookie`);
  if (/\bwindow\s*\.\s*(top|parent|opener)\b/.test(t)) bad.push(`${f}: window.top/parent/opener`);
  if (/\beval\s*\(/.test(t)) bad.push(`${f}: eval(`);
  if (/\bnew\s+Function\s*\(/.test(t)) bad.push(`${f}: new Function(`);
}
const html = readFileSync(join(DIST, "index.html"), "utf8");
if (!/<script[^>]+src=["']\/__darehop\/sdk\.js["']/.test(html)) bad.push("index.html does not load /__darehop/sdk.js");
if (bad.length) {
  console.error("postbuild: blocked\n" + bad.join("\n"));
  process.exit(1);
}
const size = files.reduce((a, f) => a + statSync(f).size, 0);
console.log(`postbuild: ok · ${files.length} files · ${(size / 1024 / 1024).toFixed(2)} MB`);

rmSync("dist-test", { recursive: true, force: true });
cpSync(DIST, "dist-test", { recursive: true });
writeFileSync("dist-test/index.html", html.replace(/\s*<script[^>]+src=["']\/__darehop\/sdk\.js["'][^>]*><\/script>/, ""));
console.log("postbuild: dist-test/ (playable test link, no SDK line)");
