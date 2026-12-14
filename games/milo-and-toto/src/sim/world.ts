// The game rules as a fixed-step simulation (60 steps per second). No Phaser, no randomness:
// the same level and the same inputs always give the same result, in the browser and in Node.
//
// Model: tiles, doors, breakable walls and lifts are SOLIDS (they never get pushed). Characters and
// boxes are ACTORS: they move one pixel at a time and stop at solids. Boxes block characters and get
// pushed by them (Toto: small boxes, Milo: small and big). Characters pass through each other
// sideways; Toto can stand on Milo's head (never the other way). Anything standing on an actor or
// lift rides along.

import {
  TILE, DT, type LevelDef, type WorldState, type CharState, type BoxState, type CharInput,
  type Who, type Body, type LiftState, type DoorState, type SnakeState,
} from "./types";

// ---- tuning (our own numbers, tuned by playtest) ----
export const T = {
  gravity: 1500, maxFall: 720,
  small: { w: 20, h: 26, speed: 150, push: 70, jump: 520, accel: 2400, airAccel: 1500, strength: 1 },
  big: { w: 40, h: 56, speed: 120, push: 100, jump: 390, accel: 2000, airAccel: 1200, strength: 4 },
  coyote: 6, jumpBuffer: 6,
  kickFrames: 14, kickHitFrame: 5, kickCooldown: 24, kickReach: 22, kickBoxSpeed: 560,
  boxFriction: 1100,
  doorSpeed: 160, liftSpeed: 72, liftWait: 50,
  guard: { w: 24, h: 54, speed: 46, wait: 70, eyeUp: 44, coneLen: 224, coneHalf: 60, nearHalf: 18, run: 84 },
  starSize: 22,
  // the snake strikes `strike` px above its body: Toto can jump over it, Milo cannot
  snake: { w: 30, h: 18, speed: 92, sight: 384, above: 44, strike: 40 },
  /** A stone this fast knocks out a watchman or a snake it hits. */
  hitSpeed: 300,
};

export class World {
  readonly lv: LevelDef;
  readonly cols: number;
  readonly rows: number;
  readonly W: number;
  readonly H: number;
  private grid: Uint8Array; // 0 empty, 1 solid, 2 one-way, 3 glass (solid, see-through)
  s: WorldState;

  constructor(level: LevelDef) {
    this.lv = level;
    this.rows = level.tiles.length;
    this.cols = level.tiles[0].length;
    this.W = this.cols * TILE;
    this.H = this.rows * TILE;
    this.grid = new Uint8Array(this.cols * this.rows);
    level.tiles.forEach((row, y) => {
      for (let x = 0; x < this.cols; x++) {
        const c = row[x];
        this.grid[y * this.cols + x] = c === "#" ? 1 : c === "=" ? 2 : c === "%" ? 3 : 0;
      }
    });
    this.s = initialState(level);
  }

  /** Copy of the state (for second-chance rewinds). */
  snapshot(): WorldState { return JSON.parse(JSON.stringify(this.s)); }
  restore(s: WorldState) { this.s = JSON.parse(JSON.stringify(s)); }

  tileAt(tx: number, ty: number): number {
    if (tx < 0 || tx >= this.cols) return 1; // side walls
    if (ty < 0) return 1;
    if (ty >= this.rows) return 0; // open bottom (pits)
    return this.grid[ty * this.cols + tx];
  }

  // ================= one step =================
  step(inp: [CharInput, CharInput]) {
    const s = this.s;
    s.events.length = 0;
    if (s.status !== "play") return;
    s.frame++;

    this.updateLinks();
    this.updateDoors();
    this.updateLifts();
    this.stepCharacters(inp);
    for (const b of s.boxes) if (!b.gone) this.updateBox(b);
    this.updateBreaks();
    this.updateGuards();
    this.updateSnakes();
    if (s.status !== "play") return;
    if (s.status === "play") this.updateStarsExitFalls();
    if (s.status === "play") this.updateSight();
  }

  // ---------- buttons and switches → doors / lifts ----------
  private updateLinks() {
    const s = this.s;
    const lv = this.lv;
    (lv.buttons ?? []).forEach((b, i) => {
      const now = this.weightOn(b.x, b.y) >= (b.heavy ? 3 : 1);
      if (now !== s.pressed[i]) s.events.push(now ? "button-on" : "button-off");
      s.pressed[i] = now;
    });
    // switches latch: they flip each time something steps onto them
    (lv.switches ?? []).forEach((sw, i) => {
      const on = this.weightOn(sw.x, sw.y) > 0;
      if (on && !s.onSwitch[i]) { s.switched[i] = !s.switched[i]; s.events.push("switch"); }
      s.onSwitch[i] = on;
    });
  }

