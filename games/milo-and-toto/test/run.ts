// pnpm test — plays every room's recorded solve (at ×1 and ×8), checks the rules the rooms are built
// on, and plays the tempting wrong ideas of each room to make sure they do NOT win. Exit 1 on any failure.
import { World } from "../src/sim/world";
import { replay, emptyInput } from "../src/sim/tape";
import { TILE, type LevelDef, type CharInput } from "../src/sim/types";
import { levels, order, chapters } from "../src/levels/campaign";
import { mergeProgress, isOpen, emptyProgress, totalGems } from "../src/treasure/progress";
import { runBot, type Cmd } from "../tools/bot";

let fails = 0, passes = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passes++; console.log(`  ok   ${name}`); }
  else { fails++; console.log(`  FAIL ${name} ${detail}`); }
}

// ---------- every room ----------
console.log("Rooms (recorded solves):");
for (const lv of levels) {
  const a = replay(lv, lv.solve, undefined, 1);
  const b = replay(lv, lv.solve, undefined, 8);
  check(`${lv.id} ${lv.name}: won at ×1 and ×8 with ${a.stars}/3 gems in ${(a.frame / 60).toFixed(1)} s`,
    a.status === "won" && b.status === "won" && a.frame === b.frame && a.stars === 3 && b.stars === 3, `${a.status}/${b.status} ${a.stars}`);
  check(`${lv.id} has 3 gems, an exit, a first hint and bigger hints`, lv.stars.length === 3 && !!lv.exit && lv.hint.length > 0 && (lv.hints?.length ?? 0) >= 1);
  check(`${lv.id} is 30 × 17 tiles`, lv.tiles.length === 17 && lv.tiles.every((r) => r.length === 30));
}
check("every chapter room has a level", chapters.every((c) => c.rooms.every((id) => levels.some((l) => l.id === id))));

// ---------- rule tests on small rooms ----------
function room(extra: Partial<LevelDef> = {}, rows?: string[]): LevelDef {
  const t = rows ?? Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(28) + "#"));
  return { id: "T", name: "t", tiles: t, spawns: { small: [2, 14], big: [6, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 }, stars: [], hint: "", solve: [], ...extra };
}
const I = (p: Partial<CharInput> = {}): CharInput => ({ ...emptyInput(), ...p });
function run(w: World, frames: number, f: (frame: number) => [CharInput, CharInput]) { for (let i = 0; i < frames; i++) w.step(f(i)); }
const open = () => Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(28) + "#").split(""));

