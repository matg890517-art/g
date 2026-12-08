/*
 * gen.ts — level search for Tipsy Tower (design aid; output is reviewed and tidied by hand).
 *   npx tsx scripts/gen.ts <seed> <w> <h> <features> [iterations] [target moves]
 * features: any of  i (ice)  s (soft switch + bridge)  h (heavy switch + bridge)  t (toggle mode)
 *                   c (close-only switch, bridge open at start)  p (split pad)
 * Hill-climbs on the solver's shortest route length, with each requested feature required by
 * the route, a penalty for every switch, bridge or ice field that doesn't change the shortest
 * route (decoration), and a penalty for too many tiles. Prints the best map in the levels.ts
 * text format. Check a level with `npx tsx scripts/levels.ts <id>`.
 */
import { parseLevel, type LevelText } from "../src/core/parse";
import { move, startState, pieceCells, type Move } from "../src/core/rules";
import { solveInfo } from "../src/core/solver";
import { Rng } from "../src/darehop/rng";

const [seedS, wS, hS, feat = "", itS = "4000", targetS = "25"] = process.argv.slice(2);
const TARGET = Number(targetS);
const rng = new Rng(Number(seedS));
const W = Number(wS), H = Number(hS), IT = Number(itS);

type Grid = string[][];
const clone = (g: Grid) => g.map((r) => [...r]);
const toText = (g: Grid, sw: Record<string, string>, open: string): LevelText => ({ id: 99, name: "gen", map: g.map((r) => r.join("")), sw, open, best: 0 });

function cellsOf(g: Grid, ch: string) { const o: [number, number][] = []; g.forEach((r, y) => r.forEach((c, x) => c === ch && o.push([x, y]))); return o; }

function initial(): { g: Grid; sw: Record<string, string>; open: string } {
  const g: Grid = Array.from({ length: H }, () => Array(W).fill("."));
  // a blobby field
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rng.chance(0.62)) g[y][x] = "o";
  // start pad top-left, goal pad bottom-right area
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g[y][x] = "o";
  g[1][1] = "@";
  const gx = W - 2 - rng.int(0, 2), gy = H - 2 - rng.int(0, 2);
  for (let y = gy - 1; y <= gy + 1; y++) for (let x = gx - 1; x <= gx + 1; x++) if (y >= 0 && x >= 0 && y < H && x < W) g[y][x] = "o";
  g[gy][gx] = "G";
  const sw: Record<string, string> = {};
  let open = "";
  // bridges: a vertical or horizontal strip cut through the middle
  const want = (f: string) => feat.includes(f);
  let n = 1;
  const addBridge = (letter: string, kind: string, mode: string) => {
    const vertical = rng.chance(0.5);
    const len = rng.int(2, 3);
    const bx = rng.int(3, W - 4), by = rng.int(2, H - 3);
    for (let k = 0; k < len; k++) { const x = vertical ? bx : bx + k, y = vertical ? by + k : by; if (x < W && y < H && g[y][x] !== "@" && g[y][x] !== "G") g[y][x] = letter; }
    let sx, sy; do { sx = rng.int(0, W - 1); sy = rng.int(0, H - 1); } while (g[sy][sx] !== "o");
    g[sy][sx] = String(n);
    sw[String(n)] = `${kind} ${mode} ${letter}`;
    n++;
  };
  const mode = want("t") ? "toggle" : "open";
  if (want("s")) addBridge("a", "soft", mode);
  if (want("h")) addBridge("b", "heavy", mode);
  if (want("c")) { addBridge("c", "soft", "close"); open += "c"; }
  if (want("p")) {
    let px, py; do { px = rng.int(2, W - 3); py = rng.int(0, H - 1); } while (g[py][px] !== "o"); g[py][px] = "*";
    for (const ch of ["u", "v"]) { let x, y; do { x = rng.int(0, W - 1); y = rng.int(0, H - 1); } while (g[y][x] !== "o"); g[y][x] = ch; }
  }
  return { g, sw, open };
}

function score(c: { g: Grid; sw: Record<string, string>; open: string }) {
  let l;
  try { l = parseLevel(toText(c.g, c.sw, c.open)); } catch { return -1e9; }
  const { path, explored } = solveInfo(l, undefined, 300_000);
  if (!path) return -1e9;
  let s = startState(l), presses = new Set<number>(), splits = 0, ice = 0;
  for (const m of path as Move[]) {
    const r = move(l, s, m)!;
    r.fired.forEach((f) => presses.add(f)); if (r.split) splits++;
    for (const [x, y] of pieceCells(r.state.p)) if (c.g[y][x] === "~") ice++;
    s = r.state;
  }
  let pen = 0;
  if (feat.match(/[shc]/) && presses.size < Object.keys(c.sw).length) pen += 40;
  if (feat.includes("p") && !splits) pen += 40;
  if (feat.includes("i") && ice < 3) pen += 20;
  if (!pen) pen += idlePieces(c, path.length) * 30;
  const tiles = c.g.flat().filter((ch) => ch !== ".").length;
  const len = path.length;
  const lenScore = len <= TARGET ? len : TARGET - (len - TARGET) * 1.5;
  return lenScore + Math.log10(explored) * 3 - pen - Math.max(0, tiles - W * H * 0.5) * 0.3;
}

