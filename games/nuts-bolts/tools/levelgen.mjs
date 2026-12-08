// Level generator for Nuts & Bolts: 10 chapters x 10 levels built from hand-authored templates.
// Writes src/levels.js, tools/levels-report.json and tools/levels-report.md.
//
// Usage: node tools/levelgen.mjs               all 100 slots (resumes an interrupted run)
//        node tools/levelgen.mjs --slot=25     rebuild one slot (others are kept from src/levels.js)
//        node tools/levelgen.mjs --chapter=3   rebuild slots 21-30
//        add --seed=N to change the seed (default 7)
//
// Each slot keeps its identity: tools/templates.mjs says which template (silhouette) it uses, its
// plank/screw/hole ranges and its bot win-rate band. Levels are never sorted. For a slot, the
// generator keeps the template's backbone planks, adds filler planks along the silhouette, picks the
// screws and free holes, then checks the candidate (all must pass):
//   1. hidden screws: no screw is covered by a plank it doesn't pin (every plank over a screw cell is
//      pinned by it: the screw is owned by the topmost plank there and the planks below get a hole);
//   2. clearance: no plank within 4 px of a screw or hole it doesn't own (a story "hidden hole" may
//      sit fully under a plank's centre line);
//   3. falls: each plank, with its screws removed, falls off the board (blocking screws cleared, up to
//      4 rounds); none jams for good;
//   4. solvable: a bot (heuristic + randomness) clears it at least twice; no lock holes, no boosters;
//   5. band: the bot's win rate falls inside the slot's band (games stop early once it clearly can't).
// A candidate that misses its band is tweaked (holes, filler, 3-pin bars) and rebuilt from a new
// seed; after 24 tries the closest valid one is kept and flagged.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { Matter } from './matter.mjs';
import { Board } from '../src/board.js';
import { COLS, ROWS, GRID, PLANK_R, SCREW_R, HOLE_R, ALIGN, gridClassify, gx, gy } from '../src/geom.js';
import { TEMPLATES, CHAPTERS, recipe } from './templates.mjs';

const ARGS = process.argv.slice(2);
const flag = name => { const a = ARGS.find(x => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : null; };
const SEED = +(flag('seed') || 7);
const ONLY_SLOT = flag('slot') ? +flag('slot') : null;
const ONLY_CH = flag('chapter') ? +flag('chapter') : null;
const TRY = flag('try') ? flag('try').split(',').map(Number) : null;   // try slots, print results, write nothing
const COUNT = 100;
const CLEAR = 4;
const MAX_TRIES = 24;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const key = (c, r) => c + ',' + r;
const worldShape = p => ({ type: p.type, R: p.R, pts: p.pts.map(([c, r]) => [gx(c), gy(r)]) });

// ---- building a candidate -----------------------------------------------------------------------
function cellsOf(p) { // grid points where this plank can carry a screw: corners first, then along its edges
  if (p.type === 'disc') { const [c, r] = p.pts[0]; return [[c - 0.5, r - 0.5], [c + 0.5, r + 0.5], [c + 0.5, r - 0.5], [c - 0.5, r + 0.5]]; }
  const out = [], seen = new Set(), push = q => { if (Number.isInteger(q[0]) && Number.isInteger(q[1]) && !seen.has(key(...q))) { seen.add(key(...q)); out.push(q); } };
  for (const q of p.pts) push(q);
  const n = p.pts.length, segs = p.type === 'poly' ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = p.pts[i], b = p.pts[(i + 1) % n], st = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let t = 1; t < st; t++) push([a[0] + (b[0] - a[0]) * t / st, a[1] + (b[1] - a[1]) * t / st]);
  }
  return out;
}
const inGrid = ([c, r]) => c >= 0 && c <= COLS - 1 && r >= 0 && r <= ROWS - 1;

