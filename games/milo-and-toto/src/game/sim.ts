// The game rules, with no drawing: a fixed 60 steps a second, the same inputs always give the same result.
// The tests (test/run.ts) play the level through this file alone.
import type { LevelDef, Rect } from "./level";

export const DT = 1 / 60;
export const G = 2200;
const MAX_FALL = 1000;
const CLIMB = 160;
const LADDER_REACH = 16;

export type Who = 0 | 1; // 0 = Milo (big), 1 = Toto (small)
export interface Kind { w: number; h: number; speed: number; jump: number }
export const KINDS: Record<Who, Kind> = {
  0: { w: 44, h: 72, speed: 180, jump: Math.sqrt(2 * G * 58) },  // Milo jumps about 58 px
  1: { w: 28, h: 50, speed: 220, jump: Math.sqrt(2 * G * 100) }, // Toto jumps about 100 px
};
const PUSH_SPEED = 100;

export interface Input { left: boolean; right: boolean; up: boolean; down: boolean }
export const noInput = (): Input => ({ left: false, right: false, up: false, down: false });

export interface Hero {
  who: Who; x: number; y: number; w: number; h: number;
  vx: number; vy: number; grounded: boolean; climb: number; face: 1 | -1;
  upWas: boolean; pushing: boolean; walkT: number; landT: number;
}
export interface Stone { x: number; y: number; w: number; h: number; vy: number }

export type Status = "play" | "won" | "zapped";
export type GameEvent = "jump" | "land" | "star" | "key" | "door" | "lever" | "zap" | "win" | "button-down" | "button-up" | "slabs-out" | "slabs-in";
/** Seconds the slabs take to slide all the way out, and back in. */
export const SLIDE_OUT = 0.9, SLIDE_IN = 0.6;
/** Seconds the gate takes to slide all the way up once the key unlocks it; heroes fit under it from GATE_PASS on. */
export const GATE_OPEN = 0.8, GATE_PASS = 0.55;

export interface State {
  frame: number;
  heroes: [Hero, Hero];
  stone: Stone;
  planksT: number;    // 0 inside the housings … 1 all the way out (only then solid)
  pressed: boolean;
  keyHeld: boolean;
  doorOpen: boolean;   // unlocked by the key
  doorT: number;       // 0 shut … 1 all the way up; solid until GATE_PASS
  laserOn: boolean;
  onLever: boolean[];  // which heroes were touching the lever last frame (a new touch flips it)
  stars: boolean[];
  status: Status;
}

const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const near = (a: number, b: number, e = 0.5) => Math.abs(a - b) <= e;

export class World {
  s: State;
  events: GameEvent[] = [];
  constructor(public level: LevelDef) { this.s = World.initial(level); }

  static initial(l: LevelDef): State {
    const hero = (who: Who, sp: { x: number; y: number }): Hero => {
      const k = KINDS[who];
      return { who, x: sp.x - k.w / 2, y: sp.y - k.h, w: k.w, h: k.h, vx: 0, vy: 0, grounded: true, climb: -1, face: 1, upWas: false, pushing: false, walkT: 0, landT: 0 };
    };
    return {
      frame: 0,
      heroes: [hero(0, l.spawn.milo), hero(1, l.spawn.toto)],
      stone: { ...l.stone, vy: 0 },
      planksT: 0, pressed: false, keyHeld: false, doorOpen: false, doorT: 0, laserOn: true, onLever: [false, false],
      stars: l.stars.map(() => false),
      status: "play",
    };
  }

  /** Every solid a hero (or the stone) can bump into right now. */
  solids(forStone: boolean, climbing: boolean): Rect[] {
    const l = this.level, s = this.s;
    const out: Rect[] = [...l.ground, ...l.blocks, ...l.housings.map((h) => h.rect)];
    if (!climbing) out.push(...l.ledges);
    if (s.planksT >= 1) out.push(...l.planks);
    if (s.doorT < GATE_PASS) out.push(l.door);
    if (!forStone) out.push(s.stone);
    return out;
  }

  step(inputs: [Input, Input]) {
    const s = this.s;
    this.events = [];
    if (s.status !== "play") return;
    s.frame++;
    for (const h of s.heroes) this.moveHero(h, inputs[h.who]);
    this.moveStone();
    this.objects();
  }