  /** Weight standing on the plate in tile (x, y): Milo and big stones 3, Toto and small stones 1. */
  private weightOn(tx: number, ty: number): number {
    const s = this.s;
    const x0 = tx * TILE + 4, x1 = tx * TILE + TILE - 4;
    const floor = (ty + 1) * TILE;
    let weight = 0;
    for (const c of s.chars) if (c.y + c.h === floor && overlap1(c.x, c.x + c.w, x0, x1)) weight += c.who === 1 ? 3 : 1;
    for (const bx of s.boxes) if (!bx.gone && bx.y + bx.h === floor && overlap1(bx.x, bx.x + bx.w, x0, x1)) weight += bx.big ? 3 : 1;
    for (const n of s.snakes) if (n.y + n.h === floor && overlap1(n.x, n.x + n.w, x0, x1)) weight += 1;
    return weight;
  }

  /** Is a door or lift switched on? Any pressed button holds it on. Switches work like two-way light
   *  switches: every flip of any switch linked to it toggles it (on = an odd number of switches on). */
  linkActive(id: string): boolean {
    const bs = this.lv.buttons ?? [];
    for (let i = 0; i < bs.length; i++) if (this.s.pressed[i] && bs[i].links.includes(id)) return true;
    const sw = this.lv.switches ?? [];
    let odd = false;
    for (let i = 0; i < sw.length; i++) if (this.s.switched[i] && sw[i].links.includes(id)) odd = !odd;
    return odd;
  }

  private updateDoors() {
    const defs = this.lv.doors ?? [];
    for (let di = 0; di < this.s.doors.length; di++) {
      const d = this.s.doors[di];
      const want = this.linkActive(d.id) !== !!defs[di]?.inv ? (d.hatch ? d.w : d.h) : 0;
      const step = Math.round(T.doorSpeed * DT * 1000) / 1000;
      if (d.open < want) {
        d.open = Math.min(want, d.open + step);
      } else if (d.open > want) {
        // closing grows the door downwards; it waits if anything is in the way
        const next = Math.max(want, d.open - step);
        if (!doorRects(d, next).some((r) => this.anyActorIn(r.x, r.y, r.w, r.h))) d.open = next;
      }
    }
  }

  private updateLifts() {
    for (const L of this.s.lifts) {
      let target: number;
      if (L.linked) target = this.linkActive(L.id) ? L.y2 : L.y1;
      else {
        // unlinked lifts travel back and forth with a short stop at each end
        if (L.wait > 0) { L.wait--; continue; }
        target = L.dir > 0 ? L.y2 : L.y1;
        if (L.y === target) { L.dir = -L.dir; L.wait = L.stopFrames ?? T.liftWait; continue; }
      }
      if (L.y === target) { L.ry = 0; continue; }
      const sgn = Math.sign(target - L.y);
      L.ry += sgn * T.liftSpeed * DT;
      let n = Math.trunc(L.ry);
      L.ry -= n;
      while (n !== 0 && L.y !== target) {
        if (!this.liftStep(L, sgn)) { L.ry = 0; break; }
        n -= sgn;
      }
    }
  }

  private liftStep(L: LiftState, sgn: number): boolean {
    const riders = this.ridersOnRect(L.x, L.y, L.w);
    if (sgn < 0) {
      for (const r of riders) if (!this.stepY(r, -1)) return false;
      L.y -= 1;
    } else {
      // never crush: stop if something is under the lift
      if (this.anyActorIn(L.x, L.y + L.h, L.w, 1)) return false;
      L.y += 1;
      for (const r of riders) this.stepY(r, 1);
    }
    return true;
  }

  // ---------- characters ----------
  protected stepCharacters(inp: [CharInput, CharInput]) {
    for (const c of this.s.chars) this.updateChar(c, inp[c.who]);
  }

