// npm test — plays every level's recorded solve (at ×1 and ×8) and checks the rules from the
// requirements doc's test cases. Fails (exit 1) if any level can't be finished or any rule breaks.
import { readFileSync, readdirSync } from "node:fs";
import levelsJson from "../src/levels/levels.json";
import { World } from "../src/sim/world";
import { replay, emptyInput } from "../src/sim/tape";
import { TILE, type LevelDef, type CharInput } from "../src/sim/types";
import { Progress } from "../src/game/progress";

const levels = levelsJson as LevelDef[];
let fails = 0, passes = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passes++; console.log(`  ok   ${name}`); }
  else { fails++; console.log(`  FAIL ${name} ${detail}`); }
}

// ---------- every level ----------
console.log("Levels (recorded solves):");
for (const lv of levels) {
  const a = replay(lv, lv.solve, undefined, 1);
  const b = replay(lv, lv.solve, undefined, 8);
  check(`${lv.id} ${lv.name}: won at ×1 and ×8, ${a.stars}/3 stars, ${(a.frame / 60).toFixed(1)} s`,
    a.status === "won" && b.status === "won" && a.frame === b.frame && a.stars === b.stars, `${a.status}/${b.status}`);
  check(`${lv.id} has 3 stars, an exit, a hint`, lv.stars.length === 3 && !!lv.exit && lv.hint.length > 0);
}

// ---------- rule tests on small rooms ----------
function room(extra: Partial<LevelDef> = {}, rows?: string[]): LevelDef {
  const t = rows ?? Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(28) + "#"));
  return { id: "T", name: "t", tiles: t, spawns: { small: [2, 14], big: [6, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 }, stars: [], hint: "", solve: [], ...extra };
}
const I = (p: Partial<CharInput> = {}): CharInput => ({ ...emptyInput(), ...p });
function run(w: World, frames: number, f: (frame: number) => [CharInput, CharInput]) { for (let i = 0; i < frames; i++) w.step(f(i)); }

