// The game rules, with no drawing: a fixed 60 steps a second, the same inputs always give the same result.
// The tests (test/run.ts) play the level through this file alone.
//
// Milo (big):  walks, jumps low, pushes the stone cube, smashes cracked walls, and throws Toto
//              (from beside him or from his head) much further than Toto can jump.
// Toto (small): jumps high, crawls through low gaps, pushes the stone cube too (slower than Milo),
//              and throws coconuts at switches out of reach. He is too weak to pull Milo up.
// Moving stones carry whoever stands on them. Ropes and ladders are climbed the same way.
// Either hero picks up keys; the chest opens when every key is found and both stand beside it.
import type { Control, LevelDef, Rect } from "./level";

export const DT = 1 / 60;
export const G = 2200;
const MAX_FALL = 1000;
const CLIMB = 160;
const LADDER_REACH = 16;

export type Who = 0 | 1; // 0 = Milo (big), 1 = Toto (small)
export const BLOCK = 40;   // one block: Milo is 2 tall, Toto 1.5, crawling Toto 1
export interface Kind { w: number; h: number; speed: number; jump: number }
export const KINDS: Record<Who, Kind> = {
  0: { w: 44, h: 72, speed: 180, jump: Math.sqrt(2 * G * 1.8 * BLOCK) },  // Milo jumps 1.8 blocks (72 px)
  1: { w: 28, h: 1.5 * BLOCK, speed: 220, jump: Math.sqrt(2 * G * 2.5 * BLOCK) },  // Toto jumps 2.5 blocks (100 px)
};
const PUSH_SPEED: Record<Who, number> = { 0: 100, 1: 60 };   // both push the stone cube; Toto is weaker, so slower
export const CRAWL_H = 36, CRAWL_SPEED = 110;        // Toto on all fours fits a one-block (40 px) gap; standing (60) he does not
export const LAUNCH_VX = 400, LAUNCH_VY = 760;        // Milo's throw: about 230 px across and 130 px up, far past Toto's own jump
export const CHEST_ZONE = 120;   // how far from the chest (either side) the heroes may stand to open it
export const SMASH_TIME = 0.64, SMASH_HIT = 0.36;    // the hammer swing; the wall breaks when the hammer lands
export const THROW_TIME = 0.3, THROW_RELEASE = 0.1;   // one press: a short swing, then Toto flies
const THROW_NEAR = 60;                               // centre to centre: touching is 36, so up to about half a block apart
export const COCO_VX = 300, COCO_VY = 900, COCO_G = 2000, COCO_R = 9, COCO_WAIT = 0.4;
/** Seconds a slab takes to slide all the way out, and back in. */
export const SLIDE_OUT = 0.9, SLIDE_IN = 0.6;
/** Moving stones: speed in px per second, and how long a free-running one waits at each end. */
export const MOVER_SPEED = 80, MOVER_WAIT = 0.6;
/** Seconds a gate takes to slide all the way up, and back down; heroes fit under it from GATE_PASS on. */
export const GATE_OPEN = 0.8, GATE_CLOSE = 0.6, GATE_PASS = 0.55;

export interface Input { left: boolean; right: boolean; up: boolean; down: boolean; act: boolean }
export const noInput = (): Input => ({ left: false, right: false, up: false, down: false, act: false });

export type Act = "" | "smash" | "throw" | "coco";
export interface Hero {
  who: Who; x: number; y: number; w: number; h: number;
  vx: number; vy: number; grounded: boolean; climb: number; face: 1 | -1;
  upWas: boolean; actWas: boolean; pushing: boolean; walkT: number; landT: number;
  crawl: boolean;         // Toto on all fours
  fly: boolean;           // Toto thrown by Milo: keeps his speed until he lands
  act: Act; actT: number; // what the hero is doing (for the drawing) and for how long
  busy: number;           // seconds left in an action that holds the hero still
  target: number;         // the cracked wall Milo is smashing
}
export interface Stone { x: number; y: number; w: number; h: number; vy: number }
export interface Coconut { x: number; y: number; vx: number; vy: number }

