// The board: planks, screws, holes and the physics that moves them.
// Implements the rules of the requirements doc (REQ-SETUP, REQ-PLACE, REQ-PHYS, REQ-UNDO) with no
// rendering and no timing, so the same code runs in the browser and in the level checker (Node).
//
// Depth: every plank has its own draw depth (1 = bottom). Screws always sit ON TOP of the stack they
// go through: a starting screw pins every plank whose wood is under it (a hole is cut in each) and
// sits just above the highest of them. Level data may name an owner plank; the screw is never drawn
// below it. A screw placed later sits just above the highest plank it pins, or on top of everything
// when it pins nothing.
// Hidden-screw rule: no plank may cover a screw it doesn't pin. Levels are checked for this (tools/
// levelgen.mjs, tools/checklevels.mjs). If one slips through, the old exception still applies (the
// screw's `over` set: those planks ignore it) and a warning is logged.
// Collisions: planks never touch each other (REQ-PHYS-3), but never pass through a screw either. A plank
// ignores a screw only if the screw pins it (or the safety-net `over` set above). Physics runs 3
// substeps per frame so a fast swing cannot jump through a screw.
import {
  ALIGN, COLS, GRID, HOLE_R, PHOLE_R, PLANK_R, ROWS, SCREW_R, KILL_Y, gx, gy, shapeDist, toLocal, toWorld,
} from './geom.js';

const TOP = 1000;
const STEP_MS = 1000 / 60;
export const SPEED = 1.25;          // physics runs 1.25x real time: falls and swings feel snappier
export const MU = 0.3;              // wood-on-steel friction between a plank and a screw (see contactFriction)
// A loose plank loses this share of its sideways speed every step (60 a second): it still swings off a
// screw it hits, but falls mostly down instead of being flung across the board like a pinball.
export const DRAG_X = 0.04;
const SUBSTEPS = 3;

let hooked = false;
function hookCollisionRule(M) {
  if (hooked) return;
  hooked = true;
  const base = M.Detector.canCollide;
  M.Detector.canCollide = (fa, fb) => {
    const a = fa.nb, b = fb.nb;
    if (!a || !b) return base(fa, fb);
    if (a.kind === b.kind) return false;                  // plank-plank and screw-screw never collide
    const plank = a.kind === 'plank' ? a.ref : b.ref;
    const screw = a.kind === 'plank' ? b.ref : a.ref;
    if (screw.pins.some(p => p.plank === plank)) return false;
    return !screw.over.has(plank.id);
  };
}

export class Board {
  // level: { planks: [{ type, pts:[[c,r]...], R?, color }], screws: [[c,r,owner]], holes: [[c,r]], lock: [c,r]|null }
  constructor(M, level, opts = {}) {
    this.M = M;
    this.level = level;
    this.events = opts.events || {};
    this.gravity = opts.gravity ?? 0.7;
    this.DRAGX = DRAG_X;   // sideways air drag of a loose plank (step)
    this.quiet = !!opts.quiet;
    hookCollisionRule(M);
    this.setup();
  }

