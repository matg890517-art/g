// One level being played: input, the screw animations, the timer, boosters, undo and the end of the
// level. The UI (main.js) gives it hooks and shows popups; this file never touches the DOM.
import { Board } from './board.js';
import { TAP_R } from './geom.js';
import { audio } from './audio.js';
import { levelMode, timeLimit, moveLimit, stars as starsFor } from './modes.js';

export const REST_HINT = 3;             // s a loose plank rests on screws before its soft hint outline
// Diamond price of one more booster when the player has none left (the free counter is used first).
export const BOOSTERS = {
  undo:    { cost: 50 },
  unscrew: { cost: 50 },
  hammer:  { cost: 100 },
  hole:    { cost: 50 },                // "+1 Hole": adds a hole on a free grid spot
};
export const BOOSTER_NAMES = Object.keys(BOOSTERS);
// Screw animation timings (ms) and lift height (board px). Tune here.
// Everything runs 1.25x faster than 1.0.3 (up 180 -> 144 ms etc.), matching the physics speed-up.
export const ANIM = { up: 144, travel: 280, down: 160, squash: 72, lift: 28 };
// Booster effects (seconds); each one stays under ~1.2 s and locks input while it plays.
export const FX = {
  drill:  { drop: 0.144, spin: 0.48, lift: 0.176 },          // +1 Hole
  driver: { in: 0.176, twist: 0.36, out: 0.24, lift: 34 },   // Unscrew
  hammer: { wind: 0.12, swing: 0.28, hold: 0.2, fade: 0.16 },
  shake:  { px: 4, time: 0.12 },
};
// Hammer sprite geometry (ui/ico_hammer.png drawn 120 px wide): the pivot is the handle's end at
// (15, 97) in the image; the striking face (lower-right end of the head) is at (107, 64) and faces
// along (0.81, 0.586). HAMMER.hit turns that face straight down; reach is pivot -> face at that angle.
export const HAMMER = (() => {
  const pivot = [15, 97], face = [107, 64], n = [0.81, 0.586];
  const hit = Math.PI / 2 - Math.atan2(n[1], n[0]);
  const vx = face[0] - pivot[0], vy = face[1] - pivot[1], c = Math.cos(hit), s = Math.sin(hit);
  return { pivot, size: 120, hit, reach: [vx * c - vy * s, vx * s + vy * c] };
})();
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeInCubic = k => k * k * k;

const easeOutCubic = k => 1 - (1 - k) ** 3;
const easeInOut = k => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const backOut = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
const TAU = Math.PI * 2;

export class Session {
  constructor(M, levelNo, levelData, hooks) {
    this.M = M;
    this.levelNo = levelNo;
    this.hooks = hooks;
    this.board = new Board(M, levelData, { events: {
      hit: () => { if (this.firstTouch) audio.play('wood_hit'); },
      fall: () => audio.play('fall'),
    } });
    // Time levels have a timer, Move levels a move limit (src/modes.js)
    this.kind = levelMode(levelNo);
    this.limit = this.kind === 'move' ? moveLimit(levelData) : timeLimit(levelData);
    this.timer = this.kind === 'time' ? this.limit : 0; this.tAcc = 0;
    this.maxMoves = this.kind === 'move' ? this.limit : Infinity;
    this.bought = 0;                        // seconds or moves bought to continue (don't count for stars)
    this.outT = 0;                          // s the board has been still with no moves left
    this.dead = false;                      // the position is a proven dead end (main.js shows "No way out!")
    this.rest = new Map();                  // plank -> seconds resting on screws without a screw of its own
    // The animated screw: { screw, phase: up|held|travel|down|squash, t, x, y, tx, ty, next }
    this.sc = null;
    this.hidden = new Set();
    this.snaps = [{ state: this.board.snapshot(), move: null }];   // REQ-SETUP-8 snapshot 0
    this.mode = null;                      // armed booster: 'unscrew' | 'hammer' | 'hole'
    this.spotFilter = () => true;          // main.js keeps "+1 Hole" spots inside the visible board
    this.visibleBottom = Infinity;         // board y of the frame's bottom edge (main.js)
    this.holePops = [];
    this.ended = false; this.paused = false; this.firstTouch = false;
    this.time = 0; this.acc = 0;
    this.adContinues = 0;                  // continues from a watched ad (src/offers.js)
    this.played = 0;                       // s really played: from the first tap, without popups and pauses
    this.used = 0;                         // boosters used this level (each costs a star)
    this.particles = []; this.pops = []; this.hammer = null; this.drill = null; this.driver = null;
    this.shakeT = 0;
    this.stuckT = 0; this.stuckCheck = 0; this.checkedKey = null;
    this.tut = levelNo === 1 ? 0 : -1;     // REQ-SETUP-7 / REQ-PROG-7
  }