export type Status = "play" | "won";
export type GameEvent = "jump" | "land" | "star" | "key" | "win" | "button-down" | "button-up" | "slabs-out" | "slabs-in" |
  "switch" | "gate-up" | "gate-down" | "smash" | "crumble" | "throw" | "coco" | "bonk" | "thud" | "mover";

export interface State {
  frame: number;
  heroes: [Hero, Hero];
  stones: Stone[];        // the stone cubes
  pressed: boolean[];     // per button
  switchOn: boolean[];    // per switch
  onSwitch: boolean[][];  // [switch][hero]: touching it last frame (a new touch flips it)
  moverT: number[];       // per moving stone: 0 at its start … 1 at its end
  moverDir: number[];     // per free-running moving stone: +1 / -1, the way it is going
  moverWait: number[];    // per free-running moving stone: seconds left to wait at an end
  slabT: number[];        // per slab: 0 inside its housing … 1 all the way out (only then solid)
  gateOn: boolean[];      // per gate: its control is on
  gateT: number[];        // per gate: 0 shut … 1 all the way up; solid below GATE_PASS
  broken: number[];       // per cracked wall: -1 standing, else seconds since Milo broke it
  toss: { x: number; y: number } | null; // Milo is throwing Toto: where Toto stood when the swing began
  coco: Coconut | null;
  cocoWait: number;
  keys: boolean[];        // per key: picked up
  stars: boolean[];
  status: Status;
}

export const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const near = (a: number, b: number, e = 0.5) => Math.abs(a - b) <= e;

export class World {
  s: State;
  events: GameEvent[] = [];
  constructor(public level: LevelDef) { this.s = World.initial(level); }

  static initial(l: LevelDef): State {
    const hero = (who: Who, sp: { x: number; y: number }): Hero => {
      const k = KINDS[who];
      return {
        who, x: sp.x - k.w / 2, y: sp.y - k.h, w: k.w, h: k.h, vx: 0, vy: 0, grounded: true, climb: -1, face: 1,
        upWas: false, actWas: false, pushing: false, walkT: 0, landT: 0, crawl: false, fly: false, act: "", actT: 0, busy: 0, target: -1,
      };
    };
    return {
      frame: 0,
      heroes: [hero(0, l.spawn.milo), hero(1, l.spawn.toto)],
      stones: l.stones.map((r) => ({ ...r, vy: 0 })),
      pressed: l.buttons.map(() => false),
      switchOn: l.switches.map(() => false),
      onSwitch: l.switches.map(() => [false, false]),
      moverT: l.movers.map(() => 0),
      moverDir: l.movers.map(() => 1),
      moverWait: l.movers.map(() => MOVER_WAIT),
      slabT: l.slabs.map(() => 0),
      gateOn: l.gates.map(() => false),
      gateT: l.gates.map(() => 0),
      broken: l.cracked.map(() => -1),
      toss: null, coco: null, cocoWait: 0,
      keys: l.keys.map(() => false),
      stars: l.stars.map(() => false),
      status: "play",
    };
  }

  /** Is this button or switch on (or, for a list, any of them)? */
  on(c: Control | Control[]): boolean {
    if (Array.isArray(c)) return c.some((x) => this.on(x));
    const v = "button" in c ? this.s.pressed[c.button] : this.s.switchOn[c.switch];
    return c.not ? !v : v;
  }

  /** Where moving stone i is now. */
  moverRect(i: number): Rect {
    const m = this.level.movers[i], t = this.s.moverT[i];
    return { x: m.rect.x + (m.to.x - m.rect.x) * t, y: m.rect.y + (m.to.y - m.rect.y) * t, w: m.rect.w, h: m.rect.h };
  }

