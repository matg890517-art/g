// Checks a build folder holds only player files and no test or development entries.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2] ?? "dist";
const files = [];
(function walk(dir = "") {
  for (const item of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = (dir ? dir + "/" : "") + item.name;
    if (item.isDirectory()) walk(path); else files.push(path);
  }
})();
const allowed = /^(?:index\.html|cover\.png|assets\/[\w.-]+\.(?:js|css|png|webp|woff2?))$/;
for (const f of files) assert.match(f, allowed, `Unexpected player file: ${f}`);
assert.ok(files.includes("index.html") && files.some((f) => f.endsWith(".js")), "index.html and a script are needed");
const html = readFileSync(join(root, "index.html"), "utf8");
// the DareHop build loads the host SDK; the test-site build (dist-pages) runs without it
if (root === "dist") assert.match(html, /<script src="\/__darehop\/sdk\.js"><\/script>/, "index.html must load /__darehop/sdk.js");
else assert.doesNotMatch(html, /__darehop\/sdk/, "the test-site build must not load the DareHop SDK");
assert.match(html, /id="stage"/);
const js = files.filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(root, f), "utf8")).join("");
assert.ok(js.includes("Twin-Key Courtyard"), "chapter 1 level data missing");
assert.ok(js.includes("Trapdoor Maze") && js.includes("The Lost Treasure"), "chapter 4 level data missing");
const pngs = files.filter((f) => f.endsWith(".png") && f !== "cover.png");
assert.ok(pngs.length >= 10, `expected the 10 sprites, found ${pngs.length}`);
console.log(`Player audit passed for ${root}: ${files.length} files, ${pngs.length} sprites.`);