  private updateChar(c: CharState, i: CharInput) {
    const p = c.who === 0 ? T.small : T.big;
    const dir = (i.R ? 1 : 0) - (i.L ? 1 : 0);
    if (dir !== 0) c.face = dir as 1 | -1;
    const max = c.pushing ? p.push : p.speed;
    const target = dir * max;
    const acc = (c.grounded ? p.accel : p.airAccel) * DT;
    if (c.vx < target) c.vx = Math.min(target, c.vx + acc);
    else if (c.vx > target) c.vx = Math.max(target, c.vx - acc);

    // jump with coyote time and a short buffer
    if (i.J && !c.jumpHeld) c.jumpBuf = T.jumpBuffer;
    c.jumpHeld = i.J;
    if (c.grounded) c.coyote = T.coyote; else if (c.coyote > 0) c.coyote--;
    if (c.jumpBuf > 0) {
      c.jumpBuf--;
      if (c.coyote > 0) {
        c.vy = -p.jump; c.coyote = 0; c.jumpBuf = 0; c.cut = false; c.grounded = false;
        this.s.events.push(c.who === 0 ? "jump-small" : "jump-big");
      }
    }
    if (!i.J && c.vy < 0 && !c.cut) { c.vy *= 0.5; c.cut = true; }

    // kick (Milo)
    if (c.kickCd > 0) c.kickCd--;
    if (c.who === 1 && i.K && c.kickCd === 0 && c.kickT === 0) { c.kickT = T.kickFrames; c.kickCd = T.kickCooldown; this.s.events.push("kick"); }
    if (c.kickT > 0) {
      if (c.kickT === T.kickFrames - T.kickHitFrame) { this.s.events.push("kick_contact"); this.kickHit(c); }
      c.kickT--;
    }

    c.vy = Math.min(T.maxFall, c.vy + T.gravity * DT);

    // horizontal
    c.pushing = false;
    c.rx += c.vx * DT;
    let nx = Math.round(c.rx);
    c.rx -= nx;
    const sx = Math.sign(nx);
    while (nx !== 0) {
      if (!this.stepX(c, sx, p.strength)) { c.vx = 0; c.rx = 0; break; }
      nx -= sx;
    }
    // pushing = touching a box we are allowed to move in the direction we walk
    if (dir !== 0 && this.boxAhead(c, dir)) c.pushing = true;

    this.moveVertical(c);
  }

  private kickHit(c: CharState) {
    const reach = T.kickReach;
    const hx = c.face > 0 ? c.x + c.w : c.x - reach;
    const hy = c.y + 14, hh = c.h - 14;
    for (const b of this.s.breaks) {
      if (!b.broken && rectHit(hx, hy, reach, hh, b.x, b.y, b.w, b.h)) { b.broken = true; b.t = 0; this.s.events.push("break"); }
    }
    for (const b of this.s.boxes) {
      if (!b.gone && !b.big && rectHit(hx, hy, reach, hh, b.x, b.y, b.w, b.h)) { b.vx = c.face * T.kickBoxSpeed; this.s.events.push("kick-box"); }
    }
    for (const g of this.s.guards) {
      if (g.mode === "ko") continue;
      const gr = guardRect(g);
      // only from behind: the guard faces the same way as the kick
      if (g.face === c.face && rectHit(hx, hy, reach, hh, gr.x, gr.y, gr.w, gr.h)) { g.mode = "ko"; g.t = 0; this.s.events.push("ko"); }
    }
  }

  // ---------- boxes ----------
  private updateBox(b: BoxState) {
    if (b.grounded && b.vx !== 0) {
      const f = T.boxFriction * DT;
      b.vx = Math.abs(b.vx) <= f ? 0 : b.vx - Math.sign(b.vx) * f;
    }
    if (b.vx !== 0) {
      b.rx += b.vx * DT;
      let nx = Math.round(b.rx);
      b.rx -= nx;
      const sx = Math.sign(nx);
      while (nx !== 0) {
        if (!this.stepX(b, sx, 0)) { b.vx = 0; b.rx = 0; this.s.events.push("box-stop"); break; }
        nx -= sx;
      }
    }
    // a small stone that is almost over a one-tile hole drops in (pushing moves 1–2 px a step and
    // would otherwise skip the one position where it falls)
    if (!b.big && b.grounded && b.vx === 0) {
      const ax = Math.round(b.x / TILE) * TILE;
      if (ax !== b.x && Math.abs(ax - b.x) <= 3) {
        const save = b.x;
        b.x = ax;
        const blocked = this.blockedBelow(b) || this.solidIn(b.x, b.y, b.w, b.h)
          || this.s.chars.some((c) => rectHit(b.x, b.y, b.w, b.h, c.x, c.y, c.w, c.h))
          || this.s.boxes.some((o) => o !== b && !o.gone && rectHit(b.x, b.y, b.w, b.h, o.x, o.y, o.w, o.h));
        if (blocked) b.x = save;
      }
    }
    b.vy = Math.min(T.maxFall, b.vy + T.gravity * DT);
    const wasAir = !b.grounded;
    this.moveVertical(b);
    if (wasAir && b.grounded) this.s.events.push("box-land");
    if (b.y > this.H + 64) b.gone = true;
    // a fast stone (kicked, or falling) knocks out a watchman or a snake it runs into
    if (Math.abs(b.vx) >= T.hitSpeed || b.vy >= T.hitSpeed || (wasAir && b.grounded)) {
      for (const g of this.s.guards) {
        if (g.mode === "ko") continue;
        const r = guardRect(g);
        if (rectHit(b.x, b.y, b.w, b.h + 2, r.x, r.y, r.w, r.h)) { g.mode = "ko"; g.t = 0; this.s.events.push("ko", "stone-hit"); }
      }
      for (const n of this.s.snakes) if (n.mode !== "ko" && rectHit(b.x, b.y, b.w, b.h + 2, n.x, n.y, n.w, n.h)) { n.mode = "ko"; n.t = 0; this.s.events.push("snake-ko", "stone-hit"); }
    }
  }