  /** Every solid a hero (or stone cube `forStone`, 0-based + 1; 0 = not a cube) can bump into right now. */
  solids(forStone: boolean | number, climbing: boolean): Rect[] {
    const l = this.level, s = this.s;
    const out: Rect[] = [...l.ground, ...l.blocks, ...l.walls];
    l.cracked.forEach((r, i) => { if (s.broken[i] < 0) out.push(r); });
    for (const sl of l.slabs) out.push(sl.housing);
    for (const sw of l.switches) if (sw.mount) out.push(sw.mount);
    if (!climbing) out.push(...l.ledges);
    l.slabs.forEach((sl, i) => { if (s.slabT[i] >= 1) out.push(sl.rect); });
    l.gates.forEach((g, i) => { if (s.gateT[i] < GATE_PASS) out.push(g.rect); });
    s.stones.forEach((st, i) => { if (forStone === false || forStone === true ? !forStone : forStone !== i + 1) out.push(st); });
    l.movers.forEach((_, i) => out.push(this.moverRect(i)));
    return out;
  }
  private free(r: Rect) { return !this.solids(false, false).some((q) => hit(r, q)); }

  /** The other hero, when he is solid for h: they can't walk through each other and either can stand on the other's head.
   *  Not during the throw's swing, while either climbs, or while they still overlap
   *  (right after a throw), so nobody gets stuck. */
  bodyFor(h: Hero): Hero | null {
    const s = this.s, o = s.heroes[1 - h.who];
    if (s.toss || h.climb >= 0 || o.climb >= 0) return null;
    return hit(h, o) ? null : o;
  }

  /** Is Milo's whole weight on Toto's head? (Not when Milo also has a ledge or a cube under his feet.) */
  private pinned(): boolean {
    const [m, t] = this.s.heroes;
    if (this.bodyFor(m) !== t || !m.grounded || !t.grounded) return false;
    if (!near(m.y + m.h, t.y, 1) || m.x >= t.x + t.w || m.x + m.w <= t.x) return false;
    const under = { x: m.x, y: m.y + m.h, w: m.w, h: 2 };
    return !this.solids(false, false).some((r) => hit(under, r));
  }

  step(inputs: [Input, Input]) {
    const s = this.s;
    this.events = [];
    if (s.status !== "play") return;
    s.frame++;
    const [milo, toto] = s.heroes;
    this.moveMovers();
    // a hero standing on the other's head goes where the other goes
    const onHead = s.heroes.map((h) => { const o = this.bodyFor(h); return o && h.grounded && near(h.y + h.h, o.y, 1) && h.x < o.x + o.w && h.x + h.w > o.x ? o : null; });
    const was = s.heroes.map((h) => ({ x: h.x, y: h.y }));
    this.moveHero(milo, inputs[0]);
    if (s.toss) this.swing(toto, inputs[1]); else this.moveHero(toto, inputs[1]);
    s.heroes.forEach((h, i) => {
      const o = onHead[i];
      if (!o || !h.grounded || s.toss) return;
      const dx = o.x - was[1 - i].x;
      if (dx === 0) return;
      const r = { x: h.x + dx, y: h.y, w: h.w, h: h.h };
      if (this.free(r)) h.x = r.x;
    });
    this.moveStone();
    this.moveCoconut();
    this.objects();
  }

