// Solve bot: runs a readable script for each character against the simulation and records
// the exact key presses it made. The result is the level's `solve` (replayed by ?autoplay and npm test).
//
// Commands (one queue per character; both queues run at the same time):
//   {go: col}                walk until the character's centre is over tile column `col` (or {goPx})
//   {jump: dir, hold?}       jump straight up (0) or left/right (-1/1); keeps the direction until landing
//   {jumpTo: col, hold?, late?} jump and steer to column `col` (after `late` frames of rising), land
//   {face: 1|-1}             tap a direction for one frame (turn around)
//   {kick: true}             Milo kicks
//   {chase: i}               Milo runs after watchman i and kicks him from behind as soon as he can
//   {wait: frames}           do nothing
//   {until: fn}              wait until fn(world) is true
//   {signal: "name"} / {after: "name"}   hand-over between the two characters

import { World } from "../src/sim/world";
import { Recorder, emptyInput } from "../src/sim/tape";
import { TILE, type CharInput, type LevelDef, type SolveEvent, type Who } from "../src/sim/types";

export type Cmd =
  | { go: number; tol?: number }
  | { goPx: number; tol?: number }
  | { jump: -1 | 0 | 1; hold?: number }
  | { jumpTo: number; hold?: number; tol?: number; late?: number }
  | { face: 1 | -1 }
  | { kick: true }
  | { chase: number }
  | { wait: number }
  | { until: (w: World) => boolean; label?: string }
  | { signal: string }
  | { after: string };

interface Run { q: Cmd[]; i: number; t: number; air: boolean; lastX?: number; still?: number }

export interface BotResult { events: SolveEvent[]; status: string; frame: number; stars: number; got: boolean[]; log: string[] }

export function runBot(level: LevelDef, scripts: [Cmd[], Cmd[]], maxFrames = 60 * 200): BotResult {
  const w = new World(level);
  const rec = new Recorder();
  const signals = new Set<string>();
  const runs: Run[] = [{ q: scripts[0], i: 0, t: 0, air: false }, { q: scripts[1], i: 0, t: 0, air: false }];
  const log: string[] = [];

  const trace = process.env.TRACE ? process.env.TRACE.split(",").map(Number) : null;
  while (w.s.status === "play" && w.s.frame < maxFrames) {
    if (trace && w.s.frame >= trace[0] && w.s.frame <= trace[1] && w.s.frame % (trace[2] ?? 10) === 0) {
      const f = (c: typeof w.s.chars[0]) => `${c.who ? "M" : "T"}(${c.x},${c.y} v${c.vx.toFixed(0)},${c.vy.toFixed(0)}${c.grounded ? " g" : ""})`;
      console.log(`f${w.s.frame} ${f(w.s.chars[0])} ${f(w.s.chars[1])} doors ${w.s.doors.map((d) => d.open.toFixed(0))} lifts ${w.s.lifts.map((l) => l.y)} pressed ${w.s.pressed} boxes ${w.s.boxes.map((b) => b.x + "," + b.y)} guards ${w.s.guards.map((g) => g.x + g.mode[0] + g.face)} snakes ${w.s.snakes.map((n) => n.x + "," + n.y + n.mode[0])} sw ${w.s.switched} cmd P#${runs[0].i} R#${runs[1].i}`);
    }
    const inp: [CharInput, CharInput] = [emptyInput(), emptyInput()];
    for (const who of [0, 1] as Who[]) {
      const r = runs[who];
      for (let guard = 0; guard < 8 && r.i < r.q.length; guard++) {
        const out = drive(w, who, r, signals, inp[who]);
        if (out === "busy") break;
        log.push(`f${w.s.frame} ${who ? "M" : "T"} done #${r.i} ${JSON.stringify(r.q[r.i], (k, v) => (typeof v === "function" ? "fn" : v))}`);
        r.i++; r.t = 0; r.air = false; r.still = 0; r.lastX = undefined;
        Object.assign(inp[who], emptyInput());
      }
      if (r.i < r.q.length && r.t > 60 * 30) throw new Error(`${level.id}: ${who ? "Milo" : "Toto"} stuck on command #${r.i} ${JSON.stringify(r.q[r.i])} at frame ${w.s.frame}\n${log.slice(-6).join("\n")}`);
    }
    rec.record(w.s.frame, inp);
    w.step(inp);
  }
  // release everything at the end so the tape is tidy
  rec.record(w.s.frame, [emptyInput(), emptyInput()]);
  return { events: rec.events, status: w.s.status, frame: w.s.frame, stars: w.starCount(), got: [...w.s.stars], log };
}

