/**
 * Hit effects, all look only: ink splashes where a blow lands, dust from feet, swoosh trails
 * behind fists, feet and blades, and the ink burst when someone dies.
 *
 * World units (metres, y up) in, triangles out through a Pen, like the stickman. No Phaser here,
 * so the same code runs in tests.
 */
import { disc, tube, type Pen, type View } from "./stickman";
import { attackTime, CLIPS, STRIKE_LIMB } from "../core/anim";
import { HERO_ARM_SCALE, joints, type Joints, type P } from "../core/pose";
import type { Fighter } from "../core/sim";

type Kind = "drop" | "blot" | "dust" | "spark" | "stain";
interface Bit { kind: Kind; x: number; y: number; vx: number; vy: number; g: number; drag: number; life: number; max: number; size: number; grow: number; color: number; alpha: number; sx: number }
interface Trail { pts: { x: number; y: number; age: number }[]; color: number; width: number }

/** How long a trail point lives (seconds) and the most bits alive at once (phones). */
const TRAIL_LIFE = 0.11;
const MAX_BITS = 260;

/** Random numbers for looks only (never the game's seeded rng, so the game stays the same). */
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  bits: Bit[] = [];
  trails = new Map<number, Trail>();

  private add(b: Partial<Bit> & { kind: Kind; x: number; y: number }) {
    if (this.bits.length >= MAX_BITS) this.bits.shift();
    this.bits.push({ vx: 0, vy: 0, g: 0, drag: 0, life: 0, max: 0.4, size: 0.05, grow: 0, color: 0x1d1b22, alpha: 1, sx: 1, ...b });
  }

  /** Ink splash where a blow lands: a blot that spreads and drops thrown the way the blow went. power 1 = normal, ~1.6 = finisher. */
  splash(x: number, y: number, dir: number, color: number, power = 1) {
    const d = dir || 1;
    this.add({ kind: "blot", x: x + d * 0.04, y, size: 0.06 * power, grow: 0.13 * power, max: 0.18 + 0.04 * power, color, alpha: 0.85, sx: d });
    const n = Math.round(6 + 6 * power);
    for (let i = 0; i < n; i++) {
      const a = rnd(-0.75, 0.95); // mostly forward and up
      const sp = rnd(3, 8.5) * (0.75 + 0.25 * power);
      this.add({ kind: "drop", x, y, vx: d * Math.cos(a) * sp, vy: Math.sin(a) * sp + 1, g: 18, drag: 1.5, max: rnd(0.28, 0.5), size: rnd(0.035, 0.075) * (0.8 + 0.2 * power), color });
    }
  }

  /** A block: a few light sparks and no ink. */
  spark(x: number, y: number, dir: number) {
    const d = dir || 1;
    for (let i = 0; i < 7; i++) {
      const a = rnd(-1.2, 1.2);
      const sp = rnd(3, 6);
      this.add({ kind: "spark", x, y, vx: -d * Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 6, drag: 4, max: rnd(0.14, 0.24), size: rnd(0.025, 0.04), color: 0xfff6dc });
    }
  }

  /** Dust from the feet: n puffs spread over width; dir pushes them one way (0 = both). */
  dust(x: number, y: number, n: number, width = 0.3, dir = 0, color = 0xb9a888) {
    for (let i = 0; i < n; i++) {
      const s = dir || (i % 2 ? 1 : -1);
      this.add({ kind: "dust", x: x + rnd(-width, width) / 2, y: y + 0.04, vx: s * rnd(0.6, 2.2), vy: rnd(0.2, 0.9), drag: 3, max: rnd(0.32, 0.5), size: rnd(0.06, 0.1), grow: rnd(0.25, 0.4), color, alpha: 0.45 });
    }
  }

  /** Someone dies: a big burst of their ink and a stain on the ground that fades. */
  burst(x: number, y: number, color: number, scale = 1) {
    for (const d of [-1, 1]) this.splash(x, y + 1.1 * scale, d, color, 1.3 * scale);
    this.add({ kind: "stain", x, y: y + 0.01, size: 0.25 * scale, grow: 0.3 * scale, max: 1.6, color, alpha: 0.5 });
  }

  /** Adds the strike limb's tip to a fighter's swoosh trail while its attack is between wind-up and hit. */
  track(f: Fighter, J: Joints, color: number) {
    const a = f.attack;
    if (!a || f.state !== "attack") return;
    const tip = swooshTip(a.def.id, attackTime(CLIPS[a.def.id] ?? CLIPS.jab, a.t / a.dur, a.def.hit), J, !!f.def?.boss);
    if (tip) this.trailTo(f.id, tip, color, (STRIKE_LIMB[a.def.id] === "sword" ? 0.16 : 0.12) * f.scale);
  }

  /** Adds a point to trail key (oldest points fade after a moment). */
  trailTo(key: number, tip: P, color: number, width: number) {
    let tr = this.trails.get(key);
    if (!tr) { tr = { pts: [], color, width }; this.trails.set(key, tr); }
    tr.color = color;
    tr.width = width;
    const last = tr.pts[tr.pts.length - 1];
    if (!last || Math.hypot(last.x - tip.x, last.y - tip.y) > 0.02) tr.pts.push({ x: tip.x, y: tip.y, age: 0 });
  }

  /** ground(x): the floor height, so drops that reach it stop there as dots. */
  update(dt: number, ground?: (x: number) => number) {
    for (const b of this.bits) {
      b.life += dt;
      const k = Math.max(0, 1 - b.drag * dt);
      b.vx *= k; b.vy *= k;
      b.vy -= b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === "drop" && ground && b.vy < 0) {
        const gy = ground(b.x);
        if (b.y < gy) { b.y = gy + 0.01; b.vx = 0; b.vy = 0; b.g = 0; }
      }
    }
    this.bits = this.bits.filter((b) => b.life < b.max);
    for (const [id, tr] of this.trails) {
      for (const p of tr.pts) p.age += dt;
      tr.pts = tr.pts.filter((p) => p.age < TRAIL_LIFE);
      if (!tr.pts.length) this.trails.delete(id);
    }
  }

  /** trailPen: where the swoosh trails go (a layer under the fighters); the rest goes on pen. */
  draw(pen: Pen, v: View, trailPen: Pen = pen) {
    const k = v.k;
    const S = (x: number, y: number) => ({ x: v.ox + x * k, y: v.oy - y * k });
    // trails: a ribbon thin at the old end, full at the newest (drawn over the fighters)
    for (const tr of this.trails.values()) {
      const n = tr.pts.length;
      if (n < 2) continue;
      const pts = tr.pts.map((p) => S(p.x, p.y));
      const w = tr.pts.map((p, i) => tr.width * k * (i / (n - 1)) * (1 - p.age / TRAIL_LIFE * 0.5));
      tube(trailPen, pts, w, tr.color, 0.4);
    }
    for (const b of this.bits) {
      const t = b.life / b.max;
      const fade = 1 - t;
      const r = (b.size + b.grow * Math.sqrt(t)) * k;
      if (b.kind === "drop") {
        // a streak along the way it flies, thinning as it dries
        const sp = Math.hypot(b.vx, b.vy) || 1;
        const len = Math.min(0.16, sp * 0.018);
        const tail = S(b.x - (b.vx / sp) * len, b.y - (b.vy / sp) * len);
        tube(pen, [tail, S(b.x, b.y)], [r * 0.4 * fade, r * 2 * (0.4 + 0.6 * fade)], b.color, b.alpha);
      } else if (b.kind === "blot") {
        const c = S(b.x, b.y);
        const a = b.alpha * fade;
        disc(pen, c, r, b.color, a);
        disc(pen, { x: c.x + b.sx * r * 0.7, y: c.y - r * 0.35 }, r * 0.55, b.color, a);
        disc(pen, { x: c.x + b.sx * r * 0.55, y: c.y + r * 0.5 }, r * 0.4, b.color, a);
      } else if (b.kind === "dust") {
        disc(pen, S(b.x, b.y), r, b.color, b.alpha * fade);
      } else if (b.kind === "spark") {
        disc(pen, S(b.x, b.y), r * fade + 1, b.color, b.alpha * fade);
      } else {
        // a flat stain on the ground
        const c = S(b.x, b.y);
        const a = b.alpha * Math.min(1, fade * 2);
        for (let i = -2; i <= 2; i++) disc(pen, { x: c.x + i * r * 0.45, y: c.y }, r * (0.42 - Math.abs(i) * 0.08), b.color, a * 0.6);
      }
    }
  }
}

/** Where a strike limb ends: a hand, a foot or the tip of the sword (the Warlord's is longer). */
export function limbTip(J: Joints, limb: "handF" | "handB" | "footF" | "sword", boss = false): P {
  if (limb !== "sword") return J[limb];
  const dx = J.handF.x - J.elbowF.x, dy = J.handF.y - J.elbowF.y, l = Math.hypot(dx, dy) || 1;
  const len = boss ? 1.4 : 0.92;
  return { x: J.handF.x + (dx / l) * len, y: J.handF.y + (dy / l) * len };
}

/** The swoosh point for attack id at clip time ct: only from halfway through the wind-up until just after the hit. */
export function swooshTip(id: string, ct: number, J: Joints, boss = false): P | null {
  const limb = STRIKE_LIMB[id], c = CLIPS[id];
  if (!limb || !c?.hit || ct < c.hit * 0.5 || ct > c.hit + 0.06) return null;
  return limbTip(J, limb, boss);
}

/** The fighter's joints right now (feet at fp). */
export function fighterJoints(f: Fighter, fp: P): Joints {
  return joints(f.pose, fp.x, fp.y, f.facing, f.scale, f.team === "hero" ? HERO_ARM_SCALE : 1);
}
