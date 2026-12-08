/**
 * Builds levels 31–120 from a library of hand-made board shapes and blocker patterns, then lets the
 * test bot set each move limit. Writes src/engine/levels-more.ts (data only; re-run to regenerate).
 *
 *   npx tsx tools/gen-levels.ts            (about 5–10 minutes)
 *
 * Difficulty rises with the level number: more colours, more and tougher goals, tighter move limits.
 * Every level is checked: goals reachable, the bot wins it in at least 7 of 12 runs.
 */
import { writeFileSync } from "node:fs";
import { Game } from "../src/engine/game";
import type { CollectKind, Color, LevelDef, ObjectiveDef } from "../src/engine/types";
import { Rng } from "../src/engine/rng";
import { playLevel } from "../tests/bot";
import { HANDCRAFTED } from "../src/engine/levels";

const FULL = ".........";
const rows = (n: number, r = FULL) => Array(n).fill(r) as string[];

/* ---------------------------------------------------------------- shapes */
const SHAPES: Record<string, string[]> = {
  full: rows(10),
  cut: ["##.....##", "#.......#", ...rows(6), "#.......#", "##.....##"],
  narrow: rows(10, "#.......#"),
  tcut: ["#.......#", ...rows(8), "#.......#"],
  hourglass: [...rows(3), "#.......#", "##.....##", "##.....##", "#.......#", ...rows(3)],
  diamond: ["###...###", "##.....##", "#.......#", ...rows(4), "#.......#", "##.....##", "###...###"],
  heart: [".##...##.", ...rows(5), "#.......#", "##.....##", "###...###", "####.####"],
  split: ["....#....", "....#....", "....#....", ...rows(7)],
  pillars: [...rows(3), "..#...#..", "..#...#..", "..#...#..", ...rows(4)],
  wings: ["##.....##", "##.....##", ...rows(6), "##.....##", "##.....##"],
  arch: [...rows(7), "...#.#...", "..##.##..", "..##.##.."],
};

/* ------------------------------------------------------- blocker patterns */
type Pattern = (g: string[][]) => void;
const set = (g: string[][], r: number, c: number, ch: string) => { if (g[r]?.[c] === ".") g[r][c] = ch; };
const P = {
  band: (ch: string, rs: number[]): Pattern => (g) => rs.forEach((r) => { for (let c = 0; c < 9; c++) set(g, r, c, ch); }),
  sides: (ch: string, rs: number[], cs = [0, 1, 7, 8]): Pattern => (g) => rs.forEach((r) => cs.forEach((c) => set(g, r, c, ch))),
  block: (ch: string, r0: number, c0: number, h: number, w: number): Pattern => (g) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) set(g, r, c, ch); },
  frame: (ch: string, r0: number, r1: number, c0: number, c1: number): Pattern => (g) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r === r0 || r === r1 || c === c0 || c === c1) set(g, r, c, ch);
  },
  checker: (ch: string, rs: number[], odd = 0): Pattern => (g) => rs.forEach((r) => { for (let c = 0; c < 9; c++) if ((r + c) % 2 === odd) set(g, r, c, ch); }),
  pyramid: (ch: string): Pattern => (g) => { P.sides(ch, [7], [0, 8])(g); P.sides(ch, [8], [0, 1, 7, 8])(g); P.sides(ch, [9], [0, 1, 2, 6, 7, 8])(g); },
  vee: (ch: string, top: number): Pattern => (g) => { for (let i = 0; i < 4; i++) { set(g, top + i, i, ch); set(g, top + i, 8 - i, ch); } },
  cross: (ch: string, r: number): Pattern => (g) => { for (let c = 2; c <= 6; c++) set(g, r, c, ch); for (let rr = r - 2; rr <= r + 2; rr++) set(g, rr, 4, ch); },
  dots: (ch: string, spots: [number, number][]): Pattern => (g) => spots.forEach(([r, c]) => set(g, r, c, ch)),
};

const COUNT_CH: Record<string, string> = { biscuit: "Bb", marshmallow: "M", chocolate: "C", donut: "D", licorice: "L" };
const CH_OF: Record<string, string> = { biscuit: "B", marshmallow: "M", chocolate: "C", donut: "D", licorice: "L" };

/* -------------------------------------------------------------- templates */
type Blk = "biscuit" | "marshmallow" | "chocolate" | "donut" | "licorice";
interface Tpl { shape: string[]; blockers: [Blk, Pattern][]; colorGoals: number; collect?: CollectKind; collectN?: number }