console.log("Rules:");
{ // reach: the numbers the rooms are designed on
  const peak = (who: 0 | 1) => {
    const w = new World(room()); run(w, 5, () => [I(), I()]);
    const y0 = w.s.chars[who].y; let min = y0;
    for (let i = 0; i < 70; i++) { w.step(who ? [I(), I({ J: true })] : [I({ J: true }), I()]); min = Math.min(min, w.s.chars[who].y); }
    return y0 - min;
  };
  const t = peak(0), m = peak(1);
  check(`Toto jumps 2 tiles but not 3 (${t} px)`, t > 64 && t < 96);
  check(`Milo jumps 1 tile but not 2 (${m} px)`, m > 32 && m < 64);
}
{ // stacking: Toto stands on Milo, never the other way round
  const w = new World(room({ spawns: { small: [10, 14], big: [10, 14] } }));
  w.s.chars[0].y = w.s.chars[1].y - 40; run(w, 40, () => [I(), I()]);
  check("Toto lands on Milo's head", w.s.chars[0].y + w.s.chars[0].h === w.s.chars[1].y);
  const v = new World(room({ spawns: { small: [10, 14], big: [10, 14] } }));
  v.s.chars[1].y = v.s.chars[0].y - 80; run(v, 60, () => [I(), I()]);
  check("Milo does not stand on Toto", v.s.chars[1].y + v.s.chars[1].h === 15 * TILE);
}
{ // weights
  const lv = room({ doors: [{ id: "d", x: 15, y: 12, h: 3 }], buttons: [{ x: 4, y: 14, heavy: true, links: ["d"] }] });
  const w = new World(lv); w.s.chars[0].x = 4 * TILE + 6; run(w, 30, () => [I(), I()]);
  check("Toto alone can't hold a heavy plate", w.s.pressed[0] === false);
  const m = new World({ ...lv, spawns: { small: [2, 14], big: [4, 14] } }); run(m, 30, () => [I(), I()]);
  check("Milo holds a heavy plate", m.s.pressed[0] === true);
  const b = new World({ ...lv, boxes: [{ x: 4, y: 13, big: true }], spawns: { small: [10, 14], big: [12, 14] } }); run(b, 30, () => [I(), I()]);
  check("a big stone holds a heavy plate", b.s.pressed[0] === true);
}
{ // pushing and kicking
  const wb = new World(room({ boxes: [{ x: 5, y: 13, big: true }] })); run(wb, 10, () => [I(), I()]);
  const bx = wb.s.boxes[0].x; run(wb, 60, () => [I({ R: true }), I()]);
  check("Toto can't push a big stone", wb.s.boxes[0].x === bx);
  const ws = new World(room({ boxes: [{ x: 4, y: 14 }] })); run(ws, 10, () => [I(), I()]);
  const sx = ws.s.boxes[0].x; run(ws, 40, () => [I({ R: true }), I()]);
  check("Toto pushes a small stone", ws.s.boxes[0].x > sx + 10);
  const wk = new World(room({ breaks: [{ x: 8, y: 12, h: 3 }], spawns: { small: [2, 14], big: [7, 14] } })); run(wk, 10, () => [I(), I()]);
  run(wk, 30, (f) => [I(), I({ R: f < 3, K: f > 5 && f < 8 })]);
  check("Milo's kick breaks a cracked wall", wk.s.breaks[0].broken);
  const wt = new World(room({ breaks: [{ x: 4, y: 12, h: 3 }] })); run(wt, 60, () => [I({ R: true }), I()]);
  check("Toto is stopped by a cracked wall", wt.s.chars[0].x + wt.s.chars[0].w <= 4 * TILE + 4);
  const kb = new World(room({ boxes: [{ x: 9, y: 14 }], spawns: { small: [2, 14], big: [6, 14] } })); run(kb, 10, () => [I(), I()]);
  run(kb, 40, () => [I(), I({ R: kb.s.chars[1].x + kb.s.chars[1].w < kb.s.boxes[0].x })]);
  const kx = kb.s.boxes[0].x; run(kb, 80, (f) => [I(), I({ K: f < 2 })]);
  const slid = (kb.s.boxes[0].x - kx) / TILE;
  check(`a kicked small stone slides about 4 tiles (${slid.toFixed(1)})`, slid > 3.5 && slid < 5);
}
{ // tunnels
  const rows = open(); for (let x = 8; x <= 14; x++) rows[13][x] = "#";
  const w = new World(room({ spawns: { small: [4, 14], big: [6, 14] } }, rows.map((r) => r.join("")))); run(w, 90, () => [I({ R: true }), I({ R: true })]);
  check("Toto fits a one-tile tunnel, Milo does not", w.s.chars[0].x > 9 * TILE && w.s.chars[1].x + w.s.chars[1].w <= 8 * TILE + 1);
}
{ // plates and levers
  const lv = room({ doors: [{ id: "d", x: 15, y: 12, h: 3 }], buttons: [{ x: 4, y: 14, links: ["d"] }], spawns: { small: [2, 14], big: [8, 14] } });
  const w = new World(lv); w.s.chars[0].x = 4 * TILE + 6; run(w, 60, () => [I(), I()]);
  const openWhile = w.s.doors[0].open; run(w, 90, () => [I({ R: true }), I()]);
  check("a plate holds its gate only while pressed", openWhile >= 96 && w.s.doors[0].open === 0);
  const sw = room({ doors: [{ id: "a", x: 15, y: 12, h: 3 }, { id: "b", x: 20, y: 12, h: 3, inv: true }], switches: [{ x: 4, y: 14, links: ["a", "b"] }], spawns: { small: [2, 14], big: [8, 14] } });
  const v = new World(sw); run(v, 40, () => [I({ R: true }), I()]); run(v, 80, () => [I({ R: true }), I()]);
  check("a lever stays flipped and works its two gates opposite ways", v.s.switched[0] && v.s.doors[0].open === 96 && v.s.doors[1].open === 0);
}
{ // watchmen (used from chapter 2)
  const seen = new World(room({ guards: [{ x: 10, y: 14, face: -1 }] })); run(seen, 5, () => [I(), I()]);
  check("a hero in the lantern light is seen", seen.s.status === "caught");
  const rows = open(); for (let y = 1; y < 15; y++) rows[y][8] = "#";
  const hid = new World(room({ guards: [{ x: 11, y: 14, face: -1 }] }, rows.map((r) => r.join("")))); run(hid, 30, () => [I(), I()]);
  check("a wall hides you", hid.s.status === "play");
  const back = new World(room({ guards: [{ x: 9, y: 14, face: 1 }], spawns: { small: [2, 14], big: [6, 14] } })); run(back, 5, () => [I(), I()]);
  run(back, 60, (f) => [I(), I({ R: f < 30, K: f > 40 && f < 43 })]);
  check("Milo knocks a watchman out from behind", back.s.guards[0].mode === "ko" && back.s.status === "play");
}