  // ---------------------------------------------------------------- setup (REQ-SETUP-1..6)
  setup() {
    const M = this.M;
    this.engine = M.Engine.create({ enableSleeping: false, positionIterations: 6, velocityIterations: 8, constraintIterations: 4 });
    this.engine.gravity.y = this.gravity;
    this.world = this.engine.world;
    this.planks = []; this.screws = []; this.holes = [];
    this.nextId = 1;
    M.Events.on(this.engine, 'collisionStart', e => this.onCollide(e));

    // planks, bottom first; depth = order
    this.level.planks.forEach((def, i) => {
      const pts = def.pts.map(([c, r]) => [gx(c), gy(r)]);
      const plank = {
        id: i, depth: i + 1, color: def.color, alive: true, isStatic: true,
        type: def.type, R: def.R || 0, holes: [], fallArmed: true, hits: new Set(),
      };
      const body = this.makeBody(plank, pts);
      plank.shape = { type: def.type, R: def.R || 0, pts: pts.map(([x, y]) => [x - body.position.x, y - body.position.y]) };
      plank.body = body;
      this.planks.push(plank);
    });

    // a board hole under every starting screw (REQ-SETUP-4), then the free holes
    for (const [c, r, owner] of this.level.screws) {
      const x = gx(c), y = gy(r);
      const hole = this.addHole(x, y);
      // REQ-SETUP-5: the screw goes through every plank whose wood is under it and sits on top of them
      const through = this.planks.filter(p => this.dist(p, x, y) <= -PLANK_R * 0.5);
      const floor = owner != null && this.planks[owner] ? this.planks[owner].depth : 0;
      const screw = this.addScrew(x, y, Math.max(floor, ...through.map(p => p.depth)) + 0.5);
      screw.hole = hole.id;
      for (const p of this.planks) {
        if (p.depth > screw.depth) { if (this.dist(p, x, y) < SCREW_R + 4) screw.over.add(p.id); continue; }
        if (!through.includes(p)) continue;
        const [lx, ly] = toLocal(x, y, p.body.position, p.body.angle);
        p.holes.push([lx, ly]);
        this.pin(screw, p);
      }
    }
    for (const [c, r] of this.level.holes || []) this.addHole(gx(c), gy(r));

    // Hidden-screw rule: no screw may be covered by a plank it doesn't pin (`over` must stay empty).
    const hidden = this.screws.filter(sc => sc.over.size);
    if (hidden.length && typeof console !== 'undefined' && !this.quiet) console.warn('[nuts-bolts] screws covered by planks they do not pin:', hidden.map(sc => [(sc.x - GRID) / GRID, (sc.y - GRID) / GRID, [...sc.over]]));
    for (const p of this.planks) M.Body.setStatic(p.body, true);   // REQ-SETUP-6
    this.evaluate();                                                 // quirk Q1: physics runs from the start
    this.updateHoles();
  }

  makeBody(plank, pts) {
    const M = this.M, B = M.Bodies;
    // restitution 0: wood landing on a screw doesn't bounce or get kicked sideways (0.3 bounced like rubber).
    // friction 0: a plank only ever touches screws (smooth steel). Matter uses the lower friction of the
    // pair and forces static screws to 1, so this is the value that counts; with any friction Matter's
    // solver made a plank creep down a screw at a slow constant speed instead of sliding off.
    const opt = { friction: 0, frictionStatic: 0, restitution: 0, frictionAir: 0.004, density: 0.001 };
    const cap = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return B.rectangle((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len + PLANK_R * 2, PLANK_R * 2,
        { ...opt, angle: Math.atan2(b[1] - a[1], b[0] - a[0]), chamfer: { radius: PLANK_R - 0.5 } });
    };
    let parts = [];
    if (plank.type === 'disc') parts.push(B.circle(pts[0][0], pts[0][1], plank.R, opt, 40));
    else if (plank.type === 'line') for (let i = 0; i < pts.length - 1; i++) parts.push(cap(pts[i], pts[i + 1]));
    else {
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      parts.push(B.fromVertices(cx, cy, [pts.map(([x, y]) => ({ x, y }))], opt));
      for (let i = 0; i < pts.length; i++) parts.push(cap(pts[i], pts[(i + 1) % pts.length]));
    }
    // always a compound, so the body's angle starts at 0 and local coordinates line up with the shape
    const body = M.Body.create({ ...opt, parts });
    body.collisionFilter = { group: 0, category: 1, mask: 0xFFFFFFFF, nb: { kind: 'plank', ref: plank } };
    M.Composite.add(this.world, body);
    return body;
  }

  addHole(x, y) {
    const h = { id: this.nextId++, x, y, open: false };
    this.holes.push(h);
    return h;
  }

  addScrew(x, y, depth) {
    const M = this.M;
    const s = { id: this.nextId++, x, y, depth, pins: [], hole: null, over: new Set() };
    s.body = M.Bodies.circle(x, y, SCREW_R, { isStatic: true, restitution: 0 }, 24);   // friction: see makeBody
    s.body.collisionFilter = { group: 0, category: 1, mask: 0xFFFFFFFF, nb: { kind: 'screw', ref: s } };
    M.Composite.add(this.world, s.body);
    this.screws.push(s);
    return s;
  }

