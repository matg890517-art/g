// After `vite build`: make the build DareHop-safe and make the playable test build.
//  - dist/__darehop is removed (DareHop serves /__darehop/sdk.js itself; the copy is only for npm run dev)
//  - Phaser fixes: window.top → window, no phaser.io URL, no `new Function`
//  - fails if any http(s) URL to another site, document.cookie or window.parent/opener is left
//  - dist-test/: same build without the SDK line (the game uses its local fallback) for the test link
import { readdirSync, readFileSync, writeFileSync, rmSync, statSync, cpSync, existsSync } from "node:fs";
import { join } from "node:path";

const dist = "dist";
rmSync(join(dist, "__darehop"), { recursive: true, force: true });
if (existsSync("art/cover.png")) cpSync("art/cover.png", join(dist, "cover.png"));

// Vite turns the SDK path relative (base "./"); DareHop serves it at the absolute path.
const indexPath = join(dist, "index.html");
writeFileSync(indexPath, readFileSync(indexPath, "utf8").replace(/src="\.\/__darehop\/sdk\.js"/, 'src="/__darehop/sdk.js"'));
if (!/<script src="\/__darehop\/sdk\.js"><\/script>/.test(readFileSync(indexPath, "utf8"))) { console.error("index.html must load /__darehop/sdk.js"); process.exit(1); }

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const allow = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];
let problems = [];
for (const f of walk(dist)) {
  if (!/\.(html?|m?js|css|json|svg|txt|xml)$/i.test(f)) continue;
  let s = readFileSync(f, "utf8");
  const before = s;
  s = s.replace(/window\.top/g, "window");
  s = s.replace(/https?:\/\/phaser\.io[^\s"'`)]*/g, "");
  s = s.replace(/new Function\(/g, "(function(){throw new Error('no eval')})(");
  if (s !== before) writeFileSync(f, s);
  for (const m of s.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) if (!allow.some((r) => r.test(m[0]))) problems.push(`${f}: ${m[0].slice(0, 80)}`);
  if (/document\s*\.\s*cookie/.test(s)) problems.push(`${f}: document.cookie`);
  if (/window\s*\.\s*(parent|opener)\b/.test(s)) problems.push(`${f}: window.parent/opener`);
}
if (problems.length) { console.error("Build check problems:\n" + problems.join("\n")); process.exit(1); }

rmSync("dist-test", { recursive: true, force: true });
cpSync(dist, "dist-test", { recursive: true });
const html = join("dist-test", "index.html");
writeFileSync(html, readFileSync(html, "utf8").replace(/\s*<script src="\/__darehop\/sdk\.js"><\/script>/, ""));
const files = walk(dist);
const bytes = files.reduce((a, f) => a + statSync(f).size, 0);
console.log(`postbuild ok: ${files.length} files, ${(bytes / 1048576).toFixed(2)} MB; dist-test/ made without the SDK line`);
