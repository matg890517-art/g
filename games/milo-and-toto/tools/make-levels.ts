// Runs every room's bot, checks the solve replays to a win, and writes src/levels/levels.json.
//   pnpm levels          all rooms
//   pnpm levels 1-4      one room (prints the bot log on failure); the others keep their saved solve
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { SOURCES, type Source } from "./author";
import { runBot } from "./bot";
import { replay } from "../src/sim/tape";
import type { LevelDef } from "../src/sim/types";

const only = process.argv[2];
const out = "src/levels/levels.json";
const prev: LevelDef[] = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : [];

function build(src: Source): LevelDef {
  const { grid, ...rest } = src.level;
  return { ...rest, tiles: grid.rows(), solve: [] } as LevelDef;
}

let failed = 0;
const levels: LevelDef[] = [];
for (const src of SOURCES) {
  const lv = build(src);
  if (only && lv.id !== only) { const p = prev.find((x) => x.id === lv.id); levels.push(p ? { ...lv, solve: p.solve } : lv); continue; }
  const tries = src.tries ?? [0];
  let ok = false; let last = "";
  for (const k of tries) {
    const scripts = typeof src.bot === "function" ? src.bot(k) : src.bot;
    try {
      const r = runBot(lv, scripts);
      last = `status ${r.status} at frame ${r.frame}, gems ${r.stars} ${JSON.stringify(r.got)}` + (r.status !== "won" ? "\n" + r.log.slice(-10).join("\n") : "");
      if (r.status !== "won" || r.stars < src.minStars) continue;
      lv.solve = r.events;
      const re = replay(lv, lv.solve);
      const re8 = replay(lv, lv.solve, undefined, 8);
      if (re.status !== "won" || re8.status !== "won" || re.frame !== re8.frame) { last = "replay mismatch"; continue; }
      console.log(`${lv.id} ${lv.name.padEnd(16)} won in ${(r.frame / 60).toFixed(1)} s, ${r.stars}/3 gems, ${r.events.length} inputs` + (tries.length > 1 ? ` (k=${k})` : ""));
      ok = true; break;
    } catch (e) { last = String((e as Error).message); }
  }
  if (!ok) { failed++; console.log(`${lv.id} FAILED: ${last}`); }
  levels.push(lv);
}
writeFileSync(out, JSON.stringify(levels, null, 1).replace(/\[\n\s+(\d+),\n\s+(\d),\n\s+"(\w)",\n\s+(\d)\n\s+\]/g, "[$1,$2,\"$3\",$4]") + "\n");
console.log(failed ? `${failed} room(s) failed` : "all rooms solved");
process.exit(failed ? 1 : 0);