function build(R, r, knobs) {
  const T = TEMPLATES[R.template];
  const mirror = knobs.mirror && T.mirror;
  const mx = q => (mirror ? [COLS - 1 - q[0], q[1]] : q);
  let planks = T.strokes.map(s => ({ type: s.type, pts: s.pts.map(mx), R: s.R, color: (R.recolor && R.recolor[s.color]) || s.color, role: s.role }));
  let pins = (T.pins || []).map(mx), story = (T.holes || []).map(h => ({ ...h, at: mx(h.at) })), zones = (T.zones || []).map(z => ({ ...z, at: mx(z.at) }));
  const isPin = q => pins.some(p => p[0] === q[0] && p[1] === q[1]);
  const inZone = q => zones.some(z => q[1] >= z.at[1] - 0.01 && Math.hypot(q[0] - z.at[0], q[1] - z.at[1]) <= z.R);
  // a few adjacent swaps in the layer order (not for hand-placed mechanics)
  if (!T.fixed && !T.pins) for (let i = 0; i < knobs.swaps; i++) { const j = Math.floor(r() * (planks.length - 1)); [planks[j], planks[j + 1]] = [planks[j + 1], planks[j]]; }
  // filler planks along the silhouette: short bars crossing backbone cells. A filler is kept only if
  // every plank still has 2 clean screw spots and the designed pins / story holes stay clear.
  const G = new WeakMap(), geoOf = p => { if (!G.has(p)) { const g = gridClassify(worldShape(p)); G.set(p, { inside: new Set(g.inside.map(q => key(...q))), edge: new Set(g.edge.map(q => key(...q))) }); } return G.get(p); };
  const fits = list => {
    const edge = k => list.some(p => geoOf(p).edge.has(k));
    for (const p of list) if (cellsOf(p).filter(q => geoOf(p).inside.has(key(...q)) && !edge(key(...q))).length < 2) return false;
    for (const q of pins) if (edge(key(...q))) return false;
    for (const h of story) { const k = key(...h.at); if (edge(k) || (!h.hidden && list.some(p => geoOf(p).inside.has(k)))) return false; }
    return true;
  };
  const back = new Set();
  for (const p of planks) for (const k of geoOf(p).inside) back.add(k);
  const backCells = [...back].map(k => k.split(',').map(Number));
  let fills = 0, guard = 0;
  while (fills < knobs.filler && guard++ < 400 && backCells.length) {
    const at = backCells[Math.floor(r() * backCells.length)];
    const d = [[1, 0], [0, 1], [1, 1], [1, -1]][Math.floor(r() * 4)], len = 1 + Math.floor(r() * 3), off = Math.floor(r() * (len + 1));
    const a = [at[0] - d[0] * off, at[1] - d[1] * off], b = [a[0] + d[0] * len, a[1] + d[1] * len];
    if (!inGrid(a) || !inGrid(b)) continue;
    const f = { type: 'line', pts: [a, b], color: (R.recolor && R.recolor[T.fill]) || T.fill || 'yellow', role: 'fill' };
    const fin = geoOf(f).inside;
    // no colinear overlap with another plank (it would read as one plank)
    if (planks.some(p => { let same = 0; for (const k of geoOf(p).inside) if (fin.has(k)) same++; return same >= 2; })) continue;
    if (planks.some(p => p.role === 'mech' && [...geoOf(p).inside, ...geoOf(p).edge].some(k => fin.has(k) || geoOf(f).edge.has(k)))) continue;   // never touches a mechanic bar
    if ([...fin].some(k => inZone(k.split(',').map(Number)))) continue;                                  // keeps designed swings clear
    const at2 = Math.floor(planks.length * (0.4 + 0.6 * r()));                     // mostly in the upper layers
    const next = planks.slice(); next.splice(at2, 0, f);
    if (!fits(next)) continue;
    planks = next; fills++;
  }
  // centre the composition (whole cells)
  let x0 = 99, x1 = -99, y0 = 99, y1 = -99;
  for (const p of planks) for (const q of cellsOf(p)) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  for (const h of story) { x0 = Math.min(x0, h.at[0]); x1 = Math.max(x1, h.at[0]); y0 = Math.min(y0, h.at[1]); y1 = Math.max(y1, h.at[1]); }
  const dx = T.keep ? 0 : Math.round((COLS - 1 - x0 - x1) / 2), dy = T.keep ? 0 : Math.round((ROWS - 1 - y0 - y1) / 2);   // keep: hand-placed
  const sh = q => [q[0] + dx, q[1] + dy];
  if (dx || dy) { planks = planks.map(p => ({ ...p, pts: p.pts.map(sh) })); pins = pins.map(sh); story = story.map(h => ({ ...h, at: sh(h.at) })); zones = zones.map(z => ({ ...z, at: sh(z.at) })); }
  for (const p of planks) if (!cellsOf(p).every(inGrid)) return { fail: 'does not fit the board' };

  // geometry per plank; filler planks without two clean screw spots are dropped
  let geo, inEdge, insideOf, cleanOf;
  for (let pass = 0; pass < 8; pass++) {
    geo = planks.map(p => { const g = gridClassify(worldShape(p)); return { inside: new Set(g.inside.map(q => key(...q))), edge: new Set(g.edge.map(q => key(...q))) }; });
    inEdge = k => geo.some(g => g.edge.has(k));
    insideOf = k => geo.map((g, i) => (g.inside.has(k) ? i : -1)).filter(i => i >= 0);
    cleanOf = i => cellsOf(planks[i]).filter(q => geo[i].inside.has(key(...q)) && !inEdge(key(...q)));
    const bad = planks.findIndex((p, i) => p.role === 'fill' && cleanOf(i).length < 2);
    if (bad < 0) break;
    planks.splice(bad, 1);
  }

  // screws (Poki-style: a screw goes through every plank under it and sits on top of them):
  // designed pins first, then two per plank spread far apart, preferring spots where planks cross
  // (one screw then pins the whole stack), then extra screws on long planks up to the screw budget.
  const screwCells = new Set(), fix = { holeInCover: 0, moved: 0 };
  const cellXY = k => k.split(',').map(Number);
  // Counting rule: the number of open holes never changes (it is the number of free holes F), and a
  // plank only swings once all but one of the holes under it are open at the same time. So a plank
  // pinned n times needs n - 1 <= F, or it can never fall. A plank left on one pin above its centre
  // just hangs where it is and keeps its other holes covered, so we keep one hole spare: n <= F
  // (2 at least; designed 'mech' bars are exempt).
  // knobs.holes = all holes (story + free). Vertical bars get F, others F + 1 (they swing clear).
  const capOf = planks.map(p => Math.max(2, knobs.holes + (p.type === 'line' && p.pts.every(q => q[0] === p.pts[0][0]) ? 0 : 1)));
  const pinsOn = i => [...screwCells].filter(k => geo[i].inside.has(k)).length;
  const choose = (i, list, have) => {
    const p = planks[i], ends = p.type === 'line' ? [p.pts[0], p.pts[p.pts.length - 1]] : p.type === 'poly' ? p.pts : [];
    let best = null, bs = -Infinity;
    for (const q of list) {
      const k = key(...q);
      if (have.includes(k)) continue;
      const d = have.length ? Math.min(...have.map(h => { const [c, rr] = cellXY(h); return Math.hypot(c - q[0], rr - q[1]); })) : 3;
      const sc = Math.min(d, 4) + (ends.some(e => e[0] === q[0] && e[1] === q[1]) ? 1.5 : 0)
        + knobs.share * (insideOf(k).length - 1) + (screwCells.has(k) ? knobs.share : 0) + r() * 0.6;
      if (insideOf(k).some(j => pinsOn(j) >= capOf[j])) continue;    // would pin a plank too many times
      if (insideOf(k).some(j => planks[j].role === 'mech') || inZone(q)) continue;   // mechanic bars keep only their designed pins
      if (d >= 0.99 && sc > bs) { bs = sc; best = q; }
    }
    return best;
  };
  const add = (i, k) => { if (!screwCells.has(k) && insideOf(k).length > 1) fix.holeInCover += insideOf(k).length - 1; screwCells.add(k); };
  for (const q of pins) { const k = key(...q); if (inEdge(k) || !insideOf(k).length) return { fail: `designed pin ${k} is not on clean wood` }; add(-1, k); }
  for (let i = 0; i < planks.length; i++) if (planks[i].role !== 'mech' && pinsOn(i) > capOf[i]) return { fail: `designed pins give plank ${i} more than ${capOf[i]} pins` };
  // two pins per plank; planks with the fewest options go first; a dead end restarts in a new order
  const base = new Set(screwCells), baseFix = { ...fix };
  let lastFail = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    screwCells.clear(); for (const k of base) screwCells.add(k); Object.assign(fix, baseFix);
    const order = planks.map((p, i) => i).sort((a, b) => (cleanOf(a).length - cleanOf(b).length) + (attempt ? (r() - 0.5) * 6 : 0));
    lastFail = null;
    for (const i of order) {
      const p = planks[i];
      const have = [...screwCells].filter(k => geo[i].inside.has(k));
      if (p.type === 'line') for (const e of [p.pts[0], p.pts[p.pts.length - 1]]) if (inEdge(key(...e))) fix.moved++;   // its end is at another plank's edge: screw moved
      while (have.length < 2) {
        const q = choose(i, cleanOf(i), have);
        if (!q) { lastFail = `plank ${i} has fewer than 2 clean screw spots`; break; }
        have.push(key(...q)); add(i, key(...q));
      }
      if (lastFail) break;
    }
    if (!lastFail) break;
  }
  if (lastFail) return { fail: lastFail };
  const pinsOf = () => [...screwCells].reduce((a, k) => a + insideOf(k).length, 0);
  let guard2 = 0;
  while (pinsOf() < knobs.screwT && guard2++ < 60) {
    // the plank with the most free clean spots per screw gets one more
    let pick = -1, room = 0;
    for (let i = 0; i < planks.length; i++) {
      const have = [...screwCells].filter(k => geo[i].inside.has(k)), n = cleanOf(i).filter(q => !have.includes(key(...q))).length;
      const v = n / (have.length + 1) + r() * 0.3;
      if (n > 0 && v > room) { room = v; pick = i; }
    }
    if (pick < 0) break;
    const have = [...screwCells].filter(k => geo[pick].inside.has(k));
    const q = choose(pick, cleanOf(pick), have);
    if (!q) break;
    add(pick, key(...q));
  }
  // owner = topmost plank over the cell; every plank below it gets a hole there and is pinned too
  const screws = [];
  for (const k of screwCells) {
    const [c, rr] = cellXY(k);
    screws.push([c, rr, Math.max(...insideOf(k))]);
  }
  for (let i = 0; i < planks.length; i++) if ([...screwCells].filter(k => geo[i].inside.has(k)).length < 2) return { fail: `plank ${i} pinned by fewer than 2 screws` };

  // holes: story holes, then free holes near the silhouette on clean cells
  const holes = [], hidden = [];
  const taken = new Set(screwCells);
  for (const h of story) {
    const k = key(...h.at);
    if (taken.has(k) || inEdge(k)) return { fail: `story hole ${k} is not clear` };
    if (insideOf(k).length && !h.hidden) return { fail: `story hole ${k} is under a plank` };
    holes.push(h.at); taken.add(k); if (h.hidden) hidden.push(h.at);
  }
  const free = [];
  for (let c = 0; c < COLS; c++) for (let rr = 0; rr < ROWS; rr++) {
    const k = key(c, rr);
    if (taken.has(k) || inEdge(k) || insideOf(k).length) continue;
    const near = [...back].some(bk => { const [bc, br] = bk.split(',').map(Number); return Math.abs(bc + dx - c) + Math.abs(br + dy - rr) <= 2; });
    if (near) free.push([c, rr]);
  }
  // prefer spots out of the planks' fall path (nothing above them in that column), apart from each other
  const shadow = ([c, rr]) => { let n = 0; for (let y = 0; y < rr; y++) for (const cc of [c - 1, c, c + 1]) if (insideOf(key(cc, y)).length) n++; return n; };
  while (holes.length < knobs.holes && free.length) {
    let bi = 0, bs = -Infinity;
    free.forEach((q, i) => {
      const apart = holes.length ? Math.min(...holes.map(h => Math.hypot(h[0] - q[0], h[1] - q[1]))) : 3;
      const sc = -knobs.shade * shadow(q) + Math.min(apart, 4) + r() * 2;
      if (sc > bs) { bs = sc; bi = i; }
    });
    holes.push(free.splice(bi, 1)[0]);
  }
  if (holes.length < knobs.holes) return { fail: 'no room for the free holes' };

  const level = { planks: planks.map(({ role, ...p }) => (p.type === 'disc' ? p : { type: p.type, pts: p.pts, color: p.color })), screws, holes };
  // layers: most planks stacked over one cell
  let layers = 1;
  for (const k of new Set(geo.flatMap(g => [...g.inside]))) layers = Math.max(layers, insideOf(k).length);
  return { level, meta: { fix, layers, hidden, shift: [dx, dy], mirror, pins: [...screwCells].reduce((a, k) => a + insideOf(k).length, 0) } };
}