// ---------- wrong ideas must not win ----------
// Each room has one idea to find. These scripts play the tempting wrong idea; the room must stop it.
console.log("Wrong ideas (must not win):");
const byId = (id: string) => levels.find((l) => l.id === id)!;
function mustNotWin(id: string, what: string, scripts: [Cmd[], Cmd[]], frames = 60 * 60) {
  let status = "stuck";
  try { status = runBot(byId(id), scripts, frames).status; } catch { status = "stuck"; }
  check(`${id}: ${what}`, status !== "won", status);
}
const doorOpen = (i: number) => (w: World) => w.s.doors[i].open >= w.s.doors[i].h;
mustNotWin("1-1", "Toto alone can't get over the wall", [[{ go: 10 }, { jump: 1 }, { jump: 1 }, { go: 15 }, { go: 25 }], [{ wait: 600 }, { go: 26 }]]);
mustNotWin("1-2", "Milo on the second heavy plate himself leaves him behind", [
  [{ after: "a" }, { until: doorOpen(0) }, { go: 12 }, { jumpTo: 14 }, { go: 16 }, { go: 18 }, { jumpTo: 20 }, { go: 21 }, { signal: "l" }, { after: "in" }, { until: doorOpen(1) }, { go: 27 }],
  [{ go: 6 }, { signal: "a" }, { after: "l" }, { until: doorOpen(0) }, { goPx: 21 * TILE }, { until: (w) => w.s.boxes[0].x > 19 * TILE || w.s.boxes[0].y > 12 * TILE }, { go: 18 }, { signal: "in" }, { wait: 300 }, { go: 26 }],
]);
mustNotWin("1-3", "Toto waiting in the left room traps the team", [
  [{ go: 2 }, { signal: "f" }, { after: "r" }, { go: 2 }, { jump: 0 }, { go: 12 }, { wait: 200 }, { go: 22 }],
  [{ after: "f" }, { until: doorOpen(1) }, { go: 22 }, { signal: "r" }, { wait: 600 }],
]);
mustNotWin("1-4", "Toto can't take the stone through the tunnel himself", [
  [{ after: "k" }, { jumpTo: 4 }, { jumpTo: 1 }, { goPx: 4 * TILE + 26 }, { go: 6 }, { goPx: 6 * TILE + 26 }, { go: 2 }, { go: 1 }, { wait: 60 }, { go: 6 }, { go: 24 }],
  [{ goPx: 5 * TILE + 4 }, { face: -1 }, { kick: true }, { signal: "k" }, { go: 9 }, { wait: 900 }, { go: 25 }],
]);
mustNotWin("1-5", "Toto riding up first can't bring the lift back", [
  [{ go: 13 }, { signal: "on" }, { until: (w) => w.s.lifts[0].y === w.s.lifts[0].y2 }, { go: 17 }, { wait: 300 }, { go: 27 }],
  [{ go: 1 }, { after: "on" }, { wait: 400 }, { go: 13 }, { wait: 400 }],
]);

// ---------- saves ----------
console.log("Saves:");
{
  const a = mergeProgress({ schema: 5, cleared: ["1-1"], gems: { "1-1": 2 } }, { schema: 5, cleared: ["1-2"], gems: { "1-1": 3, "1-2": 1 } });
  check("saves merge: union of rooms, best gem count", a.cleared.includes("1-1") && a.cleared.includes("1-2") && a.gems["1-1"] === 3 && a.gems["1-2"] === 1);
  check("junk saves are ignored", mergeProgress("junk").cleared.length === 0 && mergeProgress({ gems: { "1-1": 99 } }).gems["1-1"] === 3);
  const p = emptyProgress();
  check("only the first room is open on a new save", isOpen(p, order[0]) && !isOpen(p, order[1]));
  p.cleared.push(order[0]);
  check("clearing a room opens the next", isOpen(p, order[1]) && !isOpen(p, order[2]));
  check("a cleared room stays open", isOpen({ schema: 5, cleared: [order[2]], gems: {} }, order[2]));
  check("?unlock opens every room", order.every((id) => isOpen(emptyProgress(), id, true)));
  p.gems[order[0]] = 2;
  check("gem total counts the best of each room", totalGems(p) === 2);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