  private moveHero(h: Hero, inp: Input) {
    const k = KINDS[h.who], l = this.level;
    const upPress = inp.up && !h.upWas;
    h.upWas = inp.up;
    h.landT = Math.max(0, h.landT - DT);
    const cx = h.x + h.w / 2, feet = h.y + h.h;

    // ---- ladders ----
    if (h.climb < 0) {
      const i = l.ladders.findIndex((d) => Math.abs(cx - d.x) < LADDER_REACH &&
        ((inp.up && feet > d.top + 1 && feet <= d.bottom + 1) || (inp.down && h.grounded && near(feet, d.top, 1))));
      if (i >= 0) { h.climb = i; h.vx = 0; h.vy = 0; h.grounded = false; h.x = l.ladders[i].x - h.w / 2; }
    }
    if (h.climb >= 0) {
      const d = l.ladders[h.climb];
      const dy = (inp.up ? -CLIMB : inp.down ? CLIMB : 0) * DT;
      h.y += dy;
      h.walkT += Math.abs(dy) / 40;
      if (h.y + h.h <= d.top) { h.y = d.top - h.h; h.climb = -1; h.grounded = true; }
      else if (h.y + h.h >= d.bottom) { h.y = d.bottom - h.h; h.climb = -1; h.grounded = true; }
      return;
    }

    // ---- walking and jumping ----
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir) h.face = dir as 1 | -1;
    h.vx = dir * k.speed;
    if (upPress && h.grounded) { h.vy = -k.jump; h.grounded = false; this.events.push("jump"); }
    h.vy = Math.min(MAX_FALL, h.vy + G * DT);

    // x
    h.pushing = false;
    let dx = h.vx * DT;
    if (dx !== 0) {
      const st = this.s.stone;
      const touching = h.y < st.y + st.h && h.y + h.h > st.y &&
        (dx > 0 ? near(h.x + h.w, st.x, 1) : near(h.x, st.x + st.w, 1));
      if (h.who === 0 && touching && h.grounded) {
        dx = Math.sign(dx) * PUSH_SPEED * DT;
        this.pushStone(dx);
        h.pushing = true;
      }
      h.x += dx;
      for (const r of this.solids(false, false)) if (hit(h, r)) h.x = dx > 0 ? r.x - h.w : r.x + r.w;
      if (h.grounded) h.walkT += Math.abs(dx) / 40;
    }
    // y
    const wasGrounded = h.grounded, fallV = h.vy;
    h.y += h.vy * DT;
    h.grounded = false;
    for (const r of this.solids(false, false)) {
      if (!hit(h, r)) continue;
      if (h.vy > 0) { h.y = r.y - h.h; h.vy = 0; h.grounded = true; }
      else if (h.vy < 0) { h.y = r.y + r.h; h.vy = 0; }
    }
    if (h.grounded && !wasGrounded && fallV > 300) { h.landT = 0.18; this.events.push("land"); }
  }

  private pushStone(dx: number) {
    const st = this.s.stone;
    if (st.vy !== 0) return;
    st.x += dx;
    for (const r of this.solids(true, false)) if (hit(st, r)) st.x = dx > 0 ? r.x - st.w : r.x + r.w;
  }

  private moveStone() {
    const st = this.s.stone;
    st.vy = Math.min(MAX_FALL, st.vy + G * DT);
    st.y += st.vy * DT;
    for (const r of this.solids(true, false)) if (hit(st, r) && st.vy > 0) { st.y = r.y - st.h; st.vy = 0; }
    // heroes under a landing stone get pushed down out of it (it never squashes anyone)
  }

  private objects() {
    const s = this.s, l = this.level;
    const bodies: Rect[] = [...s.heroes.filter((h) => h.climb < 0), s.stone];
    const b = l.button;
    const pressed = bodies.some((r) => near(r.y + r.h, b.y + b.h, 2) && Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x) >= 8);
    if (pressed !== s.pressed) this.events.push(pressed ? "button-down" : "button-up");
    s.pressed = pressed;
    if (s.doorOpen) s.doorT = Math.min(1, s.doorT + DT / GATE_OPEN);
    const before = s.planksT;
    s.planksT = pressed ? Math.min(1, s.planksT + DT / SLIDE_OUT) : Math.max(0, s.planksT - DT / SLIDE_IN);
    if (before < 1 && s.planksT === 1) this.events.push("slabs-out");
    if (before === 1 && s.planksT < 1) this.events.push("slabs-in");

    for (const h of s.heroes) {
      const box = (p: { x: number; y: number }, r: number): Rect => ({ x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r });
      l.stars.forEach((p, i) => { if (!s.stars[i] && hit(h, box(p, 15))) { s.stars[i] = true; this.events.push("star"); } });
      if (!s.keyHeld && hit(h, box(l.key, 14))) { s.keyHeld = true; this.events.push("key"); }
      if (!s.doorOpen && s.keyHeld && hit(h, { x: l.door.x - 2, y: l.door.y, w: l.door.w + 4, h: l.door.h })) { s.doorOpen = true; this.events.push("door"); }
      const touching = hit(h, l.lever);
      if (touching && !s.onLever[h.who]) { s.laserOn = !s.laserOn; this.events.push("lever"); }
      s.onLever[h.who] = touching;
      if (s.laserOn && hit(h, l.beam)) { s.status = "zapped"; this.events.push("zap"); return; }
    }
    const p = l.portal;
    const inside = (h: Hero) => h.grounded && h.x + h.w / 2 > p.x && h.x + h.w / 2 < p.x + p.w && near(h.y + h.h, p.y + p.h, 1);
    if (s.heroes.every(inside)) { s.status = "won"; this.events.push("win"); }
  }

  get starCount() { return this.s.stars.filter(Boolean).length; }
}