console.log("Rules:");
{ // 1. each character answers only to its own input
  const w = new World(room()); run(w, 10, () => [I(), I()]);
  const r0 = w.s.chars[1].x; run(w, 30, () => [I({ R: true }), I()]);
  check("1. Pip's keys move only Pip", w.s.chars[0].x > 64 + 30 && w.s.chars[1].x === r0);
}
{ // 2. small can't break walls or push big boxes; big can
  const lv = room({ breaks: [{ x: 4, y: 12, h: 3 }], boxes: [{ x: 9, y: 13, big: true }] });
  const w = new World(lv); run(w, 10, () => [I(), I()]);
  run(w, 40, (f) => [I({ R: true }), I()]);
  check("2a. Pip is stopped by a cracked wall", w.s.chars[0].x + w.s.chars[0].w <= 4 * TILE + 4);
  const wb = new World(room({ boxes: [{ x: 5, y: 13, big: true }] })); run(wb, 10, () => [I(), I()]);
  const bx = wb.s.boxes[0].x; run(wb, 60, () => [I({ R: true }), I()]);
  check("2b. Pip can't push a big crate", wb.s.boxes[0].x === bx);
  const wr = new World(room({ boxes: [{ x: 10, y: 13, big: true }], spawns: { small: [2, 14], big: [8, 14] } })); run(wr, 10, () => [I(), I()]);
  const bx2 = wr.s.boxes[0].x; run(wr, 60, () => [I(), I({ R: true })]);
  check("2c. Rumble pushes a big crate", wr.s.boxes[0].x > bx2 + 20);
  const wk = new World(room({ breaks: [{ x: 8, y: 12, h: 3 }], spawns: { small: [2, 14], big: [7, 14] } })); run(wk, 10, () => [I(), I()]);
  run(wk, 30, (f) => [I(), I({ R: f < 3, K: f > 5 && f < 8 })]);
  check("2d. Rumble's kick breaks a cracked wall", wk.s.breaks[0].broken);
}
{ // 3. boxes can be stood on; stacks are stable
  const w = new World(room({ boxes: [{ x: 10, y: 14 }, { x: 10, y: 13 }] })); run(w, 120, () => [I(), I()]);
  check("3a. stacked boxes stay put", w.s.boxes[0].y === 14 * TILE && w.s.boxes[1].y === 13 * TILE && w.s.boxes[1].x === 10 * TILE);
  const w2 = new World(room({ boxes: [{ x: 4, y: 14 }] })); run(w2, 10, () => [I(), I()]);
  run(w2, 60, (f) => [I({ R: f < 40, J: f < 25 }), I()]);
  check("3b. Pip can stand on a box", w2.s.chars[0].y + w2.s.chars[0].h === 14 * TILE || w2.s.chars[0].x > 5 * TILE);
}
{ // 4. a button holds its door only while pressed
  const lv = room({ doors: [{ id: "d", x: 15, y: 12, h: 3 }], buttons: [{ x: 4, y: 14, links: ["d"] }], spawns: { small: [2, 14], big: [8, 14] } });
  const w = new World(lv); w.s.chars[0].x = 4 * TILE + 6; run(w, 60, () => [I(), I()]);
  const openWhile = w.s.doors[0].open;
  run(w, 90, () => [I({ R: true }), I()]);
  check("4. door opens on the button and closes after leaving it", openWhile >= 96 && w.s.pressed[0] === false && w.s.doors[0].open === 0, `open ${openWhile} → ${w.s.doors[0].open}`);
  const lh = room({ doors: [{ id: "d", x: 15, y: 12, h: 3 }], buttons: [{ x: 4, y: 14, heavy: true, links: ["d"] }] });
  const wh = new World(lh); wh.s.chars[0].x = 4 * TILE + 6; run(wh, 60, () => [I(), I()]);
  check("4b. Pip alone can't hold a heavy button", wh.s.pressed[0] === false);
}
{ // 5. guards see inside the cone with no wall between
  const seen = new World(room({ guards: [{ x: 10, y: 14, face: -1 }] })); run(seen, 5, () => [I(), I()]);
  check("5a. a character in the flashlight is seen", seen.s.status === "caught");
  const rows = Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(28) + "#").split(""));
  for (let y = 1; y < 15; y++) rows[y][8] = "#";
  const hid = new World(room({ guards: [{ x: 11, y: 14, face: -1 }] }, rows.map((r) => r.join("")))); run(hid, 30, () => [I(), I()]);
  check("5b. a wall between hides you", hid.s.status === "play");
  const back = new World(room({ guards: [{ x: 3, y: 14, face: -1 }], spawns: { small: [8, 14], big: [12, 14] } })); run(back, 30, () => [I(), I()]);
  check("5c. behind the watchman you are safe", back.s.status === "play");
}
{ // 6. win only with both in the exit
  const lv = room({ spawns: { small: [26, 14], big: [6, 14] } });
  const w = new World(lv); run(w, 30, () => [I(), I()]);
  check("6a. one character in the exit is not a win", w.s.status === "play" && w.s.chars[0].inExit);
  const w2 = new World(room({ spawns: { small: [26, 14], big: [26, 14] } })); run(w2, 30, () => [I(), I()]);
  check("6b. both inside wins", w2.s.status === "won");
}
{ // 7. stars count once; best is saved. 10. progress survives a reload
  const p = new Progress();
  const r1 = p.complete("L01", 2, false);
  const r2 = p.complete("L01", 1, false);
  const r3 = p.complete("L01", 3, false);
  check("7. stars count once, best kept, coins only for new stars", p.stars("L01") === 3 && r1.coins === 30 && r2.coins === 0 && r3.coins === 5, JSON.stringify([r1, r2, r3]));
  const again = Progress.from(JSON.parse(JSON.stringify(p.data)));
  check("10. progress survives a save/load round trip", again.stars("L01") === 3 && again.isOpen("L02", ["L01", "L02"]));
}
{ // 8. 20 levels + a bonus level that opens only with every star
  const main = levels.filter((l) => !l.bonus).map((l) => l.id);
  check("8a. 20 main levels and one bonus level, last", main.length === 20 && levels.length === 21 && !!levels[20].bonus && new Set(levels.map((l) => l.id)).size === 21);
  const p = new Progress();
  main.forEach((id, i) => p.complete(id, i === 5 ? 2 : 3, false));
  const before = p.bonusOpen(main);
  p.complete(main[5], 3, false);
  check("8b. bonus opens only with all 60 stars", !before && p.bonusOpen(main) && p.totalStars() === 60);
  const sk = new Progress(); main.forEach((id) => sk.complete(id, 0, true));
  check("8c. skipping every level does not open the bonus", !sk.bonusOpen(main) && sk.isOpen(main[19], main));
}
{ // crates block the flashlight; Pip behind a crate is hidden, in the open he is seen
  const lv = room({ guards: [{ x: 21, y: 14, face: -1 }], boxes: [{ x: 11, y: 14 }], spawns: { small: [10, 14], big: [2, 14] } });
  const w = new World(lv); run(w, 10, () => [I(), I()]);
  run(w, 200, () => [I({ R: w.s.boxes[0].x < 18 * TILE }), I()]);
  check("11a. Pip pushing a crate ahead is hidden from the watchman", w.s.status === "play" && w.s.chars[0].x > 16 * TILE, `${w.s.status} x=${w.s.chars[0].x}`);
  const w2 = new World(room({ guards: [{ x: 21, y: 14, face: -1 }], spawns: { small: [10, 14], big: [2, 14] } })); run(w2, 10, () => [I(), I()]);
  run(w2, 200, () => [I({ R: true }), I()]);
  check("11b. without the crate Pip is seen", w2.s.status === "caught");
}
{ // a lift with no button travels by itself; a held lift is a bridge
  const rows = Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(28) + "#").split(""));
  for (let x = 5; x <= 7; x++) rows[15][x] = ".";
  const w = new World(room({ lifts: [{ id: "L", x: 5, y: 15, w: 3, y2: 9 }] }, rows.map((r) => r.join(""))));
  let top = false; for (let i = 0; i < 600; i++) { w.step([I(), I()]); if (w.s.lifts[0].y === 9 * TILE) top = true; }
  check("lift with no button goes up and comes back by itself", top && w.s.lifts[0].y !== 9 * TILE);
}
{ // 15. a switch latches: stepping on it flips the gate, stepping on it again flips it back
  const lv = room({ switches: [{ x: 8, y: 14, links: ["a", "b"] }], doors: [{ id: "a", x: 20, y: 12, h: 3 }, { id: "b", x: 22, y: 12, h: 3, inv: true }] });
  const w = new World(lv); run(w, 10, () => [I(), I()]);
  const shutAtStart = w.s.doors[0].open === 0 && w.s.doors[1].open === 3 * TILE;
  run(w, 200, () => [I({ R: w.s.chars[0].x < 11 * TILE }), I()]);
  check("15a. stepping on a switch opens its gate, and it stays open", shutAtStart && w.s.switched[0] && w.s.doors[0].open === 3 * TILE);
  check("15b. a reversed gate on the same switch closes", w.s.doors[1].open === 0);
  run(w, 200, () => [I({ L: w.s.chars[0].x > 5 * TILE }), I()]);
  check("15c. stepping on it again flips both back", !w.s.switched[0] && w.s.doors[0].open === 0 && w.s.doors[1].open === 3 * TILE);
}
{ // 16. glass: toys can't pass it, but the watchman sees through it
  const glassRoom = (c: string) => Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(14) + (y >= 12 ? c : ".") + ".".repeat(13) + "#"));
  const lv = (c: string) => room({ guards: [{ x: 21, y: 14, face: -1 }], spawns: { small: [11, 14], big: [2, 14] } }, glassRoom(c));
  const w = new World(lv("%")); run(w, 120, () => [I({ R: true }), I()]);
  check("16a. glass stops Pip", w.s.chars[0].x + w.s.chars[0].w <= 15 * TILE);
  check("16b. the watchman sees Pip through glass", w.s.status === "caught");
  const w2 = new World(lv("#")); run(w2, 120, () => [I({ R: true }), I()]);
  check("16c. behind a wall Pip stays hidden", w2.s.status === "play");
}
{ // 17. alarm watchman: runs to his bell; reaching it loses, a kick from behind or a shut gate stops him
  const alarm = (extra: Partial<LevelDef> = {}, big: [number, number] = [2, 14]) =>
    new World(room({ guards: [{ x: 21, y: 14, face: -1, bell: 27 }], spawns: { small: [11, 14], big }, ...extra }));
  const w = alarm(); run(w, 120, () => [I({ R: w.s.guards[0].mode !== "run" }), I()]);
  const ran = w.s.status === "play" && w.s.guards[0].mode === "run";
  run(w, 240, () => [I(), I()]);
  check("17a. seen by an alarm watchman: he runs for the bell, and ringing it loses", ran && w.s.status === "caught" && !!w.s.caught?.alarm);
  const wk = alarm({}, [24, 14]); let kicked = false;
  run(wk, 400, () => { const g = wk.s.guards[0]; const k = !kicked && g.mode === "run" && g.x > 786; if (k) kicked = true; return [I({ R: g.mode !== "run" && !kicked }), I({ K: k })]; });
  check("17b. Rumble kicks him from behind on the way: no alarm", wk.s.status === "play" && wk.s.guards[0].mode === "ko");
  const wg = alarm({ doors: [{ id: "g", x: 25, y: 12, h: 3 }] }); run(wg, 500, () => [I({ R: wg.s.guards[0].mode !== "run" }), I()]);
  check("17c. a shut gate between him and the bell stops him", wg.s.status === "play" && wg.s.guards[0].mode === "run" && wg.s.guards[0].x + 12 <= wg.s.doors[0].x);
}
{ // skip after 5 fails
  const p = new Progress();
  for (let i = 0; i < 4; i++) p.fail("L03");
  const before = p.canSkip("L03"); p.fail("L03");
  check("skip is offered after 5 fails", !before && p.canSkip("L03"));
}

// 14. only pictures the game loads ship (walls, background, gates, lifts, buttons and the exit are painted in code)
{
  const src = readFileSync(new URL("../src/render/art.ts", import.meta.url), "utf8");
  const keys = [...(src.match(/ART_KEYS = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  const files = readdirSync(new URL("../public/art/", import.meta.url)).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)).sort();
  check("public/art holds exactly the pictures the game loads", keys.length > 0 && JSON.stringify(keys) === JSON.stringify(files));
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