/** Ten recipes; each level picks one by number and varies shape and pattern placement. */
function template(n: number, rng: Rng, d: number): Tpl {
  const pick = <T,>(a: T[]) => a[rng.int(a.length)];
  // Small random shifts so levels built from the same recipe never share a board.
  const o = rng.int(3) - 1, o2 = rng.int(2);
  const lowRows = [6 + o2, 7 + o2];
  switch (n % 10) {
    case 0: return { shape: pick([SHAPES.full, SHAPES.cut, SHAPES.tcut]), blockers: [["biscuit", P.pyramid("B")], ["licorice", P.checker("L", [4 + o], o2)]], colorGoals: 0 };
    case 1: return { shape: pick([SHAPES.diamond, SHAPES.heart, SHAPES.cut]), blockers: [], colorGoals: d > 0.5 ? 3 : 2 };
    case 2: return { shape: pick([SHAPES.full, SHAPES.wings, SHAPES.tcut]), blockers: [["marshmallow", pick([P.frame("M", 3 + o, 7 + o, 1 + o2, 7 - o2), P.vee("M", 4 + o), P.checker("M", [5 + o, 7 + o], o2)])]], colorGoals: 1 };
    case 3: return { shape: pick([SHAPES.full, SHAPES.cut, SHAPES.pillars]), blockers: [["chocolate", pick([P.block("C", 4 + o, 3 + o, 3, 3), P.frame("C", 3 + o, 6 + o, 2, 6), P.sides("C", [4 + o, 5 + o, 6 + o])])]], colorGoals: d > 0.4 ? 1 : 0 };
    case 4: return { shape: pick([SHAPES.full, SHAPES.tcut]), blockers: [["licorice", pick([P.band("L", [4 + o]), P.checker("L", [3 + o2, 5 + o2, 7 + o2]), P.cross("L", 5 + o)])]], colorGoals: 1 };
    case 5: return { shape: pick([SHAPES.full, SHAPES.cut, SHAPES.split]), blockers: [["biscuit", pick([P.band("B", [8 - o2]), P.pyramid("B"), P.checker("B", [8, 9], o2)])]], colorGoals: 1 };
    case 6: return { shape: pick([SHAPES.full, SHAPES.wings]), blockers: [["donut", P.dots("D", ([[3, 1], [3, 7], [5, 4], [7, 1], [7, 7], [5, 0], [5, 8]] as [number, number][]).map(([r, c]) => [r + o, c] as [number, number]).slice(0, 4 + Math.round(d * 3)))], ["marshmallow", P.sides("M", lowRows, [3, 5])]], colorGoals: 0 };
    case 7: return { shape: pick([SHAPES.full, SHAPES.tcut, SHAPES.cut]), blockers: [["marshmallow", P.sides("M", [5 + o, 6 + o], pick([[0, 8], [1, 7], [0, 1, 7, 8]]))]], colorGoals: 0, collect: pick(["drop", "bottle", "chick"] as CollectKind[]), collectN: 2 + Math.round(d * 2) };
    case 8: return { shape: pick([SHAPES.hourglass, SHAPES.narrow, SHAPES.arch]), blockers: [], colorGoals: 2 };
    default: return { shape: pick([SHAPES.full, SHAPES.cut]), blockers: [["chocolate", P.sides("C", [7 - o2, 8 - o2], pick([[0, 8], [0, 1, 7, 8]]))], ["donut", P.dots("D", [[4 + o, 2 + o2], [4 + o, 6 - o2]])], ["licorice", pick([P.band("L", [3 + o2]), P.checker("L", [3, 4], o2)])]], colorGoals: 0, collect: d > 0.5 ? pick(["drop", "bottle"] as CollectKind[]) : undefined, collectN: 2 };
  }
}

/** Symmetric notches or a centre hole, so levels sharing a recipe still get their own board outline. */
function carve(g: string[][], rng: Rng, collect: boolean) {
  const kind = rng.int(5);
  const a = 2 + rng.int(5);
  const cut = (r: number, c: number) => { if (g[r]?.[c] !== undefined && g[r][c] !== "#") g[r][c] = "#"; };
  if (kind === 1) { cut(a, 0); cut(a, 8); }
  if (kind === 2) { cut(a, 0); cut(a, 8); cut(a + 1, 0); cut(a + 1, 8); }
  if (kind === 3 && !collect) cut(a, 4);
  if (kind === 4) { cut(9, 0); cut(9, 8); cut(0, 0); cut(0, 8); }
}

const SEEN = new Set<string>(HANDCRAFTED.map((l) => l.layout.join("|")));

