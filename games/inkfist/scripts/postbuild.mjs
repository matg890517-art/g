// After the DareHop build: apply the Phaser fixes (again, belt and braces), drop the dev-only SDK copy
// (DareHop serves /__darehop/sdk.js itself) and keep the SDK script path absolute.
import { readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const dist = "dist";
rmSync(join(dist, "__darehop"), { recursive: true, force: true });

for (const f of readdirSync(join(dist, "assets"))) {
  if (!f.endsWith(".js")) continue;
  const p = join(dist, "assets", f);
  let s = readFileSync(p, "utf8");
  s = s.replace(/window\.top/g, "window");
  s = s.replace(/https?:\/\/phaser\.io\/?/g, "");
  s = s.replace(/new Function\("return this"\)\(\)/g, "globalThis");
  writeFileSync(p, s);
}

// vite makes public/ paths relative (base "./"); DareHop needs the SDK path absolute
let html = readFileSync(join(dist, "index.html"), "utf8").replace(/src="\.?\/?__darehop\/sdk\.js"/, 'src="/__darehop/sdk.js"');
writeFileSync(join(dist, "index.html"), html);
if (!html.includes('src="/__darehop/sdk.js"')) throw new Error("index.html lost the SDK script tag");

console.log("postbuild: Phaser fixes applied, SDK path absolute");