  // ---------------------------------------------------------------- heroes
  private moveHero(h: Hero, input: Input) {
    const k = KINDS[h.who], l = this.level, s = this.s;
    let inp = input;
    // Milo is too heavy: with him on his head Toto can't walk, jump or climb, only throw a coconut
    if (h.who === 1 && this.pinned()) inp = { ...noInput(), act: inp.act, down: h.crawl };
    const actPress = inp.act && !h.actWas;
    h.actWas = inp.act;
    const upPress = inp.up && !h.upWas;
    h.upWas = input.up;
    h.landT = Math.max(0, h.landT - DT);
    h.actT += DT;

    // ---- busy with an action: stand still (gravity still works) ----
    if (h.busy > 0) {
      h.busy = Math.max(0, h.busy - DT);
      inp = noInput();
      if (h.who === 0) this.miloAction(h);
      if (h.busy === 0) h.act = "";
    } else if (actPress) {
      if (h.who === 0) this.miloStart(h); else this.totoStart(h);
      if (h.busy > 0) inp = noInput();
    }
    const cx = h.x + h.w / 2, feet = h.y + h.h;

    // ---- ladders (not while crawling) ----
    if (h.climb < 0 && !h.crawl && h.busy === 0) {
      const i = l.ladders.findIndex((d) => Math.abs(cx - d.x) < LADDER_REACH &&
        ((inp.up && feet > d.top + 1 && feet <= d.bottom + 1) || (inp.down && h.grounded && near(feet, d.top, 1))));
      if (i >= 0) { h.climb = i; h.vx = 0; h.vy = 0; h.grounded = false; h.fly = false; h.x = l.ladders[i].x - h.w / 2; }
    }
    if (h.climb >= 0 && (inp.left || inp.right) && !inp.up && !inp.down && h.busy === 0 && this.free(h)) {   // step off sideways: let go and fall (not halfway through a ledge)
      h.climb = -1; h.vy = 0;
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

    // ---- Toto crawls while ↓ is held, and wherever he can't stand ----
    if (h.who === 1) {
      if (!h.crawl && h.grounded && inp.down) this.setCrawl(h, true);
      if (h.crawl && (!inp.down || !h.grounded)) this.setCrawl(h, false);   // stands up only where there is room
    }

    // ---- walking and jumping (a thrown Toto keeps his speed until he lands) ----
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir && !h.fly) h.face = dir as 1 | -1;
    if (!h.fly) h.vx = dir * (h.crawl ? CRAWL_SPEED : k.speed);
    if (upPress && h.grounded && !h.crawl) { h.vy = -k.jump; h.grounded = false; this.events.push("jump"); }
    h.vy = Math.min(MAX_FALL, h.vy + G * DT);

    // x
    h.pushing = false;
    let dx = h.vx * DT;
    if (dx !== 0) {
      const si = s.stones.findIndex((st) => h.y < st.y + st.h && h.y + h.h > st.y &&
        (dx > 0 ? near(h.x + h.w, st.x, 1) : near(h.x, st.x + st.w, 1)));
      if (si >= 0 && h.grounded && !h.crawl) {
        dx = Math.sign(dx) * PUSH_SPEED[h.who] * DT;
        this.pushStone(si, dx);
        h.pushing = true;
      }
      // Toto walking into a low gap drops onto all fours by himself
      if (h.who === 1 && !h.crawl && h.grounded && !this.free({ ...h, x: h.x + dx })) {
        const low = { x: h.x + dx, y: h.y + h.h - CRAWL_H, w: h.w, h: CRAWL_H };
        if (this.free(low)) { this.setCrawl(h, true); dx = Math.sign(dx) * CRAWL_SPEED * DT; }
      }
      h.x += dx;
      let wall = false;
      for (const r of this.solids(false, false)) if (hit(h, r)) { h.x = dx > 0 ? r.x - h.w : r.x + r.w; wall = true; if (h.fly) h.vx = 0; }
      // standing on a cube and pushing against a wall: the cube slides out from under his feet, away from the wall
      const under = wall && si < 0 && h.grounded && !h.crawl ? this.cubeUnder(h) : -1;
      if (under >= 0) { this.pushStone(under, -Math.sign(dx) * PUSH_SPEED[h.who] * DT); h.pushing = true; }
      const o = this.bodyFor({ ...h, x: h.x - dx });
      if (o && hit(h, o)) {
        h.x = dx > 0 ? o.x - h.w : o.x + o.w; if (h.fly) h.vx = 0;
        if (h.grounded) h.pushing = true;     // leaning on the other hero: the push pose
      }
      if (h.grounded) h.walkT += Math.abs(dx) / 40;
    }
    // y
    const wasGrounded = h.grounded, fallV = h.vy, y0 = h.y;
    h.y += h.vy * DT;
    h.grounded = false;
    for (const r of this.solids(false, false)) {
      if (!hit(h, r)) continue;
      if (h.vy > 0) { h.y = r.y - h.h; h.vy = 0; h.grounded = true; }
      else if (h.vy < 0) { h.y = r.y + r.h; h.vy = 0; }
    }
    // the top of a ladder carries a hero who comes from above, also where no ledge covers it (you climb through it from below)
    if (h.vy > 0) {
      const d = l.ladders.find((q) => !q.rope && y0 + h.h <= q.top + 0.01 && h.y + h.h >= q.top && h.x < q.x + BLOCK / 2 && h.x + h.w > q.x - BLOCK / 2);
      if (d) { h.y = d.top - h.h; h.vy = 0; h.grounded = true; }
    }
    const o = this.bodyFor({ ...h, y: y0 });
    if (o && hit(h, o)) {
      if (h.y + h.h / 2 < o.y + o.h / 2) { h.y = o.y - h.h; h.vy = 0; h.grounded = true; }   // landed on his head
      else {                                                                                  // jumping up under him: lift him along
        const up = { x: o.x, y: h.y - o.h, w: o.w, h: o.h };
        if (this.free(up)) { o.y = up.y; if (o.vy > h.vy) o.vy = h.vy; o.grounded = false; }
        else { h.y = o.y + o.h; h.vy = 0; }
      }
    }
    if (h.grounded) h.fly = false;
    if (h.grounded && !wasGrounded && fallV > 300) { h.landT = 0.18; this.events.push("land"); }
  }

