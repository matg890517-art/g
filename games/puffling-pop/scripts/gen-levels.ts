/**
 * Makes the 20 levels of chapter 1 ("Cliffside"): shapes and colour patches from fixed seeds,
 * then the bot calibrates shots and star targets. Output is plain data in src/levels/levels.ts,
 * which is what ships (this script is a design tool, not part of the game).
 *
 *   npx vite-node scripts/gen-levels.ts            all levels
 *   npx vite-node scripts/gen-levels.ts 6 7        only these (others kept from the file)
 */
import { writeFileSync, existsSync } from "node:fs";
import { Board, Cell } from "../src/logic/board";
import { cellX, rowLen, neighbours } from "../src/logic/hex";
import { Rng } from "../src/logic/rng";
import { LevelDef, gridFromBoard, validateLevel } from "../src/logic/level";
import { LevelRun } from "../src/logic/game";
import { playLevel } from "../src/logic/bot";

type Shape = (r: number, x: number) => boolean; // x = cell centre in field units (1..21)

const shapes: Record<string, (h: number) => Shape> = {
  block: (h) => (r) => r < h,
  pyramid: (h) => (r, x) => r < h && Math.abs(x - 11) <= 11 - r * (10 / h) + 0.5,
  columns: (h) => (r, x) => r < 2 || (r < h && [3, 11, 19].some((cx) => Math.abs(x - cx) <= 2.1)),
  diamond: (h) => (r, x) => r < h && Math.abs(x - 11) <= Math.min(r * 1.6 + 4, (h - r) * 1.6 + 1),
  arch: (h) => (r, x) => r < 2 || (r < h && (x < 6.5 || x > 15.5)) || (r < Math.ceil(h / 2) && Math.abs(x - 11) < 3),
  zigzag: (h) => (r, x) => r < 2 || (r < h && ((Math.floor((x + r * 1.2) / 5) % 2) === 0)),
  wide: (h) => (r, x) => r < h && !(r >= h - 3 && Math.abs(x - 11) < 3),
};

interface Plan {
  id: number;
  name: string;
  shape: keyof typeof shapes;
  h: number;
  colors: number[];
  creatures: number;
  /** Where pufflings sit: "low" = easy to reach, "mid", "high" = behind other bubbles. */
  place: "low" | "mid" | "high";
  stones?: "shield" | "rows" | "cage" | "few";
  ice?: number; // share of colour bubbles iced (0..1)
  patch: number; // colour patch size: larger = easier
  /** Bot win rate the shots are tuned for. */
  target: number;
  seed: number;
  tip?: string;
}

const C3 = [0, 1, 2];
const C4 = [0, 1, 2, 3];
const C5 = [0, 1, 2, 3, 4];

