/**
 * Draws a World in chunks of 16 columns: block and ramp tiles, neon cyan edges on the corridor
 * side, hazards (spikes, spinning thorn wheels and gears), floating neon blockers and the finish portal.
 * 1.0.3: blockers and the portal are our own art (tools/draw_own_art.py).
 */
import Phaser from 'phaser';
import { GridWorld, Tile, type Hazard, type Ring, type World } from '../engine/world';
import { newShip, stepShip } from '../engine/ship';
import { ATLAS } from '../ui/kit';
import { PX } from './textures';

const CH = 16;
// Atlas frames (art v2): 1 tile each, placed top-left at setDisplaySize(PX, PX).
// 1.0.5: our own neon wall art (tools/draw_own_art.py) instead of the pack tiles.
const TEX: Record<number, string> = { [Tile.Block]: 'wall_block', [Tile.RampLR]: 'wall_rampLR', [Tile.RampLL]: 'wall_rampLL', [Tile.RampUL]: 'wall_rampUL', [Tile.RampUR]: 'wall_rampUR' };
/** Edge strips have a 1-tile glow core at 128 px after the 0.5 build. */
const EDGE_SCALE = PX / 128;
/** Spike frames: one per direction, never rotated; origin = base midpoint (manifest). */
const SPIKE: Record<string, { f: string; ox: number; oy: number }> = {
  up: { f: 'spike_neon_up', ox: 0.5, oy: 0.8528 }, down: { f: 'spike_neon_down', ox: 0.5, oy: 0.1472 },
  left: { f: 'spike_neon_left', ox: 0.8528, oy: 0.5 }, right: { f: 'spike_neon_right', ox: 0.1472, oy: 0.5 },
};
// Which sides of each tile type are full edges: [left, right, top, bottom].
const FULL: Record<number, [boolean, boolean, boolean, boolean]> = {
  [Tile.Empty]: [false, false, false, false],
  [Tile.Block]: [true, true, true, true],
  [Tile.RampLR]: [false, true, false, true],
  [Tile.RampLL]: [true, false, false, true],
  [Tile.RampUL]: [true, false, true, false],
  [Tile.RampUR]: [false, true, true, false],
};

interface Chunk {
  c: Phaser.GameObjects.Container;
  spin: { o: Phaser.GameObjects.Image; v: number }[];
  /** Blocker core glows, pulsed in update (phase per block); 1.0.7: mines and rings too (s = base scale, f = speed). */
  pulse: { o: Phaser.GameObjects.Image; p: number; s: number; f: number; lo?: number }[];
  ringIds: number[];
}

/** 1.0.7: ring art is 320 px with its tube at radius 104; drawn at ~0.8 tile radius. */
const RING_SCALE = (0.8 * PX) / 104;
/** 1.1 coin art: 148 px disc, drawn 1.25 tiles across. */
const COIN_SCALE = (1.25 * PX) / 148;
/** Mine art: spike tips 132 px across, drawn about one tile across. */
const MINE_SCALE = (1.02 * PX) / 132;

/** Columns either side of a chunk included in its flood fill (1.0.7). */
const REACH_PAD = 8;
/** Open columns kept after the finish portal; past them the world is closed wall. */
const END_ROOM = 4;

/**
 * The planned path's height at x: Endless worlds plan it (Builder.pathY); a level replays its
 * reference solution once and samples it.
 */
function pathOf(w: World): (x: number) => number {
  const b = w as unknown as { pathY?: (x: number) => number };
  if (typeof b.pathY === 'function') return (x) => b.pathY!(x);
  const g = w as GridWorld;
  const sol = g.data?.solution;
  if (!sol) return () => NaN;
  const ys: number[] = [];
  const s = newShip(w.startX, w.startY);
  let k = 0, held = sol.held0, guard = 0;
  while (!s.crashed && !s.finished && guard++ < 2_000_000) {
    while (k < sol.toggles.length && s.x >= sol.toggles[k] - 1e-7) { held = !held; k++; }
    stepShip(w, s, held);
    const c = Math.floor(s.x * 4);
    if (ys[c] === undefined) ys[c] = s.y;
  }
  return (x) => { const c = Math.floor(x * 4); return x < w.startX ? w.startY : ys[c] ?? NaN; };
}