function makeLevel(id: number, salt = 0): LevelDef {
  const d = (id - 31) / 89; // 0..1 across levels 31–120
  const rng = new Rng(id * 7919 + 13 + salt * 104729);
  let t = template(id, rng, d);
  let g = t.shape.map((r) => r.split(""));
  for (let attempt = 0; attempt < 12; attempt++) {
    g = t.shape.map((r) => r.split(""));
    carve(g, rng, !!t.collect);
    for (const [, pat] of t.blockers) pat(g);
    if (!SEEN.has(g.map((r) => r.join("")).join("|"))) break;
    t = template(id, rng, d);
  }
  // (added to SEEN only once the level is accepted)
  const colors = d < 0.25 && id % 3 !== 0 ? 5 : 6;
  const objectives: ObjectiveDef[] = [];
  for (const [kind] of t.blockers) {
    const n = g.flat().filter((ch) => COUNT_CH[kind].includes(ch)).length;
    if (n > 0 && !objectives.some((o) => o.kind === "blocker" && o.blocker === kind)) objectives.push({ kind: "blocker", blocker: kind, count: n });
  }
  const used = new Set<number>();
  for (let i = 0; i < t.colorGoals; i++) {
    let c: number; do c = rng.int(colors); while (used.has(c)); used.add(c);
    objectives.push({ kind: "color", color: c as Color, count: Math.round((t.colorGoals === 1 ? 26 : 30) + d * 18) });
  }
  let spawn: LevelDef["spawn"];
  if (t.collect) {
    const ch = { drop: "d", bottle: "o", chick: "k" }[t.collect];
    g[0][2] = g[0][2] === "." ? ch : g[0][2];
    g[0][6] = g[0][6] === "." ? ch : g[0][6];
    const placed = g.flat().filter((x) => x === ch).length;
    const need = Math.max(placed, t.collectN ?? 2);
    objectives.unshift({ kind: "collect", item: t.collect, count: need });
    spawn = { item: t.collect, total: need };
  }
  if (!objectives.length) objectives.push({ kind: "color", color: 0, count: 30 });
  void CH_OF;
  return { id, moves: 99, colors, seed: id * 101 + 7, objectives: objectives.slice(0, 3), layout: g.map((r) => r.join("")), spawn };
}

/* ----------------------------------------------------------------- tuning */
function movesUsed(L: LevelDef, runs: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < runs; i++) {
    const g = new Game({ ...L, seed: L.seed + i * 7919 });
    g.movesLeft = 120;
    const left = playLevel(g, i + 1);
    out.push(left < 0 ? 999 : 120 - left);
  }
  return out.sort((a, b) => a - b);
}

/** Bot-tunes the move limit. Returns null when the board is too hard to be fair (re-rolled then). */
function tune(L0: LevelDef): LevelDef | null {
  const id = L0.id, d = (id - 31) / 89;
  const used = movesUsed(L0, 8);
  const p70 = used[Math.floor(used.length * 0.7)];
  if (p70 > 55) return null;
  let moves = Math.max(18, Math.min(45, Math.ceil(p70 * (1.35 - 0.2 * d))));
  for (let tries = 0; tries < 8; tries++) {
    let testWins = 0, otherWins = 0;
    // Same start boards as the unit test (seed + i*7919): at least 3 of 6; plus six others: at least 7 of 12 overall.
    for (let i = 0; i < 6; i++) if (playLevel(new Game({ ...L0, moves, seed: L0.seed + i * 7919 }), i + 1) >= 0) testWins++;
    for (let i = 0; i < 6; i++) if (playLevel(new Game({ ...L0, moves, seed: L0.seed + 31 * (i + 1) }), i + 11) >= 0) otherWins++;
    if (testWins >= 3 && testWins + otherWins >= 7) return { ...L0, moves };
    moves = Math.ceil(moves * 1.1) + 1;
    if (moves > 60) return null;
  }
  return null;
}

const levels: LevelDef[] = [];
for (let id = 31; id <= 120; id++) {
  let L: LevelDef | null = null;
  for (let salt = 0; salt < 10 && !L; salt++) {
    L = tune(makeLevel(id, salt));
    if (!L) console.warn(`level ${id}: board ${salt} too hard, re-rolling`);
  }
  if (!L) throw new Error(`level ${id}: no fair board found`);
  SEEN.add(L.layout.join("|"));
  levels.push(L);
  console.log(`L${id} moves ${L.moves} goals ${L.objectives.map((o) => (o.kind === "color" ? `c${o.color}x${o.count}` : o.kind === "blocker" ? `${o.blocker}x${o.count}` : `${o.item}x${o.count}`)).join(" ")}`);
}

const body = levels.map((L) => `  ${JSON.stringify(L)},`).join("\n");
writeFileSync("src/engine/levels-more.ts", `/**
 * Levels 31–120, generated by tools/gen-levels.ts from hand-made board shapes and blocker patterns,
 * with move limits set by the test bot. Do not edit by hand: change the generator and re-run it.
 */
import type { LevelDef } from "./types";

export const LEVELS_MORE: LevelDef[] = [
${body}
];
`);
console.log(`wrote ${levels.length} levels`);