function drive(w: World, who: Who, r: Run, signals: Set<string>, out: CharInput): "busy" | "done" {
  const c = w.s.chars[who];
  const cmd = r.q[r.i];
  const cx = c.x + c.w / 2;
  r.t++;
  if ("go" in cmd || "goPx" in cmd) {
    const target = "go" in cmd ? cmd.go * TILE + TILE / 2 : cmd.goPx;
    const tol = cmd.tol ?? 2;
    const d = target - cx;
    if (Math.abs(d) <= tol && Math.abs(c.vx) < 15 && c.grounded) return "done";
    // pressed against a wall (e.g. Rumble is wider than a tile): stop after 20 frames without progress
    r.still = c.x === r.lastX && c.grounded ? (r.still ?? 0) + 1 : 0;
    r.lastX = c.x;
    if (r.still > 20) return "done";
    const brake = Math.abs(c.vx) * Math.abs(c.vx) / (2 * 2000) + 1;
    if (Math.abs(d) > tol && !(Math.sign(c.vx) === Math.sign(d) && Math.abs(d) < brake)) { if (d > 0) out.R = true; else out.L = true; }
    return "busy";
  }
  if ("jump" in cmd) {
    const hold = cmd.hold ?? 30;
    if (r.t <= hold) out.J = true;
    if (cmd.jump > 0) out.R = true; else if (cmd.jump < 0) out.L = true;
    if (!c.grounded && r.t > 1) r.air = true; // (a freshly spawned character is not grounded yet)
    if (r.air && c.grounded) return "done";
    if (r.t > 4 && !r.air && c.grounded && r.t > 10) return "done"; // jump did not happen (blocked)
    return "busy";
  }
  if ("jumpTo" in cmd) {
    const hold = cmd.hold ?? 30;
    const target = cmd.jumpTo * TILE + TILE / 2;
    const tol = cmd.tol ?? 3;
    if (r.t <= hold) out.J = true;
    const d = target - cx;
    if (Math.abs(d) > tol && r.t > (cmd.late ?? 0)) { if (d > 0) out.R = true; else out.L = true; }
    if (!c.grounded && r.t > 1) r.air = true; // (a freshly spawned character is not grounded yet)
    if (r.air && c.grounded) return "done";
    if (r.t > 20 && !r.air) return "done";
    return "busy";
  }
  if ("face" in cmd) {
    if (r.t === 1) { if (cmd.face > 0) out.R = true; else out.L = true; return "busy"; }
    return "done";
  }
  if ("kick" in cmd) {
    if (r.t <= 2) { out.K = true; return "busy"; }
    return c.kickT === 0 ? "done" : "busy";
  }
  if ("chase" in cmd) {
    const g = w.s.guards[cmd.chase];
    if (g.mode === "ko") return c.kickT === 0 ? "done" : "busy";
    const d = g.x - cx;
    const front = c.face > 0 ? c.x + c.w : c.x;
    const gap = c.face > 0 ? g.x - 12 - front : front - (g.x + 12);
    if (g.face === c.face && Math.sign(d) === c.face && gap < 14 && c.kickT === 0 && c.kickCd === 0) out.K = true;
    if (Math.abs(d) > 30) { if (d > 0) out.R = true; else out.L = true; }
    return "busy";
  }
  if ("wait" in cmd) return r.t >= cmd.wait ? "done" : "busy";
  if ("until" in cmd) return cmd.until(w) ? "done" : "busy";
  if ("signal" in cmd) { signals.add(cmd.signal); return "done"; }
  if ("after" in cmd) return signals.has(cmd.after) ? "done" : "busy";
  return "done";
}