  private moveVertical(a: Body) {
    a.ry += a.vy * DT;
    let ny = Math.round(a.ry);
    a.ry -= ny;
    const sy = Math.sign(ny);
    while (ny !== 0) {
      if (!this.stepY(a, sy)) { if (sy > 0 || a.vy < 0) a.vy = 0; a.ry = 0; break; }
      ny -= sy;
    }
    a.grounded = this.blockedBelow(a);
    if (a.grounded && a.vy > 0) a.vy = 0;
  }

  // ---------- movement primitives ----------
  /** Automatic sideways attachment is optional; vertical support still uses the same bodies. */
  protected carriesRiderSideways(_carrier:Body,_rider:Body){return true;}

  /** Moves actor `a` one pixel sideways, pushing boxes up to `strength`. False if blocked. */
  stepX(a: Body, sx: number, strength: number): boolean {
    const nx = a.x + sx;
    // Optional rail prevents walking under a raised deck and blocking its return.
    for(const l of this.s.lifts)if(l.guardedShaft&&l.y<l.y1&&a.y+a.h>l.y&&a.y<l.y1
      &&!overlap1(a.x,a.x+a.w,l.x,l.x+l.w)&&overlap1(nx,nx+a.w,l.x,l.x+l.w))return false;
    if (this.solidIn(nx, a.y, a.w, a.h)) return false;
    const isBox = this.isBox(a);
    if (isBox) for (const c of this.s.chars) if (rectHit(nx, a.y, a.w, a.h, c.x, c.y, c.w, c.h)) return false;
    const blockers: BoxState[] = [];
    for (const b of this.s.boxes) {
      if (b === a || b.gone) continue;
      if (rectHit(nx, a.y, a.w, a.h, b.x, b.y, b.w, b.h)) blockers.push(b);
    }
    for (const b of blockers) {
      const wgt = b.big ? 3 : 1;
      if (wgt > strength) return false;
      if (!this.stepX(b, sx, strength - wgt)) return false;
    }
    const riders = this.ridersOf(a);
    a.x = nx;
    for (const r of riders) if(this.carriesRiderSideways(a,r)) this.stepX(r, sx, 0);
    return true;
  }

  /** Moves actor `a` one pixel up (-1) or down (+1). False if blocked. */
  stepY(a: Body, sy: number): boolean {
    const ny = a.y + sy;
    if (sy > 0) {
      if (this.blockedBelow(a)) return false;
      a.y = ny;
      return true;
    }
    if (this.solidIn(a.x, ny, a.w, a.h)) return false;
    for (const b of this.s.boxes) if (b !== a && !b.gone && rectHit(a.x, ny, a.w, a.h, b.x, b.y, b.w, b.h)) return false;
    const riders = this.ridersOf(a);
    for (const r of riders) if (!this.stepY(r, -1)) return false;
    a.y = ny;
    return true;
  }