  private setCrawl(h: Hero, on: boolean) {
    if (on === h.crawl) return;
    const feet = h.y + h.h;
    const r = { x: h.x, y: feet - (on ? CRAWL_H : KINDS[1].h), w: h.w, h: on ? CRAWL_H : KINDS[1].h };
    if (!on && !this.free(r)) return;       // no room to stand up yet
    h.crawl = on; h.y = r.y; h.h = r.h;
  }

  /** The throw's short swing: Toto goes from where he stood to over Milo's head, then flies off. */
  private swing(t: Hero, inp: Input) {
    const m = this.s.heroes[0], from = this.s.toss!, k = Math.min(1, m.actT / THROW_RELEASE), to = this.overMilo(t);
    t.actWas = inp.act; t.upWas = inp.up;
    t.x = from.x + (to.x - from.x) * k; t.y = from.y + (to.y - from.y) * k;
    t.vx = 0; t.vy = 0; t.grounded = false; t.face = m.face;
  }
  private overMilo(t: Hero): Rect {
    const m = this.s.heroes[0];
    return { x: m.x + m.w / 2 - t.w / 2, y: m.y + 16 - t.h, w: t.w, h: t.h };
  }

  // ---- Milo's action key: smash a cracked wall in front, else throw Toto if he stands beside him or on his head ----
  private miloStart(m: Hero) {
    const s = this.s, t = s.heroes[1];
    if (!m.grounded || m.climb >= 0) return;
    const front = this.level.cracked.findIndex((r, i) => s.broken[i] < 0 && m.y < r.y + r.h && m.y + m.h > r.y &&
      (m.face > 0 ? r.x - (m.x + m.w) >= -1 && r.x - (m.x + m.w) <= 12 : m.x - (r.x + r.w) >= -1 && m.x - (r.x + r.w) <= 12));
    if (front >= 0) { m.act = "smash"; m.actT = 0; m.busy = SMASH_TIME; m.target = front; this.events.push("smash"); return; }
    const tf = t.y + t.h;
    if (t.grounded && !t.crawl && t.climb < 0 && (near(tf, m.y + m.h, 4) || near(tf, m.y, 4)) &&
        Math.abs(t.x + t.w / 2 - (m.x + m.w / 2)) <= THROW_NEAR && this.free(this.overMilo(t))) {
      m.act = "throw"; m.actT = 0; m.busy = THROW_TIME; s.toss = { x: t.x, y: t.y }; t.act = ""; t.busy = 0;
    }
  }
  /** Things that happen part-way through Milo's actions. */
  private miloAction(m: Hero) {
    const s = this.s, t = s.heroes[1];
    if (m.act === "smash" && m.actT >= SMASH_HIT && s.broken[m.target] < 0) { s.broken[m.target] = 0; this.events.push("crumble"); }
    if (m.act === "throw" && s.toss && m.actT >= THROW_RELEASE) {
      s.toss = null;
      const at = this.overMilo(t); t.x = at.x; t.y = at.y; t.grounded = false;
      t.vx = LAUNCH_VX * m.face; t.vy = -LAUNCH_VY; t.fly = true; t.face = m.face; t.act = ""; t.actT = 0;
      this.events.push("throw");
    }
  }

