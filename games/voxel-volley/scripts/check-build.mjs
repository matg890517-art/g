import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "tools/checks/run.ts", `release/${pkg.name}-${pkg.version}-darehop.zip`], { stdio: "inherit" });