  /** Something solid (for this body) right under it? */
  blockedBelow(a: Body): boolean {
    const by = a.y + a.h; // first pixel row below
    if (this.solidIn(a.x, a.y + 1, a.w, a.h)) return true;
    // one-way floors: only their top edge
    if (by % TILE === 0) {
      const ty = by / TILE;
      const t0 = Math.floor(a.x / TILE), t1 = Math.floor((a.x + a.w - 1) / TILE);
      for (let tx = t0; tx <= t1; tx++) if (this.tileAt(tx, ty) === 2) return true;
    }
    // tops of boxes (for everyone) and of characters: boxes can rest on either hero, but only Milo
    // (the big one) carries a hero on his head. Toto is too small to hold Milo up.
    for (const b of this.s.boxes) if (b !== a && !b.gone && b.y === by && overlap1(a.x, a.x + a.w, b.x, b.x + b.w)) return true;
    const hero = (a as CharState).who;
    for (const c of this.s.chars) if (c !== a && c.y === by && overlap1(a.x, a.x + a.w, c.x, c.x + c.w) && (hero === undefined || c.who === 1)) return true;
    return false;
  }

  /** Static and kinematic solids: tiles, closed door parts, unbroken walls, lifts. With `sight`, glass lets light through. */
  solidIn(x: number, y: number, w: number, h: number, sight = false): boolean {
    const t0 = Math.floor(x / TILE), t1 = Math.floor((x + w - 1) / TILE);
    const r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 1) / TILE);
    for (let ty = r0; ty <= r1; ty++) for (let tx = t0; tx <= t1; tx++) { const v = this.tileAt(tx, ty); if (v === 1 || (v === 3 && !sight)) return true; }
    for (const d of this.s.doors) for (const r of doorRects(d, d.open)) if (rectHit(x, y, w, h, r.x, r.y, r.w, r.h)) return true;
    for (const b of this.s.breaks) if (!b.broken && rectHit(x, y, w, h, b.x, b.y, b.w, b.h)) return true;
    for (const L of this.s.lifts) if (rectHit(x, y, w, h, L.x, L.y, L.w, L.h)) return true;
    return false;
  }

  private isBox(a: Body): boolean { return (a as BoxState).big !== undefined; }

  private ridersOf(a: Body): Body[] {
    const out: Body[] = [];
    // a hero rides a box or Milo, never Toto (see blockedBelow)
    const base = (a as CharState).who;
    if (base !== 0) for (const c of this.s.chars) if (c !== a && c.y + c.h === a.y && overlap1(c.x, c.x + c.w, a.x, a.x + a.w)) out.push(c);
    for (const b of this.s.boxes) if (b !== a && !b.gone && b.y + b.h === a.y && overlap1(b.x, b.x + b.w, a.x, a.x + a.w)) out.push(b);
    return out;
  }

  private ridersOnRect(x: number, y: number, w: number): Body[] {
    const out: Body[] = [];
    for (const c of this.s.chars) if (c.y + c.h === y && overlap1(c.x, c.x + c.w, x, x + w)) out.push(c);
    for (const b of this.s.boxes) if (!b.gone && b.y + b.h === y && overlap1(b.x, b.x + b.w, x, x + w)) out.push(b);
    return out;
  }

  private anyActorIn(x: number, y: number, w: number, h: number): boolean {
    for (const c of this.s.chars) if (rectHit(x, y, w, h, c.x, c.y, c.w, c.h)) return true;
    for (const b of this.s.boxes) if (!b.gone && rectHit(x, y, w, h, b.x, b.y, b.w, b.h)) return true;
    for (const n of this.s.snakes) if (rectHit(x, y, w, h, n.x, n.y, n.w, n.h)) return true;
    return false;
  }

  private boxAhead(c: CharState, dir: number): boolean {
    const x = dir > 0 ? c.x + c.w : c.x - 1;
    for (const b of this.s.boxes) if (!b.gone && rectHit(x, c.y, 1, c.h, b.x, b.y, b.w, b.h)) return true;
    return false;
  }

  // ---------- breakable walls ----------
  private updateBreaks() { for (const b of this.s.breaks) if (b.broken) b.t++; }

  // ---------- guards ----------
  private updateGuards() {
    for (let gi = 0; gi < this.s.guards.length; gi++) {
      const g = this.s.guards[gi];
      if (g.mode === "ko") { g.t++; continue; }
      if (g.mode === "run") { this.runToBell(gi); if (this.s.status !== "play") return; continue; }
      if (g.x1 === g.x2) {
        if (g.turn > 0 && ++g.t >= g.turn) { g.t = 0; g.face = (-g.face) as 1 | -1; this.s.events.push("guard-turn"); }
        continue;
      }
      if (g.mode === "wait") {
        if (++g.t >= g.wait) { g.mode = "walk"; g.t = 0; g.face = (-g.face) as 1 | -1; }
        continue;
      }
      g.rx += g.face * T.guard.speed * DT;
      const n = Math.trunc(g.rx);
      g.rx -= n;
      g.x += n;
      const end = g.face > 0 ? g.x2 : g.x1;
      if ((g.face > 0 && g.x >= end) || (g.face < 0 && g.x <= end)) { g.x = end; g.rx = 0; g.mode = "wait"; g.t = 0; }
    }
  }

  // ---------- snakes ----------
  /** Can snake `n` see hero `c`? Same floor (feet level within a little hop), close enough, nothing solid between. */
  snakeSees(n: SnakeState, c: CharState): boolean {
    const feet = n.y + n.h, cf = c.y + c.h;
    if (cf < feet - T.snake.above || cf > feet + 4) return false;
    const nx = n.x + n.w / 2, cx = c.x + c.w / 2;
    if (Math.abs(cx - nx) > T.snake.sight) return false;
    // it looks from the top of its head, at the hero's head or feet
    return !this.lineBlocked(nx, n.y, cx, c.y + 4) || !this.lineBlocked(nx, n.y, cx, cf - 8);
  }

  private updateSnakes() {
    const s = this.s;
    for (let si = 0; si < s.snakes.length; si++) {
      const n = s.snakes[si];
      if (n.y > this.H + 64) continue;
      n.vy = Math.min(T.maxFall, n.vy + T.gravity * DT);
      this.moveVertical(n);
      if (n.mode === "ko") { n.t++; continue; }
      // chase the nearest hero it can see
      let target: CharState | null = null;
      for (const c of s.chars) if (this.snakeSees(n, c) && (!target || Math.abs(c.x - n.x) < Math.abs(target.x - n.x))) target = c;
      if (target && n.grounded) {
        const dir = Math.sign(target.x + target.w / 2 - (n.x + n.w / 2));
        if (dir !== 0) n.face = dir as 1 | -1;
        if (n.mode !== "chase") { n.mode = "chase"; s.events.push("hiss"); }
        n.rx += dir * T.snake.speed * DT;
        let k = Math.trunc(n.rx);
        n.rx -= k;
        const sx = Math.sign(k);
        while (k !== 0) { if (!this.stepX(n, sx, 0)) { n.rx = 0; break; } k -= sx; }
      } else if (!target) { n.mode = "rest"; n.rx = 0; }
      for (const g of s.guards) {
        if (g.mode === "ko") continue;
        const r = guardRect(g);
        if (rectHit(n.x, n.y, n.w, n.h, r.x, r.y, r.w, r.h)) { g.mode = "ko"; g.t = 0; s.events.push("ko", "scare"); }
      }
      for (const c of s.chars) if (rectHit(n.x + 3, n.y - T.snake.strike, n.w - 6, n.h + T.snake.strike, c.x, c.y, c.w, c.h)) {
        s.status = "caught"; s.caught = { guard: -1, who: c.who, snake: si }; s.events.push("bite", "caught");
        return;
      }
    }
  }

  /** An alarm watchman runs to his bell; a solid, a closed gate or a crate in the way stops him. */
  private runToBell(gi: number) {
    const g = this.s.guards[gi], bell = g.bell!;
    g.rx += g.face * T.guard.run * DT;
    let n = Math.trunc(g.rx);
    g.rx -= n;
    while (n !== 0 && g.x !== bell) {
      const nx = g.x + g.face;
      const r = guardRect({ x: nx, feet: g.feet });
      if (this.solidIn(r.x, r.y, r.w, r.h) || this.s.boxes.some((b) => !b.gone && rectHit(r.x, r.y, r.w, r.h, b.x, b.y, b.w, b.h))) { g.rx = 0; break; }
      g.x = nx; n -= g.face;
    }
    if (g.x === bell) {
      this.s.status = "caught"; this.s.caught = { guard: gi, who: g.saw ?? 0, alarm: true };
      this.s.events.push("bell", "caught");
    }
  }

  /** The guard's flashlight triangle: eye point, length, half-height at the far end. */
  cone(gi: number) {
    const g = this.s.guards[gi];
    return { ex: g.x + g.face * 8, ey: g.feet - T.guard.eyeUp, face: g.face, len: T.guard.coneLen, half: T.guard.coneHalf, near: T.guard.nearHalf };
  }

  private updateSight() {
    const s = this.s;
    for (let gi = 0; gi < s.guards.length; gi++) {
      const g = s.guards[gi];
      if (g.mode === "ko" || g.mode === "run") continue;
      const k = this.cone(gi);
      for (const c of s.chars) {
        const pts: [number, number][] = [
          [c.x + c.w / 2, c.y + c.h / 2], [c.x + c.w / 2, c.y + 4], [c.x + c.w / 2, c.y + c.h - 4], [c.x + 2, c.y + c.h / 2], [c.x + c.w - 2, c.y + c.h / 2],
        ];
        if (g.mode === "run") break;
        for (const [px, py] of pts) {
          if (!this.inCone(k, px, py)) continue;
          if (this.lineBlocked(k.ex, k.ey, px, py)) continue;
          if (g.bell !== undefined && g.x !== g.bell) {
            // alarm watchman: drops everything and runs for the bell
            g.mode = "run"; g.saw = c.who; g.rx = 0; g.face = g.bell > g.x ? 1 : -1; s.events.push("alarm");
            break;
          }
          s.status = "caught"; s.caught = { guard: gi, who: c.who }; s.events.push("caught");
          return;
        }
      }
    }
  }

  inCone(k: { ex: number; ey: number; face: number; len: number; half: number; near: number }, px: number, py: number): boolean {
    const dx = (px - k.ex) * k.face;
    if (dx <= 0 || dx > k.len) return false;
    return Math.abs(py - k.ey) <= k.near + (k.half - k.near) * (dx / k.len);
  }

  /** Line of sight: walls, closed doors, unbroken walls, lifts and boxes block it; glass does not. */
  lineBlocked(x0: number, y0: number, x1: number, y1: number): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 4));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) === 1) return true;
      const xi = Math.floor(x), yi = Math.floor(y);
      if (this.solidIn(xi, yi, 1, 1, true)) return true;
      for (const b of this.s.boxes) if (!b.gone && rectHit(xi, yi, 1, 1, b.x, b.y, b.w, b.h)) return true;
    }
    return false;
  }

  /** Where the beam stops (for drawing): walks along the cone's centre and edges. */
  beamEnd(gi: number, slope: number): [number, number] {
    const k = this.cone(gi);
    const steps = Math.ceil(k.len / 4);
    let lx = k.ex, ly = k.ey;
    for (let i = 1; i <= steps; i++) {
      const dx = (k.len * i) / steps;
      const x = k.ex + k.face * dx, y = k.ey + slope * (k.near + (k.half - k.near) * (dx / k.len));
      const xi = Math.floor(x), yi = Math.floor(y);
      if (this.solidIn(xi, yi, 1, 1, true)) break;
      let hit = false;
      for (const b of this.s.boxes) if (!b.gone && rectHit(xi, yi, 1, 1, b.x, b.y, b.w, b.h)) { hit = true; break; }
      if (hit) break;
      lx = x; ly = y;
    }
    return [lx, ly];
  }

  /** Default exit behavior for the legacy levels. Campaigns may require a live puzzle condition. */
  protected canCompleteExit(){return true;}

  // ---------- stars, exit, falling ----------
  private updateStarsExitFalls() {
    const s = this.s;
    const lv = this.lv;
    lv.stars.forEach((st, i) => {
      if (s.stars[i]) return;
      const sz = T.starSize;
      const sx = st.x * TILE + (TILE - sz) / 2, sy = st.y * TILE + (TILE - sz) / 2;
      for (const c of s.chars) if (rectHit(sx, sy, sz, sz, c.x, c.y, c.w, c.h)) { s.stars[i] = true; s.events.push("star"); break; }
    });
    const e = lv.exit;
    const ex = e.x * TILE, ey = e.y * TILE, ew = e.w * TILE, eh = e.h * TILE;
    let both = true;
    for (const c of s.chars) {
      const was = c.inExit;
      c.inExit = c.x >= ex && c.x + c.w <= ex + ew && c.y >= ey - 4 && c.y + c.h <= ey + eh && c.grounded;
      if (c.inExit && !was) s.events.push("exit-in");
      if (!c.inExit) both = false;
      if (c.y > this.H + 32) { s.status = "fell"; s.events.push("fell"); return; }
    }
    if (both && this.canCompleteExit()) { s.status = "won"; s.events.push("won"); }
  }

  starCount(): number { return this.s.stars.filter(Boolean).length; }
}

