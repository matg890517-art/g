// After `vite build`: DareHop fixes, a scan, the playable test copy (no SDK line), and the zips.
// Usage: node tools/postbuild.mjs   (version from package.json)
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, rmSync, readdirSync, statSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("..", import.meta.url)); // works with spaces and drive letters (Windows)
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const dist = join(root, "dist");
const out = join(root, "release");
mkdirSync(out, { recursive: true });

// 1. DareHop serves the SDK itself: drop our dev copy.
rmSync(join(dist, "__darehop"), { recursive: true, force: true });

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

// 1b. Vite rewrites the SDK path to ./__darehop/sdk.js because of base "./"; DareHop needs it absolute.
{
  const ih = join(dist, "index.html");
  writeFileSync(ih, readFileSync(ih, "utf8").replace(/src="\.\/__darehop\/sdk\.js"/, 'src="/__darehop/sdk.js"'));
}

// 2. Phaser fixes in the bundle: window.top → window, outside URLs, new Function.
for (const f of walk(dist).filter((f) => /\.(m?js|html|css)$/.test(f))) {
  let s = readFileSync(f, "utf8");
  const before = s;
  s = s.replace(/window\.top\b/g, "window").replace(/window\.parent\b/g, "window").replace(/window\.opener\b/g, "null");
  s = s.replace(/https?:\/\/(?!www\.w3\.org\/)[^\s"'`)<>\\]+/g, "");
  s = s.replace(/\bnew\s+Function\s*\(/g, "(function(){throw new Error('no dynamic code')})(");
  if (s !== before) {
    writeFileSync(f, s);
    console.log("patched", relative(dist, f));
  }
}

// 3. Cover image at the zip root (optional; DareHop uses it when the form has none).
for (const f of ["cover.jpg", "cover.png"]) {
  const cover = join(root, "store", f);
  if (existsSync(cover)) {
    cpSync(cover, join(dist, f));
    break;
  }
}

// 4. Zip for DareHop: index.html at the root.
const zipDir = (dir) => {
  const files = {};
  for (const f of walk(dir)) files[relative(dir, f).split("\\").join("/")] = readFileSync(f);
  return zipSync(files, { level: 9 });
};
const name = `${pkg.name}-${pkg.version}-darehop.zip`;
writeFileSync(join(out, name), zipDir(dist));
console.log("wrote release/" + name);

// 5. Playable test link: same build without the SDK line (runs anywhere, saves in the browser).
const test = join(root, "dist-test");
rmSync(test, { recursive: true, force: true });
cpSync(dist, test, { recursive: true });
const ih = join(test, "index.html");
writeFileSync(ih, readFileSync(ih, "utf8").replace(/\s*<script src="\/__darehop\/sdk\.js"><\/script>/, ""));
writeFileSync(join(out, `${pkg.name}-${pkg.version}-test.zip`), zipDir(test));
console.log(`wrote release/${pkg.name}-${pkg.version}-test.zip`);