/** Own blocker art: 256 px tile body inside a 352 px frame (glow margin). */
const BLOCKER_SCALE = PX / 256;
/** Portal art: the ring's half-height is 470 px in a 1080 px frame. */
const PORTAL_RY = 470, PORTAL_RX = 128;

/**
 * The finish: a pure neon portal (1.0.3) — halo, energy core, a spinning swirl squashed into the
 * oval, the ring, and sparks drifting into it. flash() plays when the ship crosses it.
 */
export class Portal {
  readonly c: Phaser.GameObjects.Container;
  private swirl: Phaser.GameObjects.Image;
  private swirl2: Phaser.GameObjects.Image;
  private ring: Phaser.GameObjects.Image;
  private core: Phaser.GameObjects.Image;
  private halo: Phaser.GameObjects.Image;
  private sparks: { o: Phaser.GameObjects.Image; t: number; q: number; sp: number }[] = [];
  private t = 0;

  constructor(private sc: Phaser.Scene, x: number, y: number, h: number) {
    const k = (h * 0.94) / (2 * PORTAL_RY);
    const c = (this.c = sc.add.container(x, y).setScale(k));
    this.halo = sc.add.image(0, 0, ATLAS, 'portal_halo').setBlendMode(Phaser.BlendModes.ADD);
    this.core = sc.add.image(0, 0, ATLAS, 'portal_core').setBlendMode(Phaser.BlendModes.ADD);
    // The swirl is round art: a container squashes it to the oval, so it spins inside the ring.
    const sq = sc.add.container(0, 0).setScale(PORTAL_RX / PORTAL_RY, 1);
    const r = (PORTAL_RY * 0.96) / 256;
    this.swirl = sc.add.image(0, 0, ATLAS, 'portal_swirl').setBlendMode(Phaser.BlendModes.ADD).setScale(r).setAlpha(0.85);
    this.swirl2 = sc.add.image(0, 0, ATLAS, 'portal_swirl').setBlendMode(Phaser.BlendModes.ADD).setScale(r * 0.62).setAlpha(0.7).setFlipX(true);
    sq.add([this.swirl, this.swirl2]);
    this.ring = sc.add.image(0, 0, ATLAS, 'portal_ring').setBlendMode(Phaser.BlendModes.ADD);
    c.add([this.halo, this.core, sq, this.ring]);
    for (let i = 0; i < 14; i++) {
      const o = sc.add.image(0, 0, ATLAS, 'fx_spark').setBlendMode(Phaser.BlendModes.ADD);
      c.add(o);
      this.sparks.push({ o, t: Math.random(), q: Math.random() * Math.PI * 2, sp: 0.35 + Math.random() * 0.35 });
    }
  }

  update(dt: number) {
    this.t += dt;
    this.swirl.rotation += dt * 1.6;
    this.swirl2.rotation -= dt * 2.4;
    const b = 0.5 + 0.5 * Math.sin(this.t * 3);
    this.core.setAlpha(0.75 + 0.25 * b);
    this.halo.setAlpha(0.55 + 0.3 * b);
    this.ring.setAlpha(0.9 + 0.1 * b);
    // Sparks spiral in from outside the ring to the centre, then start again.
    for (const s of this.sparks) {
      s.t += dt * s.sp;
      if (s.t >= 1) { s.t -= 1; s.q = Math.random() * Math.PI * 2; }
      const d = 1.35 * (1 - s.t), q = s.q + s.t * 2.2;
      s.o.setPosition(Math.cos(q) * PORTAL_RX * d, Math.sin(q) * PORTAL_RY * d);
      s.o.setScale(1.1 * (0.4 + 0.6 * (1 - s.t))).setAlpha(Math.min(1, s.t * 4) * (1 - s.t * 0.6));
    }
  }

  /** Small pulse when the ship comes out of it (start portal). */
  pulse() {
    const sc = this.sc;
    const f = sc.add.image(0, 0, ATLAS, 'fx_flare').setBlendMode(Phaser.BlendModes.ADD).setScale(0.3, 1.2).setAlpha(0.9);
    this.c.add(f);
    sc.tweens.add({ targets: f, scaleX: 0.9, scaleY: 2.4, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => f.destroy() });
    sc.tweens.add({ targets: this.c, scale: this.c.scale * 1.06, duration: 180, yoyo: true, ease: 'Sine.InOut' });
  }