  // ---- Toto's action key: throw a coconut ----
  private totoStart(t: Hero) {
    const s = this.s;
    if (t.climb >= 0) return;
    if (s.coco || s.cocoWait > 0 || t.crawl) return;
    s.coco = { x: t.x + t.w / 2 + t.face * 10, y: t.y + 6, vx: COCO_VX * t.face, vy: -COCO_VY };
    s.cocoWait = COCO_WAIT;
    t.act = "coco"; t.actT = 0;
    this.events.push("coco");
  }

  // ---------------------------------------------------------------- things
  /** The cube a hero stands on, if nothing else holds him up; else -1. */
  cubeUnder(h: Rect): number {
    const under = { x: h.x, y: h.y + h.h, w: h.w, h: 2 }, st = this.s.stones;
    const on = st.findIndex((q) => hit(under, q));
    return on >= 0 && this.solids(on + 1, false).every((q) => !hit(under, q)) ? on : -1;
  }
  private pushStone(i: number, dx: number) {
    const st = this.s.stones[i];
    if (st.vy !== 0) return;
    st.x += dx;
    for (const r of this.solids(i + 1, false)) if (hit(st, r)) st.x = dx > 0 ? r.x - st.w : r.x + r.w;
    for (const h of this.s.heroes) if (hit(st, h)) st.x = dx > 0 ? h.x - st.w : h.x + h.w;   // never into the other hero
  }

  private moveStone() {
    this.s.stones.forEach((st, i) => {
      st.vy = Math.min(MAX_FALL, st.vy + G * DT);
      st.y += st.vy * DT;
      for (const r of this.solids(i + 1, false)) if (hit(st, r) && st.vy > 0) { st.y = r.y - st.h; st.vy = 0; }
    });
  }

