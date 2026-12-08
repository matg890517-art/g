// Makes release/inkfist-<version>-darehop.zip (index.html at the root) from dist/.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
mkdirSync("release", { recursive: true });

function walk(dir, base = dir, out = {}) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, base, out);
    else out[relative(base, p).replaceAll("\\", "/")] = new Uint8Array(readFileSync(p));
  }
  return out;
}

const game = walk("dist");
const name = `release/inkfist-${version}-darehop.zip`;
writeFileSync(name, zipSync(game, { level: 9 }));
console.log(`${name} (${Object.keys(game).length} files)`);
