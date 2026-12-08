// pnpm run balance  →  plays every mission 20 times with a human-like aim error and prints win rates.
// Sets the env vars in Node so it works the same on Windows, macOS and Linux. AIM_ERR (degrees) defaults to 11.
import { spawnSync } from "node:child_process";

const env = { ...process.env, BALANCE: "1", AIM_ERR: process.env.AIM_ERR ?? "11" };
const r = spawnSync("pnpm", ["exec", "vitest", "run", "tests/balance.test.ts"], { stdio: "inherit", env, shell: process.platform === "win32" });
process.exit(r.status ?? 1);