  /** Bright pulse when the ship goes through. */
  flash() {
    const sc = this.sc;
    const f = sc.add.image(0, 0, ATLAS, 'fx_flare').setBlendMode(Phaser.BlendModes.ADD).setScale(0.6, 2.2).setAlpha(1);
    this.c.add(f);
    sc.tweens.add({ targets: f, scaleX: 1.6, scaleY: 4, alpha: 0, duration: 700, ease: 'Cubic.Out', onComplete: () => f.destroy() });
    sc.tweens.add({ targets: this.c, scale: this.c.scale * 1.08, duration: 220, yoyo: true, repeat: 2, ease: 'Sine.InOut' });
    sc.tweens.add({ targets: [this.ring, this.halo], alpha: 1, duration: 120, yoyo: true, repeat: 4 });
  }
}

export class WorldView {
  private chunks = new Map<number, Chunk>();
  readonly H: number;
  /** The finish portal, once its chunk is built (Play flashes it on finish). */
  gate: Portal | null = null;
  /** 1.0.5: the start portal the ship comes out of. */
  startPortal: Portal | null = null;
  /** 1.0.7: drawn rings by id. */
  private rings = new Map<number, { im: Phaser.GameObjects.Image; g: Phaser.GameObjects.Image; used: boolean; coin?: boolean }>();
  /** 1.1: coins this level already paid in Classic (drawn faded; they pay nothing again). */
  private ghost = new Set<number>();
  setPaidCoins(ids: number[]) {
    this.ghost = new Set(ids);
    for (const [id, d] of this.rings) if (d.coin && this.ghost.has(id)) { d.im.setAlpha(0.3); d.g.setVisible(false); }
  }
  /** 1.1: big coins spin by squeezing (scale x follows a cosine). */
  private coins: { o: Phaser.GameObjects.Image; p: number }[] = [];

  /** 1.0.7: a ring the ship flew through flashes big, then stays dim (it works once). */
  ringUsed(r: Ring) {
    const d = this.rings.get(r.id);
    if (!d || d.used) return;
    d.used = true;
    if (d.coin) { d.im.setVisible(false); d.g.setVisible(false); return; } // the scene flies it to the counter
    const sc = this.sc;
    const f = sc.add.image(d.im.x, d.im.y, ATLAS, `ring_${r.kind}_pulse`).setScale(RING_SCALE).setBlendMode(Phaser.BlendModes.ADD);
    d.im.parentContainer?.add(f);
    sc.tweens.add({ targets: f, scale: RING_SCALE * 2.4, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => f.destroy() });
    sc.tweens.add({ targets: d.im, scale: RING_SCALE * 1.25, duration: 110, yoyo: true, onComplete: () => d.im.setAlpha(0.35) });
    d.g.setVisible(false);
  }

  /** 1.0.7: after a revive the run's used rings are kept; rings it has not used are bright again. */
  syncRings(used: number[]) {
    for (const [id, d] of this.rings) {
      const u = used.includes(id);
      d.used = u;
      if (d.coin) { d.im.setVisible(!u); d.g.setVisible(!u && !this.ghost.has(id)); continue; }
      d.im.setAlpha(u ? 0.35 : 1); d.g.setVisible(!u);
    }
  }

  constructor(private sc: Phaser.Scene, private w: World, private layer: Phaser.GameObjects.Container) {
    this.H = w.height;
  }

  px(x: number) { return x * PX; }
  py(y: number) { return (this.H - y) * PX; }