  pin(screw, plank) {
    const M = this.M, b = plank.body;
    const c = M.Constraint.create({
      pointA: { x: screw.x, y: screw.y }, bodyB: b,
      pointB: { x: screw.x - b.position.x, y: screw.y - b.position.y }, length: 0, stiffness: 1, damping: 0,
    });
    M.Composite.add(this.world, c);
    screw.pins.push({ plank, c });
  }

  removeScrew(s) {
    const M = this.M;
    this.moveNo = (this.moveNo || 0) + 1;                                // every move or unscrew starts here (re-arms tipping)
    for (const p of s.pins) M.Composite.remove(this.world, p.c);
    s.pins = [];
    M.Composite.remove(this.world, s.body);
    this.screws = this.screws.filter(o => o !== s);
  }

  // ---------------------------------------------------------------- queries
  dist(p, x, y) {
    const [lx, ly] = toLocal(x, y, p.body.position, p.body.angle);
    return shapeDist(p.shape, lx, ly);
  }
  holeWorld(p) { return p.holes.map(([lx, ly]) => toWorld(lx, ly, p.body.position, p.body.angle)); }
  pinCount(p) { let n = 0; for (const s of this.screws) for (const q of s.pins) if (q.plank === p) n++; return n; }
  alive() { return this.planks.filter(p => p.alive); }

  // The plank that covers this screw (drawn in front of it and overlapping it), or null (REQ-PLACE-1).
  coverOf(s) {
    let top = null;
    for (const p of this.planks) {
      if (!p.alive || p.depth <= s.depth) continue;
      if (this.dist(p, s.x, s.y) < SCREW_R - 4 && (!top || p.depth > top.depth)) top = p;
    }
    return top;
  }
  canLift(s) { return !this.coverOf(s); }

  // REQ-LOOP-5: a hole is open when no screw is in it.
  updateHoles() {
    for (const h of this.holes) {
      h.open = !this.screws.some(s => Math.abs(s.x - h.x) < SCREW_R && Math.abs(s.y - h.y) < SCREW_R);
    }
  }

  // REQ-PLACE-2..4. Returns the planks a screw placed here would pin, or null when the hole is invalid.
  checkHole(h) {
    if (!h.open) return null;
    const pins = [];
    for (const p of this.planks) {
      if (!p.alive) continue;
      let aligned = false;
      for (const [qx, qy] of this.holeWorld(p)) {
        const dx = Math.abs(qx - h.x), dy = Math.abs(qy - h.y);
        if (Math.hypot(dx, dy) >= HOLE_R + PHOLE_R - 2) continue;     // does not overlap the hole
        if (dx > ALIGN || dy > ALIGN) return null;                     // half over the hole: blocks it
        aligned = true;
      }
      const over = this.dist(p, h.x, h.y) < SCREW_R;                  // wood the new screw would sit in
      if (over && !aligned) return null;                              // solid wood over the hole
      if (aligned) pins.push(p);
    }
    return pins;
  }
  validHole(h) { return !!this.checkHole(h); }

  legalMoves() {
    const out = [];
    const holes = this.holes.filter(h => this.validHole(h));
    if (!holes.length) return out;
    for (const s of this.screws) if (this.canLift(s)) for (const h of holes) out.push([s, h]);
    return out;
  }

  // Topmost alive plank under a point (hammer target, quirk Q5 fixed).
  plankAt(x, y) {
    let top = null;
    for (const p of this.planks) if (p.alive && this.dist(p, x, y) < 0 && (!top || p.depth > top.depth)) top = p;
    return top;
  }