const plans: Plan[] = [
  { id: 1, name: "First Flight", shape: "block", h: 4, colors: C3, creatures: 2, place: "low", patch: 3.2, target: 1, seed: 11, tip: "Aim and let go. Match 3 of a colour to pop them. A pop next to a puffling sets it free!" },
  { id: 2, name: "Gull Rock", shape: "pyramid", h: 6, colors: C3, creatures: 3, place: "low", patch: 3, target: 1, seed: 21, tip: "Bubbles that lose their hold fall, and falling pufflings fly free too." },
  { id: 3, name: "Sea Pillars", shape: "columns", h: 7, colors: C3, creatures: 3, place: "mid", patch: 2.8, target: 0.95, seed: 31, tip: "Bounce shots off the walls to reach hidden spots." },
  { id: 4, name: "Tide Line", shape: "block", h: 6, colors: C4, creatures: 3, place: "mid", patch: 2.8, target: 0.95, seed: 41 },
  { id: 5, name: "Kite Wind", shape: "diamond", h: 9, colors: C4, creatures: 3, place: "mid", patch: 2.6, target: 0.9, seed: 51, tip: "Tap the next bubble to swap it with the one in the shell." },
  { id: 6, name: "Pebble Shelf", shape: "block", h: 7, colors: C4, creatures: 3, place: "high", stones: "rows", patch: 2.6, target: 0.9, seed: 61, tip: "Stone bubbles never pop. Knock out what holds them and they fall." },
  { id: 7, name: "Old Arch", shape: "arch", h: 9, colors: C4, creatures: 3, place: "mid", stones: "few", patch: 2.5, target: 0.85, seed: 71 },
  { id: 8, name: "Stone Teeth", shape: "columns", h: 9, colors: C4, creatures: 4, place: "mid", stones: "shield", patch: 2.5, target: 0.85, seed: 81 },
  { id: 9, name: "Nesting Ledge", shape: "pyramid", h: 8, colors: C4, creatures: 4, place: "high", stones: "few", patch: 2.4, target: 0.8, seed: 91 },
  { id: 10, name: "Five Winds", shape: "wide", h: 8, colors: C5, creatures: 4, place: "mid", stones: "shield", patch: 2.6, target: 0.8, seed: 101 },
  { id: 11, name: "Frost Morning", shape: "block", h: 6, colors: C4, creatures: 3, place: "mid", ice: 0.15, patch: 2.6, target: 0.85, seed: 111, tip: "Iced bubbles can't match. Pop bubbles next to them to crack the ice." },
  { id: 12, name: "Cold Snap", shape: "diamond", h: 10, colors: C4, creatures: 4, place: "mid", ice: 0.15, stones: "few", patch: 2.5, target: 0.8, seed: 121 },
  { id: 13, name: "Icicles", shape: "columns", h: 10, colors: C5, creatures: 4, place: "mid", ice: 0.2, patch: 2.6, target: 0.75, seed: 131 },
  { id: 14, name: "Stone Nest", shape: "block", h: 8, colors: C5, creatures: 3, place: "mid", stones: "cage", patch: 2.6, target: 0.75, seed: 141 },
  { id: 15, name: "Wave Crest", shape: "zigzag", h: 10, colors: C5, creatures: 4, place: "mid", ice: 0.2, patch: 2.5, target: 0.75, seed: 151 },
  { id: 16, name: "High Cliff", shape: "block", h: 16, colors: C4, creatures: 5, place: "high", stones: "few", patch: 2.6, target: 0.7, seed: 161, tip: "Tall cliff! The view moves down as you clear the way." },
  { id: 17, name: "Frozen Kite", shape: "diamond", h: 12, colors: C5, creatures: 4, place: "high", ice: 0.2, stones: "few", patch: 2.5, target: 0.7, seed: 171 },
  { id: 18, name: "Puffin Bridge", shape: "arch", h: 12, colors: C5, creatures: 6, place: "mid", stones: "shield", patch: 2.5, target: 0.7, seed: 181 },
  { id: 19, name: "Winter Nest", shape: "wide", h: 10, colors: C5, creatures: 4, place: "high", stones: "cage", ice: 0.15, patch: 2.5, target: 0.65, seed: 191 },
  { id: 20, name: "Storm Peak", shape: "block", h: 17, colors: C5, creatures: 6, place: "high", stones: "rows", ice: 0.15, patch: 2.6, target: 0.65, seed: 201 },
];