  private solid(i: number, j: number) { return this.w.tile(i, j) !== Tile.Empty; }
  /** A block cell with open space above and below: a floating blocker, not part of a wall. */
  private floating(i: number, j: number) {
    return this.w.tile(i, j) === Tile.Block && j > 0 && j < this.H - 1 && !this.solid(i, j - 1) && !this.solid(i, j + 1);
  }
  /**
   * 1.0.7: empty cell the ship can reach. Flood fill over empty cells from the cells on the
   * planned path (per chunk, with a margin), so pockets behind thin floors and ceilings count as
   * wall. 1.0.5 used "solid somewhere below and above", which left those pockets open.
   */
  private corridor(i: number, j: number) {
    if (j < 0 || j >= this.H || this.solid(i, j)) return false;
    const n = Math.floor(i / CH);
    let m = this.reach.get(n);
    if (!m) { m = this.flood(n); this.reach.set(n, m); }
    return m[(i - (n * CH - REACH_PAD)) * this.H + j] === 1;
  }
  private reach = new Map<number, Uint8Array>();
  private pathYAt: ((x: number) => number) | null = null;
  private flood(n: number): Uint8Array {
    const H = this.H, i0 = n * CH - REACH_PAD, W = CH + 2 * REACH_PAD;
    const m = new Uint8Array(W * H);
    if (!this.pathYAt) this.pathYAt = pathOf(this.w);
    const stack: number[] = [];
    const push = (i: number, j: number) => {
      if (i < i0 || i >= i0 + W || j < 0 || j >= H || i < 0 || i > this.w.finishX + END_ROOM) return;
      const k = (i - i0) * H + j;
      if (m[k] || this.solid(i, j)) return;
      m[k] = 1; stack.push(i, j);
    };
    for (let i = Math.max(0, i0); i < i0 + W; i++) {
      if (i > this.w.finishX + 1) break;
      const y = this.pathYAt(i + 0.5);
      if (!Number.isFinite(y)) continue;
      for (const dy of [0, 0.5, -0.5, 1, -1]) push(i, Math.floor(y + dy));
    }
    while (stack.length) {
      const j = stack.pop()!, i = stack.pop()!;
      push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
    }
    return m;
  }