  /** Moving stones: a free-running one goes back and forth, waiting at each end; one with a control goes to its end
   *  while the control is on and back while it is off. Whoever stands on one rides along; it waits if something is in the way. */
  private moveMovers() {
    const s = this.s, l = this.level;
    l.movers.forEach((m, i) => {
      const len = Math.hypot(m.to.x - m.rect.x, m.to.y - m.rect.y) || 1, step = (m.speed ?? MOVER_SPEED) * DT / len;
      let t = s.moverT[i];
      if (m.by) t = this.on(m.by) ? Math.min(1, t + step) : Math.max(0, t - step);
      else if (s.moverWait[i] > 0) s.moverWait[i] = Math.max(0, s.moverWait[i] - DT);
      else {
        t = Math.max(0, Math.min(1, t + s.moverDir[i] * step));
        if (t === 0 || t === 1) { s.moverDir[i] = t === 1 ? -1 : 1; s.moverWait[i] = MOVER_WAIT; }
      }
      if (t === s.moverT[i]) return;
      const old = this.moverRect(i);
      const before = s.moverT[i];
      s.moverT[i] = t;
      const now = this.moverRect(i), dx = now.x - old.x, dy = now.y - old.y;
      // riders: heroes and cubes standing on top of it
      const onTop = (b: Rect) => near(b.y + b.h, old.y, 1.5) && b.x < old.x + old.w && b.x + b.w > old.x;
      const riders: Rect[] = [...s.heroes.filter((h) => h.climb < 0 && !(h.who === 1 && s.toss) && onTop(h)), ...s.stones.filter(onTop)];
      const others = [...s.heroes.filter((h) => !(h.who === 1 && s.toss)), ...s.stones].filter((b) => !riders.includes(b));
      // blocked: it would run into someone, or carry a rider into a wall
      const blocked = others.some((b) => hit(now, b)) || riders.some((b) => {
        const nb = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h };
        return this.solids(false, false).some((r) => r !== now && !riders.includes(r) && !(r.x === now.x && r.y === now.y && r.w === now.w) && hit(nb, r));
      });
      if (blocked) { s.moverT[i] = before; return; }
      for (const b of riders) { b.x += dx; b.y = now.y - b.h; if ("vy" in b) (b as { vy: number }).vy = 0; }
      if ((t === 1 || t === 0) && before !== t) this.events.push("mover");
    });
  }

  private moveCoconut() {
    const s = this.s, l = this.level;
    s.cocoWait = Math.max(0, s.cocoWait - DT);
    const c = s.coco;
    if (!c) return;
    c.vy += COCO_G * DT;
    c.x += c.vx * DT; c.y += c.vy * DT;
    const box = { x: c.x - COCO_R, y: c.y - COCO_R, w: 2 * COCO_R, h: 2 * COCO_R };
    const sw = l.switches.findIndex((q) => hit(box, { x: q.rect.x - 10, y: q.rect.y - 10, w: q.rect.w + 20, h: q.rect.h + 20 }));
    if (sw >= 0) { s.switchOn[sw] = !s.switchOn[sw]; s.coco = null; this.events.push("bonk", "switch"); return; }
    if (this.solids(false, false).some((r) => hit(box, r))) { s.coco = null; this.events.push("thud"); return; }
    if (c.y > 1000 || c.x < -50 || c.x > 1650) s.coco = null;
  }

  private objects() {
    const s = this.s, l = this.level;
    // buttons: on while a hero (not on a ladder or in a throw) or the stone stands on them
    const bodies: Rect[] = [...s.heroes.filter((h) => h.climb < 0 && !(h.who === 1 && s.toss))];
    bodies.push(...s.stones);
    l.buttons.forEach((b, i) => {
      const p = bodies.some((r) => near(r.y + r.h, b.y + b.h, 2) && Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x) >= 8);
      if (p !== s.pressed[i]) this.events.push(p ? "button-down" : "button-up");
      s.pressed[i] = p;
    });
    // switches: each new touch flips them
    l.switches.forEach((sw, i) => {
      for (const h of s.heroes) {
        const touching = hit(h, sw.rect);
        if (touching && !s.onSwitch[i][h.who]) { s.switchOn[i] = !s.switchOn[i]; this.events.push("switch"); }
        s.onSwitch[i][h.who] = touching;
      }
    });
    // slabs slide out while their control is on, and back in when it goes off
    l.slabs.forEach((sl, i) => {
      const before = s.slabT[i];
      s.slabT[i] = this.on(sl.by) ? Math.min(1, before + DT / SLIDE_OUT) : Math.max(0, before - DT / SLIDE_IN);
      if (before < 1 && s.slabT[i] === 1) this.events.push("slabs-out");
      if (before === 1 && s.slabT[i] < 1) this.events.push("slabs-in");
    });
    // gates slide up while their control is on; they never close down onto anyone
    l.gates.forEach((g, i) => {
      const want = this.on(g.by);
      if (want !== s.gateOn[i]) { s.gateOn[i] = want; this.events.push(want ? "gate-up" : "gate-down"); }
      let t = want ? Math.min(1, s.gateT[i] + DT / GATE_OPEN) : Math.max(0, s.gateT[i] - DT / GATE_CLOSE);
      if (!want && t < GATE_PASS && s.gateT[i] >= GATE_PASS && [...s.heroes, ...s.stones].some((b) => hit(b, g.rect))) t = GATE_PASS;
      s.gateT[i] = t;
    });
    s.broken.forEach((b, i) => { if (b >= 0) s.broken[i] = b + DT; });

    for (const h of s.heroes) {
      const box = (p: { x: number; y: number }, r: number): Rect => ({ x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r });
      l.stars.forEach((p, i) => { if (!s.stars[i] && hit(h, box(p, 15))) { s.stars[i] = true; this.events.push("star"); } });
      l.keys.forEach((p, i) => { if (!s.keys[i] && hit(h, box(p, 16))) { s.keys[i] = true; this.events.push("key"); } });
    }
    // both stand beside the chest (not in front of it), on its floor, and every key has been found
    const p = l.chest, pc = p.x + p.w / 2;
    const beside = (h: Hero) => h.grounded && h.climb < 0 && Math.abs(h.x + h.w / 2 - pc) < p.w / 2 + CHEST_ZONE &&
      (h.x + h.w <= p.x - 4 || h.x >= p.x + p.w + 4) && near(h.y + h.h, p.y + p.h, 1);
    if (!s.toss && s.keys.every(Boolean) && s.heroes.every(beside)) { s.status = "won"; this.events.push("win"); }
  }

  get starCount() { return this.s.stars.filter(Boolean).length; }
  get keyCount() { return this.s.keys.filter(Boolean).length; }
}