// ---------- helpers ----------
export function overlap1(a0: number, a1: number, b0: number, b1: number) { return a0 < b1 && b0 < a1; }
export function rectHit(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
  return ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
}
/** The solid parts of a gate (one, shrinking upwards) or a hatch (two leaves sliding apart) at opening `open`. */
export function doorRects(d: DoorState, open: number): { x: number; y: number; w: number; h: number }[] {
  if (!d.hatch) { const h = Math.ceil(d.h - open); return h > 0 ? [{ x: d.x, y: d.y, w: d.w, h }] : []; }
  const leaf = Math.ceil((d.w - open) / 2);
  return leaf > 0 ? [{ x: d.x, y: d.y, w: leaf, h: d.h }, { x: d.x + d.w - leaf, y: d.y, w: leaf, h: d.h }] : [];
}

export function guardRect(g: { x: number; feet: number }) {
  return { x: g.x - T.guard.w / 2, y: g.feet - T.guard.h, w: T.guard.w, h: T.guard.h };
}

function makeChar(who: Who, tx: number, ty: number): CharState {
  const p = who === 0 ? T.small : T.big;
  return {
    who, x: Math.round(tx * TILE + TILE / 2 - p.w / 2), y: (ty + 1) * TILE - p.h, w: p.w, h: p.h, rx: 0, ry: 0, vx: 0, vy: 0,
    grounded: false, face: 1, coyote: 0, jumpBuf: 0, jumpHeld: false, cut: true, kickT: 0, kickCd: 0, pushing: false, inExit: false,
  };
}