  get totalMoves() { return this.snaps.length; }
  get lifted() { return !!(this.sc && this.sc.phase === 'held'); }
  // An animation is running: taps are blocked.
  get busy() { return !!((this.sc && this.sc.phase !== 'held') || this.hammer || this.drill || this.driver); }
  // Screen shake in px for the renderer (none with "reduce motion").
  get shakePx() { return !REDUCED && this.shakeT > 0 ? FX.shake.px : 0; }

  // ---------------------------------------------------------------- frame
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (this.paused) return;
    if (this.firstTouch && !this.ended) this.played += dt;
    // physics at a fixed 60 Hz
    this.acc += dt;
    while (this.acc >= 1 / 60) { this.board.step(); this.acc -= 1 / 60; }
    // timer (REQ-TIME-1): starts with the player's first tap
    if (this.kind === 'time' && !this.ended && this.firstTouch && this.timer > 0) {
      this.tAcc += dt;
      while (this.tAcc >= 1 && this.timer > 0) {
        this.tAcc -= 1; this.timer--;
        this.hooks.timer(this.timer);
        if (this.timer === 0) { this.dropLift(); this.hooks.timeUp(); return; }
      }
    }
    this.animate(dt);
    // a loose plank that has dropped fully below the visible board is gone (the win needn't wait for it)
    if (!this.ended) for (const p of this.board.alive()) {
      if (!p.isStatic && p.body.bounds.min.y > this.visibleBottom && this.board.pinCount(p) === 0) this.board.kill(p);
    }
    // win (REQ-END-1)
    if (!this.ended && !this.board.alive().length) {
      this.ended = true;
      this.hooks.ended();
      this.dropLift();
      this.setMode(null);
      audio.play('success');
      this.dead = false;
      setTimeout(() => this.hooks.win(this.stars(), this.used), 300);
    }
    this.checkStuck(dt);
  }

  // Screw moves on the board now (an undone move doesn't count; boosters never spend one).
  get moves() { let n = 0; for (const s of this.snaps) if (s.move) n++; return n; }
  get movesLeft() { return this.maxMoves - this.moves; }
  // Stars (src/modes.js): from time or moves left, not counting bought ones; -1 per booster, min 1.
  stars() {
    const left = this.kind === 'move' ? this.movesLeft - this.bought : this.timer - this.bought;
    return starsFor(this.kind, left, this.limit, this.used);
  }
  // A booster acted: count it against the stars, then let the UI take it off the counter.
  useUp(name) {
    this.used++;
    this.hooks.consume(name, this.used);
  }

  // ---------------------------------------------------------------- screw animation
  // Start a phase; `next` runs when it ends.
  phase(name, next, extra = {}) {
    Object.assign(this.sc, { phase: name, t: 0, next }, extra);
    if (name === 'down') audio.play('screw_insert');
    if (name === 'squash') audio.play('tick');
  }
  animSc(dt) {
    const S = this.sc;
    if (!S || S.phase === 'held') return;
    S.t += dt * 1000;
    const dur = ANIM[S.phase];
    const k = Math.min(1, S.t / dur);
    if (k >= 1) {
      if (S.phase === 'travel') { S.x = S.tx; S.y = S.ty; }
      const next = S.next;
      S.next = null;
      if (next) next(); else S.phase = 'held';
    }
  }
  // Screw-in at the current spot, then squash, then `done`.
  screwIn(done) {
    this.phase('down', () => {
      if (done.mid) done.mid();
      this.phase('squash', () => { this.sc = null; done(); });
    });
  }

  animate(dt) {
    this.animSc(dt);
    this.animHammer(dt);
    this.animDrill(dt);
    this.animDriver(dt);
    this.shakeT = Math.max(0, this.shakeT - dt);
    for (const hp of this.holePops) hp.t += dt / 0.28;
    this.holePops = this.holePops.filter(hp => hp.t < 1);
    for (const q of this.particles) { q.t += dt; q.vy += (q.g ?? 900) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt; }
    this.particles = this.particles.filter(q => q.t < q.life);
    for (const p of this.pops) p.t += dt * 1.6;
    this.pops = this.pops.filter(p => p.t < 1);
  }

  // ---------------------------------------------------------------- booster effects
  shakeScreen() { this.shakeT = FX.shake.time; }
  burst(kind, x, y, n, color) {
    const P = this.particles;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 60 + Math.random() * 160;
      if (kind === 'smoke') P.push({ smoke: true, g: -40, x: x + (Math.random() - 0.5) * 16, y, vx: Math.cos(a) * 40, vy: -30 - Math.random() * 50, r: 0, vr: 0, s: 6 + Math.random() * 6, t: 0, life: 0.5 + Math.random() * 0.3, c: Math.random() < 0.5 ? '#f2f2f2' : '#cfcfcf' });
      if (kind === 'star') P.push({ star: true, g: 500, x, y, vx: Math.cos(a) * v * 1.4, vy: Math.sin(a) * v - 160, r: Math.random() * 6, vr: (Math.random() - 0.5) * 10, s: 7 + Math.random() * 4, t: 0, life: 0.6 + Math.random() * 0.25, c: '#ffd23a' });
      if (kind === 'spark') P.push({ spark: true, g: 0, x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, r: 0, vr: 0, s: 3 + Math.random() * 3, t: 0, life: 0.35 + Math.random() * 0.2, c: '#fff6b0' });
      if (kind === 'dust') P.push({ dust: true, g: 0, x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 60 - 20, r: 0, vr: 0, s: 5 + Math.random() * 4, t: 0, life: 0.45 + Math.random() * 0.2, c: '#e8c48a' });
    }
    if (kind === 'chips') this.chips(x, y, color, n);
  }

  // Hammer: it turns around the END OF ITS HANDLE (the wrist), not its head. It appears resting,
  // winds the head up, swings down accelerating until the face strikes the tapped point (impact =
  // burst + shake + hit), recoils a little and settles back on the plank. The renderer draws the
  // hammer with the handle end at the pivot; HAMMER_HIT is the angle where the face lands on (H.x, H.y).
  animHammer(dt) {
    const H = this.hammer;
    if (!H) return;
    const F = FX.hammer, HIT = HAMMER.hit;
    H.t += dt;
    const strike = F.swing * 0.65;                                     // time from top of the swing to impact
    if (H.t < F.wind) H.angle = HIT - 0.35 - 1.05 * easeOutCubic(H.t / F.wind);       // lift the head
    else if (H.t < F.wind + strike) H.angle = HIT - 1.4 * (1 - easeInCubic((H.t - F.wind) / strike));
    else {
      const u = H.t - F.wind - strike, rec = 0.18;
      H.angle = u < rec ? HIT - 0.2 * Math.sin(Math.PI * u / rec) * (1 - u / rec * 0.3) : HIT;   // small recoil, clear stop
    }
    if (!H.hit && H.t >= F.wind + strike) {
      H.hit = true;
      audio.play('hammer');
      this.shakeScreen();
      this.burst('chips', H.x, H.y, 16, H.plank.color);
      this.burst('star', H.x, H.y, 6);
      this.burst('dust', H.x, H.y, 8);
    }
    const end = F.wind + F.swing + F.hold;
    if (H.hit && H.plank.alive && H.t >= F.wind + F.swing) { this.burst('chips', H.x, H.y, 10, H.plank.color); this.board.smash(H.plank); }
    H.alpha = H.t < end ? Math.min(1, H.t * 10) : Math.max(0, 1 - (H.t - end) / F.fade);
    if (H.t >= end + F.fade) { this.hammer = null; this.pushSnap(null); this.hooks.changed(); }
  }

  // +1 Hole: the drill drops in at an angle, spins ~600 ms pushing down, then lifts; the hole fades in.
  animDrill(dt) {
    const D = this.drill;
    if (!D) return;
    const F = FX.drill;
    D.t += dt;
    const t = D.t;
    if (t < F.drop) { const e = easeOutCubic(t / F.drop); D.ox = 90 * (1 - e); D.oy = -150 * (1 - e); D.tilt = 0.55 - 0.35 * e; D.push = 0; D.alpha = Math.min(1, t * 12); }
    else if (t < F.drop + F.spin) {
      const k = (t - F.drop) / F.spin;
      D.ox = 0; D.oy = 0; D.tilt = 0.2; D.push = 5 * easeOutCubic(k); D.alpha = 1;
      D.jx = REDUCED ? 0 : (Math.random() - 0.5) * 2.4; D.jy = REDUCED ? 0 : (Math.random() - 0.5) * 2.4;
      D.acc = (D.acc || 0) + dt;
      if (D.acc > 0.06) { D.acc = 0; this.burst('smoke', D.x, D.y - 4, 1); this.burst('chips', D.x, D.y, 1, 'brown'); }
    } else {
      const k = Math.min(1, (t - F.drop - F.spin) / F.lift), e = easeInCubic(k);
      D.jx = D.jy = 0; D.ox = 60 * e; D.oy = -170 * e; D.tilt = 0.2 + 0.4 * e; D.push = 5 * (1 - e); D.alpha = 1 - k;
      if (!D.made) { D.made = true; this.addHole(D); }
    }
    if (t >= F.drop + F.spin + F.lift) this.drill = null;
  }

  // Unscrew, in three steps: (1) the screwdriver flies in to the screw, which stays seated where it is;
  // (2) the tip sits in the screw and twists 2.5 turns while the screw rises with it (same easing as a
  // screw move); (3) driver and screw fly off together with a sparkle trail.
  animDriver(dt) {
    const D = this.driver;
    if (!D) return;
    const F = FX.driver;
    D.t += dt;
    const t = D.t, s = D.screw;
    let lift = 0, rot = 0, dx = 0, dy = 0, alpha = 1, tilt = 0, carried = false;
    if (t < F.in) {                                                   // driver comes to the screw
      const e = easeOutCubic(t / F.in);
      dx = 200 * (1 - e); dy = -260 * (1 - e); tilt = 0.6 * (1 - e); alpha = Math.min(1, t * 10);
    } else if (t < F.in + F.twist) {                                  // tip in the screw: twist and lift
      if (!D.twisting) { D.twisting = true; audio.play('unscrew'); }
      const e = easeOutCubic((t - F.in) / F.twist);
      lift = F.lift * e; rot = -2.5 * TAU * e; carried = true;
    } else {                                                          // both leave together
      if (!D.gone) {
        D.gone = true;
        this.board.unscrew(s);                                       // the planks it held react now
        this.useUp('unscrew');
        this.pushSnap(null);
        this.hooks.changed();
        audio.play('pop'); audio.play('star');
      }
      const k = Math.min(1, (t - F.in - F.twist) / F.out), e = easeInCubic(k);
      lift = F.lift; rot = -2.5 * TAU; dx = 240 * e; dy = -300 * e; tilt = -0.5 * e; alpha = 1 - k * k; carried = true;
      this.burst('spark', s.x + dx, s.y - lift + dy, 2);
    }
    // screw: seated at its own spot until the driver has arrived, then carried by the tip
    const screw = carried ? { x: s.x + dx, y: s.y - lift + dy, lift, rot } : { x: s.x, y: s.y, lift: 0, rot: 0 };
    D.view = { sx: s.x, sy: s.y, screw, x: s.x + dx, y: s.y - lift + dy, tilt, alpha, rot, gone: !!D.gone };
    if (t >= F.in + F.twist + F.out) { this.driver = null; this.hidden.delete(s); }
  }

  chips(x, y, color, n) {
    const C = { blue: '#2f8fd8', brown: '#c8762e', pink: '#f46a86', grey: '#9ba1a7', yellow: '#fcc21b', green: '#6cc02a' }[color] || '#c8762e';
    for (let i = 0; i < n; i++) {
      this.particles.push({ x, y, vx: (Math.random() - 0.5) * 520, vy: -Math.random() * 420 - 80, r: Math.random() * 6, vr: (Math.random() - 0.5) * 16, s: 5 + Math.random() * 6, t: 0, life: 0.9 + Math.random() * 0.4, c: C });
    }
  }

  // The animated screw as layers for the renderer: shadow at (sx, sy), shaft, head at (x, y).
  // Unscrew and screw-in each use ONE eased progress e for height, spin, shaft, scale and shadow, so
  // the spin ends exactly when the screw is up or seated. A screw at rest is at 0°; squash never spins.
  liftView() {
    const S = this.sc;
    if (!S) return null;
    const L = ANIM.lift, k = Math.min(1, S.t / (ANIM[S.phase] || 1));
    let lift = L, rot = 0, scale = 1.15, sw = 1.4, sa = 0.2, x = S.x, y = S.y, arc = 0;
    if (S.phase === 'up') { const e = easeOutCubic(k); lift = L * e; rot = -TAU * e; scale = 1 + 0.15 * e; sw = 1 + 0.4 * e; sa = 0.35 - 0.15 * e; }
    else if (S.phase === 'held') lift = L + Math.sin(this.time * TAU / 0.8) * 2;
    else if (S.phase === 'travel') { const e = easeInOut(k); x = S.x + (S.tx - S.x) * e; y = S.y + (S.ty - S.y) * e; arc = 20 * Math.sin(Math.PI * k); }
    else if (S.phase === 'down') { const e = easeOutCubic(k); lift = L * (1 - e); rot = TAU * e; scale = 1.15 - 0.15 * e; sw = 1.4 - 0.4 * e; sa = 0.2 + 0.15 * e; }
    else if (S.phase === 'squash') { lift = 0; sw = 1; sa = 0.35; scale = k < 0.4 ? 1 - 0.08 * (k / 0.4) : 0.92 + 0.08 * backOut((k - 0.4) / 0.6); }
    if (k >= 1 && S.phase !== 'held') rot = 0;
    return { sx: x, sy: y, x, y: y - lift - arc, shaft: lift, rot, scale, sw, sa };
  }

  // The hole the tutorial hand points at: the highest open one (the level's free holes sit above the bar).
  tutHole() {
    const open = this.board.holes.filter(o => o.open && this.board.validHole(o));
    return open.sort((a, b) => a.y - b.y)[0] || null;
  }

  // "+1 Hole" spots shown while that booster is armed.
  spots() { return this.board.freeSpots().filter(this.spotFilter); }

  // View state for the renderer.
  view() {
    let hand = null;
    // Level 1 shows both moves: tut 0/1 = first screw -> a free hole, tut 2/3 = the pivot screw -> the
    // other free hole (both holes are above the bar, off its swing, so the plank falls cleanly).
    const step = this.tut === 0 || this.tut === 1 ? 1 : this.tut === 2 || this.tut === 3 ? 3 : 0;
    if (step && (this.tut === step - 1 || (this.tut === step && !this.sc))) { const s = this.board.screws[0]; if (s) hand = { x: s.x, y: s.y, text: 'touchRemove' }; }
    else if (step && this.tut === step && this.lifted) { const h = this.tutHole(); if (h) hand = { x: h.x, y: h.y, text: 'touchPlace' }; }
    return {
      time: this.time, hidden: this.hidden, lift: this.liftView(), mode: this.mode, pops: this.pops, particles: this.particles,
      hammer: this.hammer, drill: this.drill, driver: this.driver && this.driver.view, hand, highlightHoles: (this.tut === 1 || this.tut === 3) && this.lifted,
      spots: this.mode === 'hole' ? this.spots() : null, holePops: this.holePops, rest: this.restHints(),
    };
  }

  // ---------------------------------------------------------------- input
  tap(x, y) {
    if (this.ended || this.paused || this.busy) return;
    if (this.kind === 'move' && this.movesLeft <= 0 && !this.sc) return;   // out of moves: only boosters or a continue
    if (!this.firstTouch) { this.firstTouch = true; this.hooks.firstTouch(); }
    const b = this.board;
    const near = (list, ok) => {
      let best = null, bd = TAP_R;
      for (const o of list) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd && ok(o)) { bd = d; best = o; } }
      return best;
    };
    const screw = near(b.screws, s => b.canLift(s));

    if (this.mode === 'unscrew') {
      if (screw) {
        this.driver = { screw, t: 0 };
        this.hidden.add(screw);
        this.setMode(null);
      }
      return;
    }
    if (this.mode === 'hammer') {
      const p = b.plankAt(x, y);
      if (p) {
        this.hammer = { plank: p, x, y, t: 0, angle: HAMMER.hit - 0.35, alpha: 0, hit: false };
        this.setMode(null);
        this.useUp('hammer');
      }
      return;
    }
    if (this.mode === 'hole') {
      const spot = near(this.spots(), () => true);
      if (spot) { this.drill = { x: spot.x, y: spot.y, t: 0, made: false }; this.setMode(null); audio.play('drill'); }
      return;
    }

    if (this.lifted) {
      const S = this.sc, s = S.screw;
      if (screw === s) {                                                  // REQ-LOOP-3 cancel: screw back in
        this.screwIn(() => this.hidden.delete(s));
        return;
      }
      const hole = near(b.holes, h => h.open);                            // only open holes while lifted
      if (hole) {
        const nw = b.beginMove(s, hole);                                  // REQ-LOOP-4 place
        if (nw) {
          this.hidden.add(nw);
          const from = { x: s.x, y: s.y };
          const done = () => { this.hidden.delete(nw); if (this.tut === 1 || this.tut === 3) this.tut++; this.hooks.changed(); };
          done.mid = () => {                                              // seated: the old screw goes, physics re-evaluates
            b.finishMove(s); this.hidden.delete(s);
            this.pushSnap({ from, to: { x: hole.x, y: hole.y } });
          };
          this.phase('travel', () => this.screwIn(done), { tx: hole.x, ty: hole.y });
          return;
        }
      }
      if (screw) { this.dropLift(); this.liftScrew(screw); }              // REQ-LOOP-2 switch
      return;                                                             // REQ-PLACE-6 invalid tap: nothing
    }
    if (screw) this.liftScrew(screw);                                     // REQ-LOOP-1 lift
  }

  // "+1 Hole": the hole fades in with a dust ring. Earlier undo states keep it too.
  addHole(spot) {
    const h = this.board.addHoleAt(spot.x, spot.y);
    for (const sn of this.snaps) sn.state.holes.push({ id: h.id, x: h.x, y: h.y });
    for (const sn of this.snaps) sn.state.nextId = Math.max(sn.state.nextId, this.board.nextId);
    this.holePops.push({ h, t: 0 });
    this.particles.push({ ring: true, g: 0, x: h.x, y: h.y, vx: 0, vy: 0, r: 0, vr: 0, s: 14, t: 0, life: 0.4, c: '#e8c48a' });   // dust ring
    this.burst('dust', h.x, h.y, 10);
    audio.play('pop');
    this.useUp('hole');
    this.hooks.changed();
  }

  liftScrew(s) {
    this.sc = { screw: s, phase: 'up', t: 0, x: s.x, y: s.y, next: null };
    this.hidden.add(s);
    audio.play('screw_click');
    if (this.tut === 0 || this.tut === 2) this.tut++;
  }
  // Put a waiting screw straight back (switching screws, popups, level end). Running animations finish.
  dropLift() {
    if (!this.lifted) return;
    this.hidden.delete(this.sc.screw);
    this.sc = null;
  }

  pushSnap(move) { this.snaps.push({ state: this.board.snapshot(), move }); this.dead = false; this.hooks.moves(this.moves, this.maxMoves); }

  // ---------------------------------------------------------------- boosters
  // Whether a booster could do something right now (its counter and price are main.js's business).
  canUse(name) {
    if (this.levelNo <= 1 || this.ended || this.busy || this.mode) return false;
    if (name === 'undo') return this.totalMoves > 1;
    if (name === 'hole') return this.spots().length > 0;
    return true;
  }
  // Use one booster: Undo acts at once; the others arm and act on the next tap. hooks.consume(name)
  // fires when the booster actually does its job, so cancelling an armed booster costs nothing.
  start(name) {
    if (!this.canUse(name)) return false;
    if (name === 'undo') { this.undo(); this.useUp('undo'); }
    else this.setMode(name);
    this.hooks.changed();
    return true;
  }
  // Undo: the board goes back, and the last move plays in reverse (up at the new hole, back, in).
  undo() {
    if (this.snaps.length < 2) return;
    const { move } = this.snaps.pop();
    this.dropLift();
    this.sc = null; this.hidden.clear();
    this.board.restore(this.snaps[this.snaps.length - 1].state);
    this.stuckT = 0; this.dead = false; this.rest.clear();
    this.hooks.moves(this.moves, this.maxMoves);
    audio.play('reverse');
    if (!move) return;
    const s = this.board.screws.find(o => Math.abs(o.x - move.from.x) < 1 && Math.abs(o.y - move.from.y) < 1);
    if (!s) return;
    this.hidden.add(s);
    this.sc = { screw: s, phase: 'up', t: 0, x: move.to.x, y: move.to.y, next: null };
    this.sc.next = () => this.phase('travel', () => this.screwIn(() => this.hidden.delete(s)), { tx: move.from.x, ty: move.from.y });
  }
  setMode(m) {
    this.mode = m;
    if (m) this.dropLift();
    this.hooks.mode(m);
  }

  // Continue after running out (diamonds, main.js): more time or more moves. Bought amounts don't count
  // as "left" for the stars.
  addTime(sec) { this.timer += sec; this.bought += sec; this.hooks.timer(this.timer); }
  addMoves(n) { this.maxMoves += n; this.bought += n; this.outT = 0; this.hooks.moves(this.moves, this.maxMoves); }

  // ---------------------------------------------------------------- dead ends and resting planks
  // When everything has settled, ask main.js to check the position (hooks.settled: a background solver
  // proves a dead end or finds a way out; no legal move at all is a dead end by itself). A position is
  // only reported once; a move, an undo or a booster makes a new one.
  checkStuck(dt) {
    // loose planks lying on screws: after REST_HINT s they get a soft hint outline
    for (const p of this.board.planks) {
      const b = p.body, still = p.alive && !p.isStatic && this.board.pinCount(p) === 0 && Math.hypot(b.velocity.x, b.velocity.y) < 0.1 && Math.abs(b.angularVelocity) < 0.003;
      if (still) this.rest.set(p, (this.rest.get(p) || 0) + dt); else this.rest.delete(p);
    }
    if (this.ended || this.mode || this.busy || this.sc || this.dead) { this.stuckT = 0; this.outT = 0; return; }
    // Move levels: no moves left and the board has stopped without being cleared -> out of moves
    if (this.kind === 'move' && this.movesLeft <= 0) {
      this.outT = this.board.settled() ? this.outT + dt : 0;
      if (this.outT >= 0.6) { this.outT = -1e9; this.dropLift(); this.hooks.outOfMoves(); }
      return;
    }
    this.stuckCheck -= dt;
    if (this.stuckCheck > 0) return;
    this.stuckCheck = 0.4;
    this.stuckT = this.board.settled() ? this.stuckT + 0.4 : 0;
    if (this.stuckT < 0.8) return;
    // the position: move count, screw spots and plank poses (a plank that slid on counts as new)
    const key = this.snaps.length + ':' + this.board.screws.map(o => o.x + ',' + o.y).join(';') + '|' +
      this.board.planks.map(p => (p.alive ? `${Math.round(p.body.position.x / 2)},${Math.round(p.body.position.y / 2)},${Math.round(p.body.angle * 50)}` : '-')).join(';');
    if (key === this.checkedKey) return;
    this.checkedKey = key;
    if (this.board.legalMoves().length === 0) { this.deadEnd(); return; }
    this.hooks.settled(key, this.board.snapshot());
  }
  // main.js's solver proved there is no way out from position `key`
  solverSaysDead(key) { if (key === this.checkedKey && !this.ended && !this.busy && !this.sc) this.deadEnd(); }
  deadEnd() {
    if (this.dead || this.ended) return;
    this.dead = true;
    this.dropLift(); this.setMode(null);
    this.hooks.deadEnd();
  }
  // planks to outline softly (resting on screws for REST_HINT s)
  restHints() { const out = []; for (const [p, t] of this.rest) if (t >= REST_HINT && p.alive) out.push(p); return out; }

}