/**
 * How many switches, bridges (and the ice, with feature i) are only decoration: the shortest
 * route stays the same length when that piece is taken away (a switch becomes floor, a bridge
 * becomes sky, ice becomes floor).
 */
function idlePieces(c: { g: Grid; sw: Record<string, string>; open: string }, base: number) {
  const lenOf = (g: Grid, sw: Record<string, string>, open: string) => {
    try { return solveInfo(parseLevel(toText(g, sw, open)), undefined, 300_000).path?.length ?? -1; } catch { return -2; }
  };
  const swap = (from: string, to: string) => c.g.map((r) => r.map((ch) => (ch === from ? to : ch)));
  let idle = 0;
  for (const k of Object.keys(c.sw)) {
    const { [k]: _, ...rest } = c.sw;
    if (lenOf(swap(k, "o"), rest, c.open) === base) idle++;
  }
  for (const b of new Set(c.g.flat().filter((ch) => /[a-h]/.test(ch)))) {
    const sw = Object.fromEntries(Object.entries(c.sw).map(([k, v]) => [k, v.replace(new RegExp(`(\\S+ \\S+ \\S*)${b}`), "$1").trim()]));
    if (lenOf(swap(b, "."), sw, c.open.replace(b, "")) === base) idle++;
  }
  if (feat.includes("i") && lenOf(swap("~", "o"), c.sw, c.open) === base) idle++;
  return idle;
}

function mutate(c: { g: Grid; sw: Record<string, string>; open: string }) {
  const g = clone(c.g);
  const k = rng.int(1, 3);
  for (let i = 0; i < k; i++) {
    const x = rng.int(0, W - 1), y = rng.int(0, H - 1);
    const ch = g[y][x];
    if ("abc".includes(ch)) continue;
    if ("@G123456789uv*".includes(ch)) {
      // move a special tile
      if (ch === "@" || ch === "G") continue;
      const nx = Math.min(W - 1, Math.max(0, x + rng.int(-1, 1))), ny = Math.min(H - 1, Math.max(0, y + rng.int(-1, 1)));
      if (g[ny][nx] === "o" || g[ny][nx] === ".") { g[ny][nx] = ch; g[y][x] = "o"; }
      continue;
    }
    if (ch === ".") g[y][x] = feat.includes("i") && rng.chance(0.3) ? "~" : "o";
    else if (ch === "o") g[y][x] = feat.includes("i") && rng.chance(0.35) ? "~" : ".";
    else if (ch === "~") g[y][x] = rng.chance(0.5) ? "o" : ".";
  }
  return { g, sw: c.sw, open: c.open };
}

let best = initial();
let bs = score(best);
for (let tries = 0; bs < -1e8 && tries < 400; tries++) { best = initial(); bs = score(best); }
for (let i = 0; i < IT; i++) {
  const c = mutate(best);
  const s = score(c);
  if (s >= bs) { best = c; bs = s; }
}
// remove tiles no reachable state ever covers (plain floor and ice only)
{
  const l0 = parseLevel(toText(best.g, best.sw, best.open));
  const { movesFrom, stateKey } = await import("../src/core/rules");
  const used = new Set<number>(); const seen = new Set<string>(); let q = [startState(l0)]; seen.add(stateKey(q[0]));
  while (q.length) { const nq = []; for (const st of q) { for (const [x, y] of pieceCells(st.p)) used.add(y * l0.w + x);
    for (const m of movesFrom(st)) { const r = move(l0, st, m); if (!r) continue; for (const [x, y] of pieceCells(r.state.p)) used.add(y * l0.w + x); if (r.outcome !== "ok") continue; const k = stateKey(r.state); if (!seen.has(k)) { seen.add(k); nq.push(r.state); } } } q = nq; }
  best.g.forEach((r, y) => r.forEach((c, x) => { if ((c === "o" || c === "~") && !used.has(y * l0.w + x)) r[x] = "."; }));
}
// trim empty rows/cols
const g = best.g;
const rows = g.map((r, y) => y).filter((y) => g[y].some((c) => c !== "."));
const cols = g[0].map((_, x) => x).filter((x) => g.some((r) => r[x] !== "."));
const out = rows.map((y) => cols.map((x) => g[y][x]).join(""));
const l = parseLevel({ ...toText(out.map((r) => [...r]), best.sw, best.open) });
const info = solveInfo(l);
console.log(`score ${bs.toFixed(1)}  moves ${info.path?.length}  states ${info.explored}`);
console.log(`    sw: ${JSON.stringify(best.sw)}, open: "${best.open}",`);
console.log("    map: [\n" + out.map((r) => `      "${r}",`).join("\n") + "\n    ],");