function build(p: Plan): Board {
  const rng = new Rng(p.seed);
  const inner = shapes[p.shape](p.h);
  const shape: Shape = (r, x) => r < 2 || inner(r, x); // top two rows always full: no one-shot drops
  const b = Board.empty();
  // Shape first, then colours: small patches (groups of 1..maxGroup), neighbours mostly differ.
  for (let r = 0; r < p.h; r++)
    for (let c = 0; c < rowLen(r); c++)
      if (shape(r, cellX(r, c))) b.set(r, c, { k: "c", color: -1, creature: false, ice: false });
  const order = [...b.cells()].sort(() => rng.next() - 0.5);
  const maxGroup = p.patch >= 3 ? 5 : 4;
  const pSame = Math.min(0.85, Math.max(0.3, 0.35 + (p.patch - 2.4) * 0.5));
  for (const { r, c, cell } of order) {
    if (cell.k !== "c") continue;
    const nbColours = neighbours(r, c)
      .map((n) => b.get(n.r, n.c))
      .filter((x): x is Cell & { k: "c" } => !!x && x.k === "c" && x.color >= 0)
      .map((x) => x.color);
    const options: number[] = [];
    if (nbColours.length && rng.next() < pSame) options.push(rng.pick(nbColours));
    const fresh = p.colors.filter((k) => !nbColours.includes(k));
    options.push(fresh.length ? rng.pick(fresh) : rng.pick(p.colors));
    for (const col of options) {
      cell.color = col;
      if (b.flood({ r, c }, (x) => x.k === "c" && x.color === col).length <= maxGroup) break;
    }
  }
  b.dropLoose();
  const cells = [...b.cells()];
  const lowest = b.lowestRow();

  // Stones.
  const stoneAt = (r: number, c: number) => { const cell = b.get(r, c); if (cell) b.set(r, c, { k: "s" }); };
  if (p.stones === "rows") {
    const r = Math.max(2, Math.floor(lowest / 2));
    for (let c = 0; c < rowLen(r); c++) if (c % 3 === 0) stoneAt(r, c);
  } else if (p.stones === "few") {
    for (const { r, c } of cells) if (r > 0 && rng.next() < 0.08) stoneAt(r, c);
  }

  // Pufflings: pick cells in the wanted band, spread across the width.
  const band = (r: number) =>
    p.place === "low" ? r >= lowest - 1 : p.place === "mid" ? r >= Math.floor(lowest * 0.35) && r <= Math.ceil(lowest * 0.75) : r <= Math.max(2, Math.floor(lowest * 0.4)) && r >= 1;
  const candidates = [...b.cells()].filter(({ r, cell }) => cell.k === "c" && band(r));
  const chosen: { r: number; c: number }[] = [];
  for (let tries = 0; chosen.length < p.creatures && tries < 500; tries++) {
    const cand = rng.pick(candidates);
    if (chosen.some((q) => Math.abs(q.r - cand.r) < 2 && Math.abs(cellX(q.r, q.c) - cellX(cand.r, cand.c)) < 5)) continue;
    chosen.push(cand);
  }
  for (const q of chosen) {
    const cell = b.get(q.r, q.c) as Cell & { k: "c" };
    cell.creature = true;
    cell.color = -1;
    if (p.stones === "shield") {
      // Stones below each puffling: reach it from the side or drop it.
      for (const n of neighbours(q.r, q.c)) if (n.r === q.r + 1 && rng.next() < 0.8) stoneAt(n.r, n.c);
    }
    if (p.stones === "cage") {
      for (const n of neighbours(q.r, q.c)) if (n.r >= q.r && rng.next() < 0.5) stoneAt(n.r, n.c);
    }
  }

  // Ice.
  if (p.ice) {
    for (const { cell } of b.cells()) if (cell.k === "c" && !cell.creature && rng.next() < p.ice!) cell.ice = true;
  }
  b.dropLoose();
  return b;
}

function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
}

const SEEDS = Array.from({ length: 20 }, (_, i) => 1000 + i * 7);

