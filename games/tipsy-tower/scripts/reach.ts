/*
 * reach.ts — shows which cells the tower can reach (any bridge state):  npx tsx scripts/reach.ts <id>
 * Uppercase = reachable standing, lowercase "x" = covered lying only, map char = never reached.
 */
import { LEVELS } from "../src/core/levels";
import { move, movesFrom, pieceCells, startState, stateKey } from "../src/core/rules";

const id = Number(process.argv[2]);
const l = LEVELS.find((v) => v.id === id)!;
const stand = new Set<number>(), lie = new Set<number>();
const seen = new Set<string>();
let q = [startState(l)];
seen.add(stateKey(q[0]));
while (q.length) {
  const nq = [];
  for (const s of q) {
    for (const [x, y] of pieceCells(s.p)) (s.p.t === "block" && s.p.o === "S" ? stand : lie).add(y * l.w + x);
    for (const m of movesFrom(s)) {
      const r = move(l, s, m);
      if (!r || r.outcome !== "ok") continue;
      const k = stateKey(r.state);
      if (!seen.has(k)) { seen.add(k); nq.push(r.state); }
    }
  }
  q = nq;
}
const map = (globalThis as any).process ? (await import("../src/core/levels")).LEVEL_TEXTS.find((t) => t.id === id)!.map : [];
for (let y = 0; y < l.h; y++) {
  let row = "";
  for (let x = 0; x < l.w; x++) {
    const i = y * l.w + x, ch = map[y][x] ?? ".";
    row += stand.has(i) ? "S" : lie.has(i) ? "x" : ch;
  }
  console.log(row);
}
console.log(`${seen.size} states`);