  settled() {
    for (const p of this.planks) {
      if (!p.alive || p.isStatic) continue;
      const v = p.body.velocity;
      if (Math.abs(v.x) > 0.06 || Math.abs(v.y) > 0.06 || Math.abs(p.body.angularVelocity) > 0.002) return false;
      if (this.pinCount(p) === 0 && p.body.position.y > 0 && !this.resting(p)) return false;
    }
    return true;
  }
  // Nothing is still falling: false only while an unpinned plank moves faster than 0.5 px/step.
  // Planks hanging on a pin may keep swinging; they don't stop the stuck check.
  calm() {
    for (const p of this.planks) {
      if (!p.alive || p.isStatic || this.pinCount(p) > 0) continue;
      const v = p.body.velocity;
      if (Math.hypot(v.x, v.y) > 0.5) return false;
    }
    return true;
  }
  resting(p) { return this.screws.some(s => s.depth > p.depth && !s.pins.some(q => q.plank === p) && this.dist(p, s.x, s.y) < SCREW_R + 3); }

  // ---------------------------------------------------------------- actions
  // REQ-LOOP-4 first half: the new screw appears in the hole and pins the planks there. The old screw
  // keeps holding until finishMove(). Returns the new screw, or null when the move is not allowed.
  beginMove(s, h) {
    if (!this.screws.includes(s) || !this.canLift(s)) return null;
    const pins = this.checkHole(h);
    if (!pins) return null;
    const depth = pins.length ? Math.max(...pins.map(p => p.depth)) + 0.5 : TOP;
    const n = this.addScrew(h.x, h.y, depth);
    n.hole = h.id;
    for (const p of pins) this.pin(n, p);
    h.open = false;
    return n;
  }
  // Second half: the old screw is destroyed and every plank's physics is re-evaluated.
  finishMove(old) {
    this.removeScrew(old);
    this.evaluate();
    this.updateHoles();
  }
  move(s, h) { const n = this.beginMove(s, h); if (n) this.finishMove(s); return n; }

