// Makes release/<name>-<version>-darehop.zip (index.html at the root), the test-link zip and the source zip.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const out = "release";
mkdirSync(out, { recursive: true });
const walk = (d, skip = () => false) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    if (skip(p)) return [];
    return statSync(p).isDirectory() ? walk(p, skip) : [p];
  });
const zipDir = (dir, file, prefix = "", skip) => {
  const entries = {};
  for (const f of walk(dir, skip)) entries[prefix + relative(dir, f).split("\\").join("/")] = readFileSync(f);
  writeFileSync(join(out, file), zipSync(entries, { level: 9 }));
  console.log(`${out}/${file} · ${Object.keys(entries).length} files`);
};
zipDir("dist", `${pkg.name}-${pkg.version}-darehop.zip`);
zipDir("dist-test", `${pkg.name}-${pkg.version}-test-link.zip`);
const skipSrc = (p) => /(^|\/)(node_modules|dist|dist-test|release|\.git|test-results|shots)(\/|$)/.test(p);
zipDir(".", `${pkg.name}-${pkg.version}-source.zip`, `${pkg.name}/`, skipSrc);