// ---- checks -------------------------------------------------------------------------------------
function pinned(s, p) { return s.pins.some(q => q.plank === p); }
function checkScrewsAndClearance(level, hidden) {
  const b = new Board(Matter, level, { quiet: true });
  for (const s of b.screws) if (s.over.size) return `hidden screw at (${(s.x - GRID) / GRID},${(s.y - GRID) / GRID})`;
  const hid = new Set(hidden.map(h => key(gx(h[0]), gy(h[1]))));
  for (const p of b.planks) {
    for (const s of b.screws) {
      if (pinned(s, p)) continue;
      const d = b.dist(p, s.x, s.y) - SCREW_R;
      if (d < CLEAR) return `plank ${p.id} ${d < 0 ? 'covers' : d.toFixed(1) + ' px from'} a screw it doesn't pin at (${(s.x - GRID) / GRID},${(s.y - GRID) / GRID})`;
    }
    for (const h of b.holes) {
      if (b.screws.some(s => Math.abs(s.x - h.x) < 1 && Math.abs(s.y - h.y) < 1 && pinned(s, p))) continue;
      if (b.holeWorld(p).some(([x, y]) => Math.abs(x - h.x) <= ALIGN && Math.abs(y - h.y) <= ALIGN)) continue;
      const d = b.dist(p, h.x, h.y);
      if (hid.has(key(h.x, h.y)) && d <= -PLANK_R + 1) continue;                  // story hole hidden under a plank
      if (d - HOLE_R < CLEAR) return `plank ${p.id} ${d - HOLE_R < 0 ? 'covers' : (d - HOLE_R).toFixed(1) + ' px from'} hole at (${(h.x - GRID) / GRID},${(h.y - GRID) / GRID})`;
    }
  }
  return null;
}
function fallTest(level) {
  for (let i = 0; i < level.planks.length; i++) {
    const b = new Board(Matter, level, { quiet: true }), p = b.planks[i];
    for (const s of [...b.screws]) if (pinned(s, p)) b.unscrew(s);
    for (let round = 0; round <= 4 && p.alive; round++) {
      for (let t = 0; t < 420 && p.alive; t++) b.step();
      if (!p.alive) break;
      const bl = b.screws.filter(s => !pinned(s, p) && !s.over.has(p.id) && b.dist(p, s.x, s.y) < SCREW_R + 3);
      if (!bl.length) break;
      for (const s of bl) b.unscrew(s);
    }
    if (p.alive) return i;
  }
  return null;
}