function calibrate(p: Plan, grid: string[]): LevelDef {
  const base: LevelDef = { id: p.id, name: p.name, shots: 999, stars: [1, 2], colors: p.colors, grid, tip: p.tip };
  const used: number[] = [];
  for (const s of SEEDS) {
    const g = playLevel(new LevelRun(base, s), { noiseSeed: s, human: true });
    used.push(g.won ? g.shotsUsed : 999);
  }
  // Shots so the bot wins about `target` of the seeds, plus a small human margin.
  const shots = Math.min(60, quantile(used, Math.min(0.99, p.target)) + (p.target >= 0.95 ? 3 : 1));
  const def: LevelDef = { ...base, shots };
  const scores: number[] = [];
  let wins = 0;
  let perfect = 0;
  for (const s of SEEDS) {
    const g = playLevel(new LevelRun(def, s), { noiseSeed: s, human: true });
    if (g.won) { wins++; scores.push(g.score); }
    if (playLevel(new LevelRun(def, s), { noiseSeed: s }).won) perfect++;
  }
  const s2 = Math.round(quantile(scores, 0.35) / 10) * 10;
  const s3 = Math.max(s2 + 50, Math.round(quantile(scores, 0.8) / 10) * 10);
  def.stars = [s2, s3];
  console.log(`L${p.id} ${p.name.padEnd(14)} want=${wantShots(p.id)} patch=${p.patch.toFixed(1)} seed=${p.seed} bubbles=${grid.join("").replace(/[\s.]/g, "").length} shots=${shots} humanBot=${wins}/20 perfectBot=${perfect}/20 used(med)=${quantile(used, 0.5)} stars=${s2}/${s3}`);
  return def;
}

const only = process.argv.slice(2).map(Number).filter(Boolean);
const outFile = new URL("../src/levels/levels.ts", import.meta.url);
let existing: LevelDef[] = [];
if (only.length && existsSync(outFile)) existing = (await import("../src/levels/levels")).LEVELS;

const defs: LevelDef[] = [];
/** Wanted median shots for a human-like player: about 6 on level 1 up to about 25 on level 20. */
const wantShots = (id: number) => 6 + (id - 1);

function medianHumanShots(p: Plan, grid: string[]): number {
  const base: LevelDef = { id: p.id, shots: 150, stars: [1, 2], colors: p.colors, grid };
  const used = SEEDS.slice(0, 10).map((s) => {
    const g = playLevel(new LevelRun(base, s), { noiseSeed: s, human: true });
    return g.won ? g.shotsUsed : 300;
  });
  return quantile(used, 0.5);
}

for (const p of plans) {
  if (only.length && !only.includes(p.id)) { const old = existing.find((d) => d.id === p.id); if (old) defs.push(old); continue; }
  // Try a few colour layouts and patch sizes; keep the one closest to the wanted length.
  let best: { grid: string[]; err: number; med: number; v: Plan } | null = null;
  for (const dp of [0, 0.3, 0.6, -0.3, 0.9, 1.2]) {
    for (let k = 0; k < 3; k++) {
      const v = { ...p, patch: p.patch + dp, seed: p.seed + k * 1000 };
      const grid = gridFromBoard(build(v));
      const med = medianHumanShots(v, grid);
      const err = Math.abs(med - wantShots(p.id));
      if (!best || err < best.err) best = { grid, err, med, v };
    }
    if (best && best.err <= 1) break;
  }
  const grid = best!.grid;
  const def = calibrate(best!.v, grid);
  const errs = validateLevel(def);
  if (errs.length) throw new Error(`Level ${p.id}: ${errs.join(", ")}`);
  defs.push(def);
}

const body = defs
  .map((d) => `  {\n    id: ${d.id}, name: ${JSON.stringify(d.name)}, shots: ${d.shots}, stars: [${d.stars.join(", ")}], colors: [${d.colors.join(", ")}],${d.tip ? `\n    tip: ${JSON.stringify(d.tip)},` : ""}\n    grid: [\n${d.grid.map((g) => `      ${JSON.stringify(g)},`).join("\n")}\n    ],\n  },`)
  .join("\n");
writeFileSync(outFile, `// Chapter 1 "Cliffside": 20 levels. Made with scripts/gen-levels.ts, then kept as plain data.\n// Format: src/logic/level.ts. Edit by hand or with ?edit; run npm test after any change.\nimport type { LevelDef } from "../logic/level";\n\nexport const LEVELS: LevelDef[] = [\n${body}\n];\n`);
console.log("wrote", outFile.pathname);
