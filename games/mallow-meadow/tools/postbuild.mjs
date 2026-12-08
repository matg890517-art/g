/**
 * After `vite build`: removes the one outside address Phaser's bundle carries (its console banner
 * link), drops the dev-only SDK copy if present, and verifies no http(s) address is left in text files.
 */
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIST = process.argv[2] ?? "dist";
const ALLOW = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
// The DareHop upload must not ship its own SDK; the pages build (dist-pages) must, for the test portal.
if (DIST !== "dist-pages") rmSync(join(DIST, "__darehop"), { recursive: true, force: true });
let left = 0;
for (const f of walk(DIST)) {
  if (!/\.(html?|m?js|css|json|svg|txt|xml)$/i.test(f)) continue;
  let t = readFileSync(f, "utf8");
  const before = t;
  t = t.replace(/https:\/\/phaser\.io\/?/g, "phaser.io");
  if (t !== before) writeFileSync(f, t);
  for (const m of t.matchAll(/\bhttps?:\/\/[^\s"'`)<>\\]+/g)) if (!ALLOW.some((a) => a.test(m[0]))) { console.error(`outside address in ${f}: ${m[0]}`); left++; }
}
if (left) process.exit(1);
console.log("postbuild: no outside addresses");