// ---- bot ------------------------------------------------------------------------------------------
function settle(b) { let t = 0; do { b.step(); t++; } while ((t < 50 || !b.settled()) && t < 420); playout.steps += t; }
// one bot game; playout.steps = physics steps it waited (60 per second), for the level's time limit
function playout(b, snap0, r, maxMoves, watch) {
  playout.steps = 0;
  b.restore(snap0); settle(b);
  let last = null;
  for (let m = 0; m < maxMoves; m++) {
    if (!b.alive().length) return m;
    if (watch) for (const h of b.holes) if (watch.has(h.id) && b.validHole(h)) watch.get(h.id).seen = true;
    const moves = b.legalMoves();
    if (!moves.length) return -1;
    let best = null, bs = -Infinity;
    for (const [s, h] of moves) {
      let sc = 0;
      for (const q of s.pins) { const c = b.pinCount(q.plank); sc += c === 1 ? 3 : c === 2 ? 1.6 : 0.5; }
      if (!s.pins.length) sc += b.planks.some(p => p.alive && !p.isStatic && b.dist(p, s.x, s.y) < 24) ? 2 : -1.5;
      sc -= b.checkHole(h).length * 2.2;
      if (h.y > 520) sc += 0.3;
      if (s === last) sc -= 2;
      sc += -Math.log(-Math.log(r() + 1e-9)) * 1.1;
      if (sc > bs) { bs = sc; best = [s, h]; }
    }
    last = b.move(best[0], best[1]);
    settle(b);
  }
  return b.alive().length ? -1 : maxMoves;
}
function wilson(w, n, z = 1.64) { if (!n) return [0, 1]; const p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - m) / d, (c + m) / d]; }
// Bot games in batches of 12; stops as soon as the result is clearly outside the band.
function measure(level, r, band, target, hiddenAt) {
  const b = new Board(Matter, level, { quiet: true }), snap0 = b.snapshot();
  const maxG = target >= 0.3 ? 24 : target >= 0.12 ? 36 : target >= 0.06 ? 60 : 90, maxMoves = level.screws.length * 4 + 10;
  const watch = new Map();
  for (const h of b.holes) if (hiddenAt.some(q => gx(q[0]) === h.x && gy(q[1]) === h.y)) watch.set(h.id, { seen: false });
  let wins = 0, games = 0, best = null, revealed = false;
  const times = [];
  while (games < maxG) {
    for (let i = 0; i < 12 && games < maxG; i++, games++) {
      for (const w of watch.values()) w.seen = false;
      const m = playout(b, snap0, r, maxMoves, watch);
      if (m >= 0) {
        wins++; best = best === null ? m : Math.min(best, m); if ([...watch.values()].some(w => w.seen)) revealed = true;
        times.push(playout.steps / 60 + m * MOVE_S);                    // waiting for physics + every screw's flight
      }
    }
    const [lo, hi] = wilson(wins, games);
    if (hi < band[0] || lo > band[1]) break;
  }
  times.sort((a, c) => a - c);
  const solveTime = times.length ? times[times.length >> 1] : null;        // median winning game, in seconds
  return { wins, games, rate: wins / games, best, revealed, solveTime };
}
// Par and time limit stored with each level (read by the game): par = the bot's fewest moves in a win;
// time = max(90 s + 10 s per plank, 2 x the bot's median solve time), rounded up to 10 s.
const MOVE_S = (144 + 280 + 160) / 1000;                                   // ANIM up + travel + down, src/game.js
function stamp(level, ev) {
  level.par = ev.best;
  level.time = Math.ceil(Math.max(90 + 10 * level.planks.length, 2 * (ev.solveTime || 0)) / 10) * 10;
  return level;
}