  private build(n: number): Chunk {
    const sc = this.sc;
    const c = sc.add.container(0, 0);
    const tiles: Phaser.GameObjects.Image[] = [];
    const bright: number[][] = [], dimL: number[][] = [];
    const H = this.H;
    const blockers: Phaser.GameObjects.Image[] = [];
    const pulse: Chunk['pulse'] = [];
    // 1.0.5: every cell that is not corridor is wall, including empty pockets behind the floor and
    // ceiling bands and PAD rows past the world's bottom and top, so walls read solid on screen.
    const PAD = 10;
    const kind = (i: number, j: number): Tile => {
      if (j < 0 || j >= H || i > this.w.finishX + END_ROOM) return Tile.Block;
      const t = this.w.tile(i, j);
      return t === Tile.Empty && !this.corridor(i, j) ? Tile.Block : t;
    };
    for (let i = n * CH; i < (n + 1) * CH; i++) {
      for (let j = -PAD; j < H + PAD; j++) {
        const t = kind(i, j);
        if (t === Tile.Empty) continue;
        if (j >= 0 && j < H && this.floating(i, j)) {
          // Own neon blocker art: its rim is the edge, so no edge strips here.
          const bx = this.px(i + 0.5), by = this.py(j + 0.5);
          blockers.push(sc.add.image(bx, by, ATLAS, 'blocker_neon').setScale(BLOCKER_SCALE));
          const g = sc.add.image(bx, by, ATLAS, 'blocker_neon_pulse').setScale(BLOCKER_SCALE).setBlendMode(Phaser.BlendModes.ADD);
          blockers.push(g);
          pulse.push({ o: g, p: (i * 0.7 + j * 1.3) % (Math.PI * 2), s: BLOCKER_SCALE, f: 2.6 });
          continue;
        }
        tiles.push(sc.add.image(this.px(i), this.py(j + 1), ATLAS, TEX[t]).setOrigin(0, 0).setDisplaySize(PX, PX));
        const f = FULL[t];
        const X0 = this.px(i), X1 = this.px(i + 1), Y0 = this.py(j), Y1 = this.py(j + 1); // Y0 is the bottom (larger)
        const side = (full: boolean, ni: number, nj: number, nSide: number, seg: number[]) => {
          if (!full) return;
          const nt = kind(ni, nj);
          if (FULL[nt][nSide]) return;
          (this.corridor(ni, nj) ? bright : dimL).push(seg);
        };
        side(f[0], i - 1, j, 1, [X0, Y0, X0, Y1]);
        side(f[1], i + 1, j, 0, [X1, Y0, X1, Y1]);
        side(f[2], i, j + 1, 3, [X0, Y1, X1, Y1]);
        side(f[3], i, j - 1, 2, [X0, Y0, X1, Y0]);
        if (t === Tile.RampLR || t === Tile.RampUL) bright.push([X0, Y0, X1, Y1]);
        if (t === Tile.RampLL || t === Tile.RampUR) bright.push([X0, Y1, X1, Y0]);
      }
    }
    c.add(tiles);
    // 1.0.5: neon tube edges (own art) on every wall side that faces the corridor; the core of a
    // tube is exactly one tile (or one diagonal) long, with round caps that join at the corners.
    const edges: Phaser.GameObjects.Image[] = [];
    for (const [x0, y0, x1, y1] of bright) {
      const diag = x0 !== x1 && y0 !== y1;
      const im = sc.add.image((x0 + x1) / 2, (y0 + y1) / 2, ATLAS, diag ? 'neon_edge_diag' : 'neon_edge').setScale(EDGE_SCALE);
      im.setRotation(Math.atan2(y1 - y0, x1 - x0)).setBlendMode(Phaser.BlendModes.ADD);
      edges.push(im);
    }
    void dimL;
    c.add(edges);
    c.add(blockers);
    // Hazards.
    const hz: Hazard[] = [];
    this.w.hazardsIn(n * CH, (n + 1) * CH - 1, hz);
    const spin: Chunk['spin'] = [];
    for (const h of hz) {
      if (h.kind === 'spike') {
        const sp = SPIKE[h.dir!];
        const im = sc.add.image(0, 0, ATLAS, sp.f).setOrigin(sp.ox, sp.oy).setScale(PX / 128);
        if (h.dir === 'up') im.setPosition(this.px(h.i + 0.5), this.py(h.j));
        else if (h.dir === 'down') im.setPosition(this.px(h.i + 0.5), this.py(h.j + 1));
        else if (h.dir === 'left') im.setPosition(this.px(h.i + 1), this.py(h.j + 0.5));
        else im.setPosition(this.px(h.i), this.py(h.j + 0.5));
        c.add(im);
      } else if (h.kind === 'mine') {
        // 1.0.7 neon mine: slow turn, fast blinking core.
        const im = sc.add.image(this.px(h.cx!), this.py(h.cy!), ATLAS, 'mine_neon').setScale(MINE_SCALE);
        const g = sc.add.image(im.x, im.y, ATLAS, 'mine_neon_pulse').setScale(MINE_SCALE).setBlendMode(Phaser.BlendModes.ADD);
        c.add([im, g]);
        spin.push({ o: im, v: 0.5 * (h.i % 2 ? 1 : -1) });
        pulse.push({ o: g, p: (h.i * 1.7) % (Math.PI * 2), s: MINE_SCALE, f: 6.5, lo: 0.15 });
      } else {
        const wheel = h.kind === 'wheel';
        const im = sc.add.image(this.px(h.cx!), this.py(h.cy!), ATLAS, wheel ? 'thorn_wheel' : 'neon_gear');
        im.setScale((wheel ? 1.75 : 1.62) * PX / im.width);
        // Soft violet halo behind (manifest: ADD, alpha 0.5, same scale).
        const aura = sc.add.image(im.x, im.y, ATLAS, 'hazard_aura').setScale(im.scale).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
        c.add([aura, im]);
        spin.push({ o: im, v: (wheel ? 1.4 : -1.0) * (h.i % 2 ? 1 : -1) });
      }
    }
    // 1.0.7 rings: the gate image plus a soft pulse; Play flashes and dims one when it is used.
    const rg: Ring[] = [];
    const ringIds: number[] = [];
    this.w.ringsIn?.(n * CH, (n + 1) * CH - 1, rg);
    for (const r of rg) {
      const x = this.px(r.x), y = this.py(r.y);
      if (r.kind === 'bonus') {
        // 1.1: the bonus is one big spinning coin, not a ring.
        const g = sc.add.image(x, y, ATLAS, 'coin_big_glow').setScale(COIN_SCALE).setBlendMode(Phaser.BlendModes.ADD);
        const im = sc.add.image(x, y, ATLAS, 'coin_big').setScale(COIN_SCALE);
        c.add([g, im]);
        pulse.push({ o: g, p: (r.i * 0.9) % (Math.PI * 2), s: COIN_SCALE, f: 4, lo: 0.4 });
        this.coins.push({ o: im, p: r.i * 0.7 });
        this.rings.set(r.id, { im, g, used: false, coin: true });
        if (this.ghost.has(r.id)) { im.setAlpha(0.3); g.setVisible(false); }
        ringIds.push(r.id);
        continue;
      }
      const g = sc.add.image(x, y, ATLAS, `ring_${r.kind}_pulse`).setScale(RING_SCALE).setBlendMode(Phaser.BlendModes.ADD);
      const im = sc.add.image(x, y, ATLAS, `ring_${r.kind}`).setScale(RING_SCALE);
      c.add([g, im]);
      pulse.push({ o: g, p: (r.i * 0.9) % (Math.PI * 2), s: RING_SCALE, f: 3.2, lo: 0.25 });
      this.rings.set(r.id, { im, g, used: false });
      ringIds.push(r.id);
    }
    // Portals: the finish fits the corridor at the finish column; 1.0.5 adds one at the start, around
    // the ship's start point, sized to the corridor there.
    const portalAt = (x: number, y?: number) => {
      const i = Math.floor(x);
      let j0 = 0, j1 = 0;
      if (y !== undefined) {
        // The run that contains the start point.
        j0 = j1 = Math.floor(y);
        while (j0 - 1 >= 0 && this.corridor(i, j0 - 1)) j0--;
        while (j1 + 1 < H && this.corridor(i, j1 + 1)) j1++;
      } else {
        while (j0 < H && !this.corridor(i, j0)) j0++;
        j1 = j0; while (j1 + 1 < H && this.corridor(i, j1 + 1)) j1++;
      }
      // 1.0.6: the start portal is centred on the ship's start point (the ship appears in its middle).
      const cy = y !== undefined ? y : (j0 + j1 + 1) / 2;
      const hh = y !== undefined ? 2 * Math.min(y - j0, j1 + 1 - y) : j1 + 1 - j0;
      const p = new Portal(sc, this.px(x), this.py(cy), Math.min(Math.max(hh, 1.6), 5) * PX);
      c.add(p.c);
      return p;
    };
    const fx = this.w.finishX;
    if (Number.isFinite(fx) && fx >= n * CH && fx < (n + 1) * CH) this.gate = portalAt(fx);
    const sx = this.w.startX;
    if (sx >= n * CH && sx < (n + 1) * CH) this.startPortal = portalAt(sx, this.w.startY);
    this.layer.add(c);
    return { c, spin, pulse, ringIds };
  }