  // Unscrew booster (REQ-PHYS-2): the screw is deleted outright.
  unscrew(s) { this.removeScrew(s); this.evaluate(); this.updateHoles(); }
  // Hammer booster: the plank is smashed and removed.
  smash(p) { this.kill(p); }
  // "+1 Hole" booster: grid spots where a new hole would be open and uncovered right now.
  freeSpots() {
    const out = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const x = gx(c), y = gy(r);
      if (this.holes.some(h => Math.hypot(h.x - x, h.y - y) < GRID * 0.6)) continue;
      if (this.screws.some(s => Math.hypot(s.x - x, s.y - y) < SCREW_R * 2)) continue;
      if (this.planks.some(p => p.alive && this.dist(p, x, y) < SCREW_R + 6)) continue;
      out.push({ x, y });
    }
    return out;
  }
  addHoleAt(x, y) { const h = this.addHole(x, y); this.updateHoles(); return h; }

  kill(p) {
    if (!p.alive) return;
    const M = this.M;
    p.alive = false;
    for (const s of this.screws) {
      const keep = [];
      for (const q of s.pins) { if (q.plank === p) M.Composite.remove(this.world, q.c); else keep.push(q); }
      s.pins = keep;
    }
    M.Composite.remove(this.world, p.body);
    if (this.events.killed) this.events.killed(p);
  }

  // REQ-PHYS-1: two or more screws freeze a plank; fewer lets it swing or fall.
  evaluate() {
    for (const p of this.planks) { p.tips = 0; p.still = 0; }       // a move changes what holds each plank
    const M = this.M;
    for (const p of this.planks) {
      if (!p.alive) continue;
      const stat = this.pinCount(p) >= 2;
      if (stat === p.isStatic) continue;
      p.isStatic = stat;
      if (stat) { M.Body.setVelocity(p.body, { x: 0, y: 0 }); M.Body.setAngularVelocity(p.body, 0); }
      M.Body.setStatic(p.body, stat);
      if (!stat) { M.Body.setVelocity(p.body, { x: 0, y: 0 }); M.Body.setAngularVelocity(p.body, 0); }
    }
  }

  step() {
    const n = this.substeps || SUBSTEPS, M = this.M;
    for (let i = 0; i < n; i++) { this.M.Engine.update(this.engine, STEP_MS * SPEED / n); this.contactFriction(); this.unsink(); }
    for (const p of this.planks) {
      if (!p.alive || p.isStatic) continue;
      if (p.body.position.y > KILL_Y && this.pinCount(p) === 0) { this.kill(p); continue; }   // a hanging plank stays
      if (p.fallArmed && p.body.velocity.y * 60 > 200 && this.pinCount(p) === 0) {
        p.fallArmed = false;
        if (this.events.fall) this.events.fall(p);
      }
      if (this.DRAGX && this.pinCount(p) === 0) M.Body.setVelocity(p.body, { x: p.body.velocity.x * (1 - this.DRAGX), y: p.body.velocity.y });
      this.tip(p);
    }
  }

  // A little friction, like wood on a round steel screw (Coulomb, MU = 0.3). Matter's own friction is
  // switched off for planks (MU on the plank body = 0): at any value, even 0.02, its solver made a plank
  // creep along a screw at a slow constant speed, both sliding down past one and lying across two. So
  // after each substep we apply friction ourselves at every plank-screw contact: the impulse that would
  // stop the contact point sliding (linear and angular), capped at MU x how hard the plank pressed on
  // the screw that substep. A plank leaning lightly on a screw presses little and slides past almost
  // freely; a plank lying across two screws presses with its weight and stays put (static friction).
  contactFriction() {
    for (const pair of this.engine.pairs.list) {
      if (!pair.isActive) continue;
      const A = pair.bodyA.parent, B = pair.bodyB.parent;
      const a = A.collisionFilter.nb, c = B.collisionFilter.nb;
      if (!a || !c || a.kind === c.kind) continue;
      const p = a.kind === 'plank' ? a.ref : c.ref;
      if (!p.alive || p.isStatic) continue;
      let J = 0, cx = 0, cy = 0, k = 0;
      for (const ct of pair.contacts) {
        if (!ct) continue;
        J += Math.abs(ct.normalImpulse || 0);                           // Matter stores it negative
        if (ct.vertex) { cx += ct.vertex.x; cy += ct.vertex.y; k++; }
      }
      if (J <= 0 || !k) continue;
      const body = p.body, n = pair.collision.normal, tx = -n.y, ty = n.x;
      const rx = cx / k - body.position.x, ry = cy / k - body.position.y;
      const w = body.angularVelocity;
      const vt = (body.velocity.x - w * ry) * tx + (body.velocity.y + w * rx) * ty;   // sliding speed at the contact
      const rt = rx * ty - ry * tx;
      const kEff = body.inverseMass + body.inverseInertia * rt * rt;
      if (!kEff) continue;
      const jt = Math.max(-MU * J, Math.min(MU * J, -vt / kEff));
      if (!jt) continue;
      this.M.Body.setVelocity(body, { x: body.velocity.x + jt * tx * body.inverseMass, y: body.velocity.y + jt * ty * body.inverseMass });
      this.M.Body.setAngularVelocity(body, w + jt * rt * body.inverseInertia);
    }
  }

  // Matter can't hold a round screw wedged in the inner corner of a bent plank (heart, frame, L): the two
  // segments push it opposite ways and it sinks, up to 30 px. So after each substep, a plank that has
  // sunk more than 2 px into a screw it doesn't pin is moved straight back out (along our exact plank
  // shape, the same distance the checks use) to 1.5 px, and its velocity into the screw is removed.
  unsink() {
    const M = this.M;
    for (const p of this.planks) {
      if (!p.alive || p.isStatic) continue;
      const bb = p.body.bounds;
      for (const s of this.screws) {
        if (s.x < bb.min.x - SCREW_R || s.x > bb.max.x + SCREW_R || s.y < bb.min.y - SCREW_R || s.y > bb.max.y + SCREW_R) continue;
        if (s.pins.some(q => q.plank === p) || s.over.has(p.id)) continue;
        const d = this.dist(p, s.x, s.y), pen = SCREW_R - d;
        if (pen <= 2) continue;
        // direction in which the screw gets farther from the plank (gradient of the distance)
        let gx = this.dist(p, s.x + 1, s.y) - this.dist(p, s.x - 1, s.y), gy = this.dist(p, s.x, s.y + 1) - this.dist(p, s.x, s.y - 1);
        const L = Math.hypot(gx, gy);
        if (L < 1e-6) continue;
        gx /= L; gy /= L;
        const push = pen - 1.5, own = this.screws.filter(o => o.pins.some(q => q.plank === p));
        if (own.length === 1) {
          // hanging on one screw: turn it around that screw (its pin would pull a plain shift straight back).
          // A small turn d moves the contact point c by d x perp(c - pin); we want it to move -g by `push`.
          const pv = own[0], rx = s.x - gx * d - pv.x, ry = s.y - gy * d - pv.y;
          const k = ry * gx - rx * gy;                                       // perp(r) . (-g)
          if (Math.abs(k) < 2) continue;                                     // pushing along the radius: turning can't help
          const da = Math.max(-0.05, Math.min(0.05, push / k));
          M.Body.rotate(p.body, da, { x: pv.x, y: pv.y });
          if (p.body.angularVelocity * da < 0) { M.Body.setAngularVelocity(p.body, 0); M.Body.setVelocity(p.body, { x: 0, y: 0 }); }
        } else {
          M.Body.translate(p.body, { x: -gx * push, y: -gy * push });       // plank moves away from the screw
          const v = p.body.velocity, into = v.x * gx + v.y * gy;           // plank moving along +g closes the gap
          if (into > 0) M.Body.setVelocity(p.body, { x: v.x - gx * into, y: v.y - gy * into });
        }
      }
    }
  }

  // Tipping: the simulation can balance a plank perfectly (an upright post on its last screw, a plank
  // on the tip of a screw) where real wood never stays. When a plank with no screw, or with one screw
  // and its weight not hanging below it, has been almost still for 0.3 s, it gets a tiny push (about a
  // degree a second) toward the side its weight is on, so an unstable balance topples.
  // It is never pushed when it already rests on a screw on that side (leaning against it, like a ladder
  // on a wall, or lying across two screws): that is a real support, and pushing it into the screw only
  // made it bounce off and fall back, over and over. At most 3 pushes per plank between two player
  // moves (moving again does not re-arm them). The side comes from the plank and move number (never
  // Math.random), so undo, replays and the level bot all see the same thing.
  tip(p) {
    const b = p.body, M = this.M;
    if (p.tipEpoch !== this.moveNo) { p.tipEpoch = this.moveNo; p.tips = 0; p.still = 0; }   // a move happened
    if (Math.hypot(b.velocity.x, b.velocity.y) > 0.15 || Math.abs(b.angularVelocity) > 0.002) { p.still = 0; return; }
    if ((p.tips || 0) >= 3) return;
    p.still = (p.still || 0) + 1;
    if (p.still < 18) return;                                           // ~0.3 s at 60 steps/s
    p.still = 0;
    const pins = this.pinCount(p), com = b.position;
    const near = this.screws.filter(sc => !sc.pins.some(q => q.plank === p) && !sc.over.has(p.id) && this.dist(p, sc.x, sc.y) < SCREW_R + 3);
    let side, pivot;
    if (pins === 1) {
      pivot = this.screws.find(sc => sc.pins.some(q => q.plank === p));
      const dx = com.x - pivot.x, dy = com.y - pivot.y;
      if (Math.hypot(dx, dy) < 6) return;                              // screwed through its middle: balanced like a seesaw
      if (dy > Math.abs(dx) * 0.25) return;                            // hanging below its screw: stable
      side = Math.abs(dx) > 1 ? Math.sign(dx) : 0;
    } else if (pins === 0) {
      if (!near.length) return;                                         // nothing to rest on: it is falling
      if (near.some(sc => sc.x < com.x - 4) && near.some(sc => sc.x > com.x + 4)) return;   // weight between two screws: a real support
      const mx = near.reduce((t, sc) => t + sc.x, 0) / near.length;
      side = Math.abs(com.x - mx) > 1 ? Math.sign(com.x - mx) : 0;
    } else return;
    if (!side) side = (p.id * 7 + this.nextId * 13) % 2 ? 1 : -1;      // exactly balanced: a fixed but varied side
    // already resting on a screw on that side? Turn the plank a hair that way and see if it presses in.
    if (near.length) {
      // the turn is about its screw, or (no screw) about the screw it sits on nearest its middle
      const c = pivot || near.reduce((o, sc) => Math.abs(sc.x - com.x) < Math.abs(o.x - com.x) ? sc : o);
      const before = near.map(sc => this.dist(p, sc.x, sc.y));
      M.Body.rotate(b, side * 0.03, c);
      const pressed = near.some((sc, i) => this.dist(p, sc.x, sc.y) < before[i] - 0.3);
      M.Body.rotate(b, -side * 0.03, c);
      if (pressed) { p.tips = 3; return; }                              // leaning on it: a real support, leave it
    }
    p.tips = (p.tips || 0) + 1;
    const k = 0.003 * p.tips;                                           // ~0.17, 0.35, 0.5 deg per step
    M.Body.setAngularVelocity(b, b.angularVelocity + side * k);
    if (pins === 0) M.Body.setVelocity(b, { x: b.velocity.x + side * 0.025, y: b.velocity.y });
  }

  onCollide(e) {
    if (!this.events.hit) return;
    for (const pair of e.pairs) {
      const a = pair.bodyA.parent.collisionFilter.nb, b = pair.bodyB.parent.collisionFilter.nb;
      if (!a || !b || a.kind === b.kind) continue;
      const plank = a.kind === 'plank' ? a.ref : b.ref, screw = a.kind === 'plank' ? b.ref : a.ref;
      if (plank.hits.has(screw.id)) continue;            // once per plank-screw pair
      plank.hits.add(screw.id);
      this.events.hit(plank, screw);
    }
  }

  // ---------------------------------------------------------------- undo (REQ-UNDO-1)
  snapshot() {
    return {
      nextId: this.nextId, moveNo: this.moveNo || 0,
      planks: this.planks.map(p => ({
        alive: p.alive, isStatic: p.isStatic, fallArmed: p.fallArmed, still: p.still || 0, tips: p.tips || 0,
        x: p.body.position.x, y: p.body.position.y, a: p.body.angle,
        vx: p.body.velocity.x, vy: p.body.velocity.y, av: p.body.angularVelocity,
      })),
      screws: this.screws.map(s => ({ id: s.id, x: s.x, y: s.y, depth: s.depth, hole: s.hole, pins: s.pins.map(q => q.plank.id), over: [...s.over] })),
      holes: this.holes.map(h => ({ id: h.id, x: h.x, y: h.y })),
    };
  }

  restore(snap) {
    const M = this.M;
    M.Composite.clear(this.world, false, true);
    this.nextId = snap.nextId; this.moveNo = snap.moveNo || 0;
    this.planks.forEach((p, i) => {
      const st = snap.planks[i];
      p.alive = st.alive; p.isStatic = st.isStatic; p.fallArmed = st.fallArmed; p.hits = new Set(); p.still = st.still || 0; p.tips = st.tips || 0;
      if (!p.alive) return;
      const pts = p.shape.pts.map(([x, y]) => [x + st.x, y + st.y]);
      p.body = this.makeBody(p, pts);
      M.Body.setPosition(p.body, { x: st.x, y: st.y });
      M.Body.setAngle(p.body, st.a);
      if (p.isStatic) M.Body.setStatic(p.body, true);
      else { M.Body.setVelocity(p.body, { x: st.vx, y: st.vy }); M.Body.setAngularVelocity(p.body, st.av); }
    });
    this.screws = [];
    for (const st of snap.screws) {
      const s = this.addScrew(st.x, st.y, st.depth);
      s.id = st.id; s.hole = st.hole;
      for (const id of st.pins) this.pin(s, this.planks[id]);
      s.over = new Set(st.over || []);
    }
    this.nextId = snap.nextId; this.moveNo = snap.moveNo || 0;
    this.holes = snap.holes.map(h => ({ ...h, open: false }));
    this.updateHoles();
  }
}