// ---- one slot -------------------------------------------------------------------------------------
function makeSlot(lv) {
  const R = recipe(lv), T = TEMPLATES[R.template];
  const backN = T.strokes.length;
  const minFill = Math.max(0, R.planks[0] - backN), maxFill = Math.max(minFill, R.planks[1] - backN);
  const knobs = { filler: T.fixed ? 0 : Math.round((minFill + maxFill) / 2), holes: T.fixed ? (T.holes || []).length : R.holes[0] + (R.holes[1] > R.holes[0] && R.target > 0.3 ? 1 : 0), share: 2, shade: 1, screwT: T.fixed ? 0 : Math.round((R.screws[0] + R.screws[1]) / 2), swaps: T.fixed ? 0 : 1, mirror: false };
  const rejected = [];
  let best = null;
  const tries = T.fixed ? 6 : R.boss ? MAX_TRIES + 12 : MAX_TRIES;
  for (let tryN = 1; tryN <= tries * 2; tryN++) {
    if (tryN > tries && best) break;
    if (tryN === tries + 1) Object.assign(knobs, { holes: T.fixed ? knobs.holes : R.holes[1] + 1, filler: minFill, share: -2, screwT: R.screws[0], swaps: 0 });   // nothing solvable yet: easiest settings, one extra hole (flagged)
    const seed = SEED * 100003 + lv * 1009 + tryN;
    const r = rng(seed);
    knobs.mirror = R.mirror && r() < 0.5;
    const reject = reason => rejected.push({ seed, reason, knobs: { holes: knobs.holes, filler: knobs.filler, screws: knobs.screwT } });
    const c = build(R, r, knobs);
    if (c.fail) {
      reject(c.fail);
      if (!T.fixed && /screw spots|fewer than 2 screws/.test(c.fail)) { if (knobs.holes < R.holes[1]) knobs.holes++; else if (knobs.filler > minFill) knobs.filler--; else knobs.share = Math.max(-2, knobs.share - 1); }
      continue;
    }
    const { level, meta } = c;
    const nP = level.planks.length, nS = meta.pins;   // the chapter's "screws" range counts screw-plank pins (Poki-style shared screws)
    if (!T.fixed && (nP < R.planks[0] || nP > R.planks[1])) { reject(`${nP} planks, outside ${R.planks.join('-')}`); continue; }
    // the pins range is soft: a candidate outside it still counts, but one inside wins over it
    const pinFloor = Math.min(R.screws[0], 2 * nP + 2);            // the counting rule can make the range's floor unreachable
    const pinsOut = !T.fixed && (nS < pinFloor || nS > R.screws[1]);
    if (pinsOut) {
      if (nS > R.screws[1]) { knobs.share += 0.6; if (knobs.filler > minFill) knobs.filler--; }
      else { knobs.share = Math.max(-2, knobs.share - 0.4); if (knobs.filler < maxFill) knobs.filler++; }
    }
    const v = checkScrewsAndClearance(level, meta.hidden);
    if (v) { reject(v); continue; }
    const j = fallTest(level);
    if (j !== null) { reject(`plank ${j} jams on screws for good`); continue; }
    if ([6, 31, 35, 61, 81].includes(lv)) {
      const mc = mechanicCheck({ lv, template: R.template, shift: meta.shift, mirror: meta.mirror }, level);
      if (!mc || !mc.startsWith('ok')) { reject(`designed mechanic: ${mc}`); continue; }
    }
    const ev = measure(level, r, R.band, R.target, meta.hidden);
    const inBand = ev.rate >= R.band[0] && ev.rate <= R.band[1];
    if (ev.wins < 2) { reject(`bot cleared it ${ev.wins}/${ev.games} (needs 2)`); }
    else {
      const score = (inBand ? 0 : Math.min(Math.abs(ev.rate - R.band[0]), Math.abs(ev.rate - R.band[1]))) + (pinsOut ? 0.25 : 0);
      const cand = { level, meta, ev, seed, tryN, inBand, score, pinsOut };
      if (!best || score < best.score || (score === best.score && Math.abs(ev.rate - R.target) < Math.abs(best.ev.rate - R.target))) best = cand;
      if (inBand && !pinsOut) break;
      reject(inBand ? `${nS} pins, outside ${R.screws.join('-')}` : `bot ${Math.round(ev.rate * 100)}% (${ev.wins}/${ev.games}), band ${Math.round(R.band[0] * 100)}-${Math.round(R.band[1] * 100)}%`);
      if (inBand) continue;
    }
    // steer toward the band
    const tooHard = ev.wins < 2 || ev.rate < R.band[0];
    if (T.fixed) continue;
    // harder: more screws, fewer holes, more filler; easier: the opposite
    // (fewer shared screws = more planks that swing free on their own: easier, and needed with 1 hole)
    if (tooHard) { if (knobs.holes < R.holes[1]) knobs.holes++; else if (knobs.share > -2) knobs.share = Math.max(-2, knobs.share - 1.5); else if (knobs.screwT > R.screws[0]) knobs.screwT = Math.max(R.screws[0], knobs.screwT - 2); else if (knobs.filler > minFill) knobs.filler--; else knobs.swaps = 0; }
    else { if (knobs.screwT < R.screws[1]) knobs.screwT = Math.min(R.screws[1], knobs.screwT + 2); else if (knobs.filler < maxFill) knobs.filler++; else if (knobs.holes > R.holes[0]) knobs.holes--; else { knobs.share = Math.min(4, knobs.share + 1); knobs.swaps = Math.min(3, knobs.swaps + 1); } }
  }
  if (!best) {
    const why = {}; for (const x of rejected) { const k = x.reason.slice(0, 70); why[k] = (why[k] || 0) + 1; }
    throw new Error(`slot ${lv}: no valid level in ${MAX_TRIES} tries ${JSON.stringify(why)}`);
  }
  const { level, meta, ev, seed, tryN, inBand } = best;
  const edge = Math.min(ev.rate - R.band[0], R.band[1] >= 0.99 ? 1 : R.band[1] - ev.rate);   // a band reaching 100% has no upper edge
  const barely = inBand && (edge < (R.band[1] - R.band[0]) * 0.1 || ev.wins < 3);
  return { level, stat: {
    lv, chapter: R.chapter, theme: R.theme, template: R.template, boss: R.boss, breather: R.breather, mechanic: R.mechanic,
    planks: level.planks.length, layers: meta.layers, screws: level.screws.length, pins: meta.pins, holes: level.holes.length, hiddenHoles: meta.hidden.length,
    rate: +ev.rate.toFixed(3), wins: ev.wins, games: ev.games, band: R.band.map(x => +x.toFixed(3)), target: +R.target.toFixed(3),
    par: level.par, time: level.time, solveTime: ev.solveTime && +ev.solveTime.toFixed(1),
    inBand, barely, pinsInRange: !best.pinsOut, holesInRange: T.fixed || level.holes.length <= R.holes[1], moves: ev.best, revealed: ev.revealed, seed, tries: tryN, fixes: meta.fix, mirror: meta.mirror, shift: meta.shift,
    rejected: rejected.filter(x => x.seed !== seed),
  } };
}

// ---- mechanic checks (designed behaviour of the drip levels) ------------------------------------------
function cellScrew(b, c, r) { return b.screws.find(s => s.x === gx(c) && s.y === gy(r)); }
function mechanicCheck(st, level) {
  const b = new Board(Matter, level, { quiet: true });
  const T = TEMPLATES[st.template];
  const sh = q => { const m = st.mirror ? [COLS - 1 - q[0], q[1]] : q; return [m[0] + st.shift[0], m[1] + st.shift[1]]; };
  if (st.lv === 6 || st.lv === 81) {
    const [c, r] = sh(T.pins[0]);
    const s = cellScrew(b, c, r);
    return s && s.pins.length >= 2 ? `ok: the screw at (${c},${r}) pins ${s.pins.length} stacked planks` : 'FAILED: no shared screw';
  }
  if (st.lv === 35) return b.planks.some(p => b.pinCount(p) >= 3) ? 'ok: a long bar is held by 3 pins' : 'FAILED: no 3-pin bar';
  if (st.lv === 25 || st.lv === 71) return st.revealed ? 'ok: the hidden hole was uncovered and used in a winning game' : 'not seen in the bot\'s wins';
  if (st.lv === 31) {
    const [hc, hr] = sh(T.holes[0].at), [ac, ar] = sh(T.pins[0]), [bc, br] = sh(T.pins[1]);
    const test = (c, r) => { const bb = new Board(Matter, level, { quiet: true }); const s = cellScrew(bb, c, r), h = bb.holes.find(o => bb.validHole(o) && !(o.x === gx(hc) && o.y === gy(hr))); if (!s || !h) return null; bb.move(s, h); for (let t = 0; t < 2400; t++) bb.step(); const need = bb.holes.find(o => o.x === gx(hc) && o.y === gy(hr)); return bb.validHole(need); };
    const wrong = test(ac, ar), right = test(bc, br);
    return wrong === false && right === true ? `ok: pulling (${ac},${ar}) swings the bar over hole (${hc},${hr}); pulling (${bc},${br}) keeps it open` : `FAILED: wrong pin leaves hole ${wrong ? 'open' : '?'}, right pin ${right ? 'open' : 'blocked'}`;
  }
  if (st.lv === 61) {
    const [tc, tr] = sh(T.holes[0].at), [pc, pr] = sh(T.pins[1]);
    const bb = new Board(Matter, level, { quiet: true });
    const trap = bb.holes.find(o => o.x === gx(tc) && o.y === gy(tr));
    const pull = cellScrew(bb, pc, pr), bar = pull && pull.pins[0] && pull.pins[0].plank;
    if (!trap || !bar || !bb.validHole(trap)) return 'FAILED: trap hole not usable at the start';
    const mover = bb.screws.find(s => bb.canLift(s) && !s.pins.some(q => q.plank === bar));
    if (!mover) return 'FAILED: nothing to put in the trap';
    bb.move(mover, trap);
    const out = bb.holes.find(o => bb.validHole(o) && bb.checkHole(o).length === 0);
    if (!out) return 'FAILED: no hole to release the bar';
    bb.move(cellScrew(bb, pc, pr), out);
    for (let t = 0; t < 2400; t++) bb.step();
    const ts = cellScrew(bb, tc, tr);
    const caught = bar.alive && bb.pinCount(bar) === 1 && ts && bb.dist(bar, ts.x, ts.y) < SCREW_R + 3;
    return caught ? `ok: a screw in hole (${tc},${tr}) catches the swinging bar` : 'FAILED: the bar does not catch on the trap screw';
  }
  return null;
}