  /** Shows the chunks that cover [x0, x1] (world units) and hides or frees the others. */
  update(x0: number, x1: number, dt: number) {
    const a = Math.floor(x0 / CH) - 1, b = Math.floor(x1 / CH) + 1;
    for (let n = Math.max(-1, a); n <= b; n++) if (!this.chunks.has(n)) this.chunks.set(n, this.build(n));
    for (const [n, ch] of this.chunks) {
      const on = n >= a && n <= b;
      ch.c.setVisible(on);
      if (n < a - 3) { for (const id of ch.ringIds) this.rings.delete(id); ch.c.destroy(); this.chunks.delete(n); continue; }
      if (on) {
        for (const s of ch.spin) s.o.rotation += s.v * dt;
        if (ch.pulse.length) {
          const t = this.sc.time.now / 1000;
          for (const p of ch.pulse) {
            const b = 0.5 + 0.5 * Math.sin(t * p.f + p.p);
            const lo = p.lo ?? 0.4;
            p.o.setAlpha(lo + (1 - lo) * b).setScale(p.s * (0.92 + 0.16 * b));
          }
        }
      }
    }
    const tc = this.sc.time.now / 1000;
    this.coins = this.coins.filter((k) => k.o.scene);
    for (const k of this.coins) if (k.o.visible) k.o.scaleX = COIN_SCALE * Math.max(0.12, Math.abs(Math.cos(tc * 2.6 + k.p)));
    if (this.gate && this.gate.c.parentContainer?.visible) this.gate.update(dt);
    if (this.startPortal && this.startPortal.c.parentContainer?.visible) this.startPortal.update(dt);
  }

  destroy() { for (const ch of this.chunks.values()) ch.c.destroy(); this.chunks.clear(); }
}