export function initialState(lv: LevelDef): WorldState {
  const liftH = 16;
  return {
    frame: 0,
    status: "play",
    chars: [makeChar(0, lv.spawns.small[0], lv.spawns.small[1]), makeChar(1, lv.spawns.big[0], lv.spawns.big[1])],
    boxes: (lv.boxes ?? []).map((b) => {
      const sz = b.big ? 2 * TILE : TILE;
      return { x: b.x * TILE, y: b.y * TILE, w: sz, h: sz, rx: 0, ry: 0, vx: 0, vy: 0, grounded: false, big: !!b.big, gone: false };
    }),
    doors: (lv.doors ?? []).map((d) => d.w
      ? { id: d.id, x: d.x * TILE, y: d.y * TILE, w: d.w * TILE, h: 12, open: d.inv ? d.w * TILE : 0, hatch: true }
      : { id: d.id, x: d.x * TILE + 6, y: d.y * TILE, w: TILE - 12, h: d.h * TILE, open: d.inv ? d.h * TILE : 0 }),
    breaks: (lv.breaks ?? []).map((b) => ({ x: b.x * TILE + 4, y: b.y * TILE, w: TILE - 8, h: b.h * TILE, broken: false, t: 0 })),
    lifts: (lv.lifts ?? []).map((L) => ({
      id: L.id, x: L.x * TILE, y: L.y * TILE, w: L.w * TILE, h: liftH, y1: L.y * TILE, y2: L.y2 * TILE, ry: 0, dir: 1, wait: L.stopFrames ?? T.liftWait, stopFrames: L.stopFrames, guardedShaft: L.guardedShaft,
      linked: [...(lv.buttons ?? []), ...(lv.switches ?? [])].some((b) => b.links.includes(L.id)),
    })),
    guards: (lv.guards ?? []).map((g) => {
      const x = g.x * TILE + TILE / 2;
      const x2 = (g.x2 ?? g.x) * TILE + TILE / 2;
      return {
        x, feet: (g.y + 1) * TILE, x1: Math.min(x, x2), x2: Math.max(x, x2), face: g.face ?? 1, mode: "walk" as const, t: 0,
        wait: Math.round((g.wait ?? T.guard.wait / 60) * 60), turn: Math.round((g.turn ?? 0) * 60), rx: 0,
        ...(g.bell !== undefined ? { bell: g.bell * TILE + TILE / 2 } : {}),
      };
    }),
    snakes: (lv.snakes ?? []).map((n) => ({
      x: n.x * TILE + (TILE - T.snake.w) / 2, y: (n.y + 1) * TILE - T.snake.h, w: T.snake.w, h: T.snake.h, rx: 0, ry: 0, vx: 0, vy: 0,
      grounded: false, face: n.face ?? -1, mode: "rest" as const, t: 0,
    })),
    pressed: (lv.buttons ?? []).map(() => false),
    switched: (lv.switches ?? []).map((sw) => !!sw.on),
    onSwitch: (lv.switches ?? []).map(() => false),
    stars: lv.stars.map(() => false),
    caught: null,
    events: [],
  };
}