// ---- main -----------------------------------------------------------------------------------------------
if (!isMainThread) {
  parentPort.on('message', lv => {
    try {
      if (typeof lv === 'object') {                    // --remeasure: replay a finished level with the current physics
        const R = recipe(lv.lv), r = rng(SEED * 7919 + lv.lv), st = lv.stat;
        const ev = measure(lv.level, r, R.band, R.target, []);
        const b = new Board(Matter, lv.level, { quiet: true });
        parentPort.postMessage({ lv: lv.lv, ev, solvable: ev.wins >= 1, hidden: b.screws.filter(s => s.over.size).length, prev: st.rate, fall: fallTest(lv.level) });
        return;
      }
      parentPort.postMessage(makeSlot(lv));
    } catch (e) { parentPort.postMessage({ error: String(e && e.message || e), lv }); }
  });
} else {
  if (ARGS.includes('--report')) {                     // rewrite levels-report.md from levels-report.json
    const rep = JSON.parse(readFileSync(new URL('./levels-report.json', import.meta.url), 'utf8'));
    writeFileSync(new URL('./levels-report.md', import.meta.url), reportMd(rep.summary, rep.levels));
    process.exit(0);
  }
  if (ARGS.includes('--remeasure')) {                  // replay all levels with the current physics, update the report
    const { LEVELS } = await import('../src/levels.js');
    const rep = JSON.parse(readFileSync(new URL('./levels-report.json', import.meta.url), 'utf8'));
    const queue = rep.levels.map(st => ({ lv: st.lv, level: LEVELS[st.lv - 1], stat: st })), out = [];
    await new Promise(done => {
      let running = 0;
      for (let w = 0; w < Math.min(cpus().length, queue.length); w++) {
        const wk = new Worker(new URL(import.meta.url), { argv: [] });
        const next = () => { if (!queue.length) { wk.terminate(); if (--running === 0) done(); return; } wk.postMessage(queue.shift()); };
        wk.on('message', m => { out.push(m); if (m.error) console.log('L' + m.lv, m.error); else console.log(`L${m.lv} ${Math.round(m.prev * 100)}% -> ${Math.round(m.ev.rate * 100)}% (${m.ev.wins}/${m.ev.games})${m.fall !== null ? ' JAMS' : ''}`); next(); });
        running++; next();
      }
    });
    for (const m of out) {
      if (m.error) continue;
      const st = rep.levels[m.lv - 1], R = recipe(m.lv);
      Object.assign(st, { rate: +m.ev.rate.toFixed(3), wins: m.ev.wins, games: m.ev.games, moves: m.ev.best, solveTime: m.ev.solveTime && +m.ev.solveTime.toFixed(1) });
      stamp(LEVELS[m.lv - 1], m.ev); st.par = LEVELS[m.lv - 1].par; st.time = LEVELS[m.lv - 1].time;
      st.inBand = st.rate >= R.band[0] && st.rate <= R.band[1];
      const edge = Math.min(st.rate - R.band[0], R.band[1] >= 0.99 ? 1 : R.band[1] - st.rate);
      st.barely = st.inBand && (edge < (R.band[1] - R.band[0]) * 0.1 || st.wins < 3);
      if ([6, 25, 31, 35, 61, 71, 81].includes(m.lv) && m.lv !== 25 && m.lv !== 71) st.mechanicCheck = mechanicCheck(st, LEVELS[m.lv - 1]);
    }
    const S = rep.levels, sum = rep.summary;
    sum.inBand = S.filter(s => s.inBand).length; sum.barely = S.filter(s => s.barely).map(s => s.lv); sum.outside = S.filter(s => !s.inBand).map(s => s.lv);
    for (const c of sum.chapters) { const g = S.filter(s => s.chapter === c.n); c.avg = g.reduce((a, s) => a + s.rate, 0) / g.length; c.boss = g[9].rate; c.start = (g[0].rate + g[1].rate) / 2; }
    sum.nextChapterStartsEasierThanBoss = sum.chapters.every((c, i) => i === sum.chapters.length - 1 || sum.chapters[i + 1].start > c.boss);
    sum.remeasured = 'bot win rates re-measured with the current physics (tipping + contact-angle friction)';
    writeFileSync(new URL('./levels-report.json', import.meta.url), JSON.stringify(rep, null, 1));
    writeFileSync(new URL('./levels-report.md', import.meta.url), reportMd(sum, S));
    const src = readFileSync(new URL('../src/levels.js', import.meta.url), 'utf8');
    writeFileSync(new URL('../src/levels.js', import.meta.url), src.slice(0, src.indexOf('export const LEVELS')) + `export const LEVELS = ${JSON.stringify(LEVELS)};\n`);
    console.log(JSON.stringify({ inBand: sum.inBand, outside: sum.outside, unsolved: out.filter(m => !m.error && !m.solvable).map(m => m.lv) }));
    process.exit(0);
  }
  if (flag('dump')) {                                   // debug: first candidate that passes the static checks
    const lv = +flag('dump'), R = recipe(lv), T = TEMPLATES[R.template];
    const knobs = { filler: T.fixed ? 0 : Math.max(0, R.planks[0] - T.strokes.length) + 1, holes: T.fixed ? (T.holes || []).length : R.holes[0], shade: +(flag('shade') ?? 1), share: +(flag('share') ?? 1), screwT: Math.round((R.screws[0] + R.screws[1]) / 2), swaps: 1, mirror: false };
    for (let tryN = 1; tryN < 40; tryN++) {
      const r = rng(SEED * 100003 + lv * 1009 + tryN), c = build(R, r, knobs);
      if (c.fail || checkScrewsAndClearance(c.level, c.meta.hidden) || fallTest(c.level) !== null) continue;
      writeFileSync('/tmp/dump.json', JSON.stringify(c.level));
      const b = new Board(Matter, c.level, { quiet: true });
      console.log(JSON.stringify(c.level));
      console.log('pins per screw', b.screws.map(s => s.pins.length).join(' '), 'planks', c.level.planks.length, 'screws', c.level.screws.length);
      const ev = measure(c.level, r, [0, 1], 0.5, c.meta.hidden); console.log('bot', ev.wins, '/', ev.games);
      break;
    }
    process.exit(0);
  }
  if (TRY) {
    const results = await Promise.all(TRY.map(lv => new Promise(res => {
      const wk = new Worker(new URL(import.meta.url), { argv: ARGS.filter(a => !a.startsWith('--try')) });
      wk.on('message', m => { wk.terminate(); res(m); }); wk.postMessage(lv);
    })));
    for (const m of results) {
      if (m.error) { console.log(`L${m.lv} FAILED: ${m.error}`); continue; }
      const s = m.stat;
      if ([6, 25, 31, 35, 61, 71, 81].includes(s.lv)) s.mechanicCheck = mechanicCheck(s, m.level);
      console.log(`L${s.lv} ${s.template} planks=${s.planks} layers=${s.layers} screws=${s.screws} pins=${s.pins} holes=${s.holes} bot=${Math.round(s.rate * 100)}% (${s.wins}/${s.games}) band=${Math.round(s.band[0] * 100)}-${Math.round(s.band[1] * 100)} ${s.inBand ? (s.barely ? 'BARELY' : 'ok') : 'OUTSIDE'} tries=${s.tries} fixes=${JSON.stringify(s.fixes)} ${s.mechanicCheck || ''}`);
      const reasons = {}; for (const x of s.rejected) { const k = x.reason.slice(0, 70); reasons[k] = (reasons[k] || 0) + 1; }
      console.log('   rejected:', JSON.stringify(reasons));
    }
    writeFileSync('/tmp/try-levels.json', JSON.stringify(results.map(m => m.level)));
    writeFileSync('/tmp/try-results.json', JSON.stringify(results.filter(m => !m.error)));
    process.exit(0);
  }
  const PART = new URL('./.levelgen-partial.jsonl', import.meta.url);
  const made = new Map();
  const slots = [];
  for (let lv = 1; lv <= COUNT; lv++) {
    if (ONLY_SLOT && lv !== ONLY_SLOT) continue;
    if (ONLY_CH && Math.ceil(lv / 10) !== ONLY_CH) continue;
    slots.push(lv);
  }
  // keep the other slots from the current files when rebuilding part of the set
  if (ONLY_SLOT || ONLY_CH) {
    const { LEVELS } = await import('../src/levels.js');
    const rep = JSON.parse(readFileSync(new URL('./levels-report.json', import.meta.url), 'utf8'));
    for (const st of rep.levels) if (!slots.includes(st.lv)) made.set(st.lv, { level: LEVELS[st.lv - 1], stat: st });
  } else if (existsSync(PART)) for (const line of readFileSync(PART, 'utf8').split('\n')) {
    if (!line) continue;
    const r = JSON.parse(line);
    if (r.seed === SEED && r.v === 7) made.set(r.stat.lv, r);
  }
  const queue = slots.filter(lv => !made.has(lv) || ONLY_SLOT || ONLY_CH), failed = [];
  const t0 = Date.now();
  const workers = Math.min(cpus().length, queue.length);
  if (workers) await new Promise((finish, fail) => {
    let running = 0;
    for (let w = 0; w < workers; w++) {
      const wk = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
      const next = () => { if (!queue.length) { wk.terminate(); if (--running === 0) finish(); return; } wk.postMessage(queue.shift()); };
      wk.on('message', res => {
        if (res.error) { console.log(`slot ${res.lv} FAILED: ${res.error}`); failed.push(res.lv); next(); return; }
        made.set(res.stat.lv, res);
        if (!ONLY_SLOT && !ONLY_CH) appendFileSync(PART, JSON.stringify({ seed: SEED, v: 7, ...res }) + '\n');
        const s = res.stat;
        console.log(`L${s.lv} ${s.template}${s.boss ? ' (boss)' : ''} planks=${s.planks} screws=${s.screws} pins=${s.pins} holes=${s.holes} bot=${Math.round(s.rate * 100)}% band=${Math.round(s.band[0] * 100)}-${Math.round(s.band[1] * 100)}% ${s.inBand ? (s.barely ? 'BARELY' : 'ok') : 'OUTSIDE'} tries=${s.tries} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
        next();
      });
      running++; next();
    }
  });

  if (failed.length) { console.log('FAILED slots (nothing written):', failed.join(', '), '- rerun to retry them (finished slots are kept)'); process.exit(1); }
  const levels = [], stats = [];
  for (let lv = 1; lv <= COUNT; lv++) { const m = made.get(lv); if (!m) throw new Error(`slot ${lv} missing`); levels.push(m.level); stats.push(m.stat); }
  // designed mechanics: check the drip levels really behave as intended
  for (const st of stats) if ([6, 25, 31, 35, 61, 71, 81].includes(st.lv)) st.mechanicCheck = mechanicCheck(st, levels[st.lv - 1]);
  // curve: chapter averages fall; inside each chapter x1-x2 easy, boss hardest; next chapter starts easier than the boss
  const ch = CHAPTERS.map(c => { const g = stats.filter(s => s.chapter === c.n); return { n: c.n, theme: c.theme, avg: g.reduce((a, s) => a + s.rate, 0) / g.length, boss: g[9].rate, start: (g[0].rate + g[1].rate) / 2 }; });
  const sawtooth = ch.every((c, i) => i === ch.length - 1 || ch[i + 1].start > c.boss);
  const summary = {
    levels: levels.length, inBand: stats.filter(s => s.inBand).length, barely: stats.filter(s => s.barely).map(s => s.lv), outside: stats.filter(s => !s.inBand).map(s => s.lv),
    nextChapterStartsEasierThanBoss: sawtooth, hiddenScrewFixes: stats.reduce((a, s) => a + (s.fixes ? s.fixes.holeInCover + s.fixes.moved : 0), 0),
    rejectedSeeds: stats.reduce((a, s) => a + (s.rejected ? s.rejected.length : 0), 0), seconds: Math.round((Date.now() - t0) / 1000), chapters: ch,
  };
  writeFileSync(new URL('../src/levels.js', import.meta.url),
    `// Generated by tools/levelgen.mjs from tools/templates.mjs: 10 chapters x 10 levels (see tools/levels-report.md).\n` +
    `// planks: bottom to top. pts/holes are grid cells (col 0-8, row 0-10). screws: [col, row, owning plank].\n` +
    `// Modes and limits come from src/modes.js; slack (optional) = extra moves the solver needed on a Move level.\n` +
    `export const LEVELS = ${JSON.stringify(levels)};\n`);
  writeFileSync(new URL('./levels-report.json', import.meta.url), JSON.stringify({ summary, levels: stats }, null, 1));
  writeFileSync(new URL('./levels-report.md', import.meta.url), reportMd(summary, stats));
  if (!ONLY_SLOT && !ONLY_CH) writeFileSync(PART, '');
  console.log('wrote', levels.length, 'levels', JSON.stringify({ ...summary, chapters: undefined }));
}

function reportMd(sum, stats) {
  const pct = x => (x * 100 < 10 ? (x * 100).toFixed(1) : Math.round(x * 100)) + '%';
  let md = `# Level report\n\nSeed ${SEED}. 10 chapters x 10 levels from hand-authored templates (tools/templates.mjs); every slot keeps its template and band (no sorting).\n\n`;
  md += `Modes repeat every 10 levels: x1-x3 Time, x4-x5 Move, x6-x8 Time, x9-x0 Move. Time limit = clamp(40 s + 12 s per plank, 1:00, 4:00); move limit = max(screws + max(2, round(screws x 0.3)), 3 per plank) (+ slack where the solver needed it). Solver = src/solver.js from the start, capped at the move limit on Move levels (tools/modecheck.mjs).\n\nChecks per level: no hidden screws, clearance ≥ ${CLEAR} px at load, every plank falls off, the bot clears it at least twice without boosters, no lock holes, bot win rate inside the slot's band.\n\n`;
  md += `- Levels inside their band: **${sum.inBand}/100**${sum.outside.length ? ` (outside: ${sum.outside.join(', ')})` : ''}\n`;
  md += `- Barely inside (within 10% of the band edge, or only 2 wins): ${sum.barely.length ? sum.barely.join(', ') : 'none'}\n`;
  md += `- Each chapter starts easier than the previous boss: **${sum.nextChapterStartsEasierThanBoss ? 'yes' : 'NO'}**\n`;
  md += `- Hidden-screw fixes applied while building: ${sum.hiddenScrewFixes}\n- Rejected seeds: ${sum.rejectedSeeds}\n\n`;
  md += `| Chapter | Theme | x1-x2 | Average | Boss |\n|---|---|---|---|---|\n`;
  for (const c of sum.chapters) md += `| ${c.n} | ${c.theme} | ${pct(c.start)} | ${pct(c.avg)} | ${pct(c.boss)} |\n`;
  md += `\nScrews are shared Poki-style (one screw through a stack pins every plank in it): "Pins" counts screw-plank pins (the chapter's "screws" range), "Screws" the screws themselves.\n`;
  md += `\n## Levels\n\n| Level | Template | Boss | Planks | Layers | Screws | Pins | Free holes | Mode | Limit | Solver | Bot win rate | Band | Games | Hidden-screw fixes | Mechanic | Seed | Rejected seeds |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const s of stats) {
    const fx = s.fixes ? `${s.fixes.holeInCover} hole(s) in covering plank, ${s.fixes.moved} screw(s) moved` : '—';
    const flagTxt = s.inBand ? (s.barely ? ' ⚠ barely' : '') : ' ✗ outside';
    const mech = s.mechanic ? `${s.mechanic}${s.mechanicCheck ? ` (${s.mechanicCheck})` : ''}` : '';
    const rej = (s.rejected || []).map(x => `${x.seed}: ${x.reason}`).join('<br>');
    md += `| ${s.lv} | ${s.template}${s.breather ? ' (breather)' : ''} | ${s.boss ? 'boss' : ''} | ${s.planks} | ${s.layers} | ${s.screws} | ${s.pins ?? '—'}${s.pinsInRange === false ? ' (outside range)' : ''} | ${s.holes}${s.hiddenHoles ? ` (${s.hiddenHoles} hidden)` : ''}${s.holesInRange === false ? ' (1 above range: needed to be solvable)' : ''} | ${s.mode || '—'} | ${s.mode === 'move' ? `${s.limit} moves${s.slack ? ` (+${s.slack} slack)` : ''}` : s.limit ? `${Math.floor(s.limit / 60)}:${String(s.limit % 60).padStart(2, '0')}` : '—'} | ${s.solver ? `${s.solver}${s.solverMoves != null ? ` (${s.solverMoves} moves)` : ''}` : '—'} | ${pct(s.rate)} (${s.wins}/${s.games})${flagTxt} | ${pct(s.band[0])}–${pct(s.band[1])} | ${s.games} | ${fx} | ${mech} | ${s.seed} | ${rej || '—'} |\n`;
  }
  // the 1.0.3 levels with hidden screws, and what happened to them
  try {
    const old = JSON.parse(readFileSync(new URL('./hidden-screws-1.0.3.json', import.meta.url), 'utf8'));
    md += `\n## Hidden screws in 1.0.3 and how they were fixed\n\n${old.length} of the 100 levels of 1.0.3 had ${old.reduce((a, o) => a + o.n, 0)} screws drawn under a plank they didn't pin. `;
    md += `All 100 levels were rebuilt from templates, so none of those layouts is kept. The new levels can't have a hidden screw: every screw is owned by the topmost plank over its spot, `;
    md += `and every plank under it gets a hole there and is pinned too (fix 1, "hole in covering plank" in the table above); a screw whose preferred spot is at another plank's edge goes to another clean spot on its plank (fix 2, "screw moved"); `;
    md += `a filler plank that would leave a plank without clean spots is not placed (fix 3). checklevels.mjs confirms 0 hidden screws.\n\n| 1.0.3 level | Hidden screws | Where (cell, owner, covering plank) |\n|---|---|---|\n`;
    for (const o of old) md += `| ${o.lv} | ${o.n} | ${o.hid.join('; ')} |\n`;
  } catch { /* no 1.0.3 list */ }
  return md;
}
