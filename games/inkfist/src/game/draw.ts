/** Everything drawn in code: stickmen, ragdolls, props, terrain, portal, backgrounds. y up in the sim, y down on screen. */
import Phaser from "phaser";
import type { Fighter, Prop, Sim, Arrow, Pickup } from "../core/sim";
import { joints } from "../core/pose";
import { art } from "./art";

export const PX = 48; // pixels per metre
export const X = (x: number) => x * PX;
export const Y = (y: number) => -y * PX;

export const COL = {
  paper: 0xefe6d2,
  paperDark: 0xe0d4ba,
  ink: 0x1d1b22,
  inkSoft: 0x4a4550,
  red: 0xd6402f,
  gold: 0xf2b632,
  goldDark: 0xa87412,
  green: 0x5aa469,
  blue: 0x3a6ea5,
  white: 0xffffff,
  ground: 0x3b3029,
  groundTop: 0x5c4a3c,
};

const hex = (s: string) => parseInt(s.replace("#", ""), 16);

function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}

function line(g: Phaser.GameObjects.Graphics, a: { x: number; y: number }, b: { x: number; y: number }, w: number, c: number, alpha = 1) {
  g.lineStyle(w, c, alpha);
  g.lineBetween(X(a.x), Y(a.y), X(b.x), Y(b.y));
  g.fillStyle(c, alpha);
  g.fillCircle(X(a.x), Y(a.y), w / 2);
  g.fillCircle(X(b.x), Y(b.y), w / 2);
}

export function fighterColor(f: Fighter): number {
  if (f.team === "hero") return COL.ink;
  return hex(f.def!.color);
}

export function drawFighter(g: Phaser.GameObjects.Graphics, f: Fighter, sim: Sim, time: number) {
  const s = f.scale;
  let col = fighterColor(f);
  let alpha = 1;
  if (f.state === "dead") alpha = Math.max(0, 1 - Math.max(0, f.deadT - 2.8) / 1.2);
  if (f.team === "hero" && f.invuln > 0 && f.state !== "down" && Math.floor(time * 20) % 2 === 0 && f.alive) alpha = 0.45;
  if (f.flash > 0) col = mixColor(col, COL.white, 0.7);
  const back = mixColor(col, COL.paper, 0.35);
  const w = 0.12 * s * PX;
  if (f.ragdoll) {
    drawRagdoll(g, f, col, w, alpha);
    return;
  }
  const fp = sim.feet(f);
  const J = joints(f.pose, fp.x, fp.y, f.facing, s);
  // shadow
  g.fillStyle(COL.ink, 0.12 * alpha);
  g.fillEllipse(X(fp.x), Y(sim.surfaceBelow(fp.x, fp.y + 0.1)) + 2, 0.9 * s * PX, 0.16 * PX);
  // paper halo so ink stickmen read on dark backgrounds (invisible on light ones)
  const ha = alpha * 0.55, hw = w + 5;
  for (const [a, b] of [[J.hip, J.kneeB], [J.kneeB, J.footB], [J.neck, J.elbowB], [J.elbowB, J.handB], [J.hip, J.neck], [J.hip, J.kneeF], [J.kneeF, J.footF], [J.neck, J.elbowF], [J.elbowF, J.handF]] as const) line(g, a, b, hw, COL.paper, ha);
  g.fillStyle(COL.paper, ha);
  g.fillCircle(X(J.head.x), Y(J.head.y), 0.16 * s * PX + 2.5);
  // back limbs
  line(g, J.hip, J.kneeB, w, back, alpha); line(g, J.kneeB, J.footB, w, back, alpha);
  line(g, J.neck, J.elbowB, w * 0.9, back, alpha); line(g, J.elbowB, J.handB, w * 0.9, back, alpha);
  // torso + head
  line(g, J.hip, J.neck, w * 1.15, col, alpha);
  g.fillStyle(col, alpha);
  g.fillCircle(X(J.head.x), Y(J.head.y), 0.16 * s * PX);
  // eye
  g.fillStyle(COL.paper, alpha);
  g.fillCircle(X(J.head.x + f.facing * 0.07 * s), Y(J.head.y + 0.03 * s), 0.028 * s * PX);
  drawMark(g, f, J, s, col, alpha, time);
  // front limbs
  line(g, J.hip, J.kneeF, w, col, alpha); line(g, J.kneeF, J.footF, w, col, alpha);
  line(g, J.neck, J.elbowF, w * 0.9, col, alpha); line(g, J.elbowF, J.handF, w * 0.9, col, alpha);
  // weapons and held props
  if ((f.weapon === "sword" || f.def?.boss) && !art.props) drawSwordInHand(g, J, f, alpha);
  if (f.weapon === "bow" || f.def?.ai === "ranged") drawBowInHand(g, J, f, alpha, f.state === "draw" ? Math.min(1, f.stateT / (f.def?.draw ?? 0.7)) : 0);
  if (f.held && !art.props) {
    const mid = { x: (J.handF.x + J.handB.x) / 2, y: Math.max(J.handF.y, J.handB.y) + f.held.def.h / 2 - 0.05 };
    drawPropShape(g, f.held.type, mid.x, mid.y, f.attack ? -f.facing * 0.3 : 0, alpha);
  }
  // enemy health bar
  if (f.team === "enemy" && f.alive && f.hp < f.hpMax && !f.def?.boss) {
    const bw = 0.8 * PX, bx = X(fp.x) - bw / 2, by = Y(fp.y + 2.05 * s);
    g.fillStyle(COL.ink, 0.6 * alpha); g.fillRect(bx - 1, by - 1, bw + 2, 6);
    g.fillStyle(COL.red, alpha); g.fillRect(bx, by, bw * Math.max(0, f.hp / f.hpMax), 4);
  }
}

function drawMark(g: Phaser.GameObjects.Graphics, f: Fighter, J: ReturnType<typeof joints>, s: number, col: number, alpha: number, time: number) {
  const hx = J.head.x, hy = J.head.y, d = f.facing;
  if (f.team === "hero") {
    // red headband with two tails that flutter
    g.lineStyle(0.07 * PX, COL.red, alpha);
    g.lineBetween(X(hx - 0.155), Y(hy + 0.05), X(hx + 0.155), Y(hy + 0.05));
    const wave = Math.sin(time * 14) * 0.06;
    g.lineStyle(0.05 * PX, COL.red, alpha);
    g.lineBetween(X(hx - d * 0.14), Y(hy + 0.05), X(hx - d * 0.42), Y(hy + 0.1 + wave));
    g.lineBetween(X(hx - d * 0.14), Y(hy + 0.04), X(hx - d * 0.38), Y(hy - 0.04 - wave));
    return;
  }
  const m = f.def!.mark;
  if (m === "band") {
    g.lineStyle(0.06 * s * PX, 0xb8b2a6, alpha);
    g.lineBetween(X(hx - 0.16 * s), Y(hy + 0.06 * s), X(hx + 0.16 * s), Y(hy + 0.06 * s));
  } else if (m === "hat") {
    g.fillStyle(0xcaa25a, alpha);
    g.fillTriangle(X(hx - 0.34 * s), Y(hy + 0.08 * s), X(hx + 0.34 * s), Y(hy + 0.08 * s), X(hx), Y(hy + 0.36 * s));
    g.lineStyle(2, COL.ink, alpha);
    g.strokeTriangle(X(hx - 0.34 * s), Y(hy + 0.08 * s), X(hx + 0.34 * s), Y(hy + 0.08 * s), X(hx), Y(hy + 0.36 * s));
  } else if (m === "shield") {
    const sx = J.handF.x + d * 0.08, sy = J.handF.y + 0.1;
    g.fillStyle(0x8c6239, alpha);
    g.fillRoundedRect(X(sx) - 0.12 * PX, Y(sy) - 0.42 * s * PX, 0.24 * PX, 0.84 * s * PX, 6);
    g.lineStyle(3, COL.ink, alpha);
    g.strokeRoundedRect(X(sx) - 0.12 * PX, Y(sy) - 0.42 * s * PX, 0.24 * PX, 0.84 * s * PX, 6);
    g.fillStyle(COL.gold, alpha);
    g.fillCircle(X(sx), Y(sy), 0.06 * PX);
  } else if (m === "topknot") {
    // Brush Brute: an ink topknot tied with a pale cord
    const kx = hx - d * 0.04 * s, ky = hy + 0.22 * s;
    g.fillStyle(COL.ink, alpha);
    g.fillCircle(X(kx), Y(ky), 0.085 * s * PX);
    g.lineStyle(0.035 * s * PX, 0xe9dcc0, alpha);
    g.lineBetween(X(kx - 0.08 * s), Y(ky - 0.07 * s), X(kx + 0.08 * s), Y(ky - 0.07 * s));
    g.lineStyle(0.03 * PX, COL.ink, alpha);
    g.lineBetween(X(kx), Y(ky + 0.06 * s), X(kx - d * 0.16 * s), Y(ky + 0.12 * s + Math.sin(time * 6) * 0.03));
  } else if (m === "crown") {
    const by = hy + 0.13 * s;
    g.fillStyle(COL.gold, alpha);
    g.fillPoints(([
      { x: X(hx - 0.17 * s), y: Y(by) }, { x: X(hx - 0.2 * s), y: Y(by + 0.22 * s) }, { x: X(hx - 0.08 * s), y: Y(by + 0.1 * s) },
      { x: X(hx), y: Y(by + 0.26 * s) }, { x: X(hx + 0.08 * s), y: Y(by + 0.1 * s) }, { x: X(hx + 0.2 * s), y: Y(by + 0.22 * s) }, { x: X(hx + 0.17 * s), y: Y(by) },
    ] as Phaser.Math.Vector2[]), true);
    // horn-like topknot tails
    g.lineStyle(0.05 * PX, COL.red, alpha);
    g.lineBetween(X(hx - d * 0.15 * s), Y(hy), X(hx - d * 0.5 * s), Y(hy - 0.15 * s + Math.sin(time * 8) * 0.05));
  }
  void col;
}

function drawSwordInHand(g: Phaser.GameObjects.Graphics, J: ReturnType<typeof joints>, f: Fighter, alpha: number) {
  const dx = J.handF.x - J.elbowF.x, dy = J.handF.y - J.elbowF.y;
  const l = Math.hypot(dx, dy) || 1;
  const len = f.def?.boss ? 1.5 : 0.95;
  const tip = { x: J.handF.x + (dx / l) * len, y: J.handF.y + (dy / l) * len };
  g.lineStyle(0.07 * PX * f.scale, 0xcfd6dc, alpha);
  g.lineBetween(X(J.handF.x), Y(J.handF.y), X(tip.x), Y(tip.y));
  g.lineStyle(2, COL.ink, alpha);
  g.lineBetween(X(J.handF.x), Y(J.handF.y), X(tip.x), Y(tip.y));
  // guard
  const nx = -dy / l, ny = dx / l;
  g.lineStyle(0.06 * PX, COL.gold, alpha);
  g.lineBetween(X(J.handF.x + nx * 0.12), Y(J.handF.y + ny * 0.12), X(J.handF.x - nx * 0.12), Y(J.handF.y - ny * 0.12));
}

function drawBowInHand(g: Phaser.GameObjects.Graphics, J: ReturnType<typeof joints>, f: Fighter, alpha: number, pull: number) {
  const cx = X(J.handF.x), cy = Y(J.handF.y);
  const r = 0.5 * PX;
  const dir = f.facing;
  g.lineStyle(0.06 * PX, 0x8c5a2b, alpha);
  g.beginPath();
  const a0 = dir > 0 ? -1.2 : Math.PI - 1.2;
  g.arc(cx - dir * r * 0.55, cy, r, a0, a0 + 2.4, false);
  g.strokePath();
  // string
  const sx = cx - dir * r * (0.55 - Math.cos(1.2)) - dir * pull * 0.3 * PX;
  g.lineStyle(1.5, COL.ink, alpha);
  g.lineBetween(cx - dir * r * (0.55 - Math.cos(1.2)), cy - r * Math.sin(1.2), sx, cy);
  g.lineBetween(sx, cy, cx - dir * r * (0.55 - Math.cos(1.2)), cy + r * Math.sin(1.2));
}

function drawRagdoll(g: Phaser.GameObjects.Graphics, f: Fighter, col: number, w: number, alpha: number) {
  for (const p of f.ragdoll!.parts) {
    const pos = p.body.getPosition();
    if (p.head) { g.fillStyle(COL.paper, alpha * 0.55); g.fillCircle(X(pos.x), Y(pos.y), 0.16 * f.scale * PX + 2.5); continue; }
    const a = p.body.getAngle();
    const c = Math.cos(a) * p.hl, s = Math.sin(a) * p.hl;
    line(g, { x: pos.x - c, y: pos.y - s }, { x: pos.x + c, y: pos.y + s }, w + 5, COL.paper, alpha * 0.55);
  }
  for (const p of f.ragdoll!.parts) {
    const pos = p.body.getPosition();
    if (p.head) {
      g.fillStyle(col, alpha);
      g.fillCircle(X(pos.x), Y(pos.y), 0.16 * f.scale * PX);
      g.fillStyle(COL.paper, alpha);
      if (f.state === "dead") {
        // x eyes
        g.lineStyle(2, COL.paper, alpha);
        const ex = X(pos.x) + 3, ey = Y(pos.y) - 2;
        g.lineBetween(ex - 3, ey - 3, ex + 3, ey + 3);
        g.lineBetween(ex - 3, ey + 3, ex + 3, ey - 3);
      } else g.fillCircle(X(pos.x) + 3, Y(pos.y) - 2, 0.028 * PX);
      continue;
    }
    const a = p.body.getAngle();
    const c = Math.cos(a) * p.hl, s = Math.sin(a) * p.hl;
    line(g, { x: pos.x - c, y: pos.y - s }, { x: pos.x + c, y: pos.y + s }, p === f.ragdoll!.parts[0] ? w * 1.15 : w * 0.92, col, alpha);
  }
}

// ---------------------------------------------------------------- props

export function drawProp(g: Phaser.GameObjects.Graphics, p: Prop) {
  const pos = p.body.getPosition();
  drawPropShape(g, p.type, pos.x, pos.y, p.body.getAngle(), 1, p.hitsLeft / p.def.hits);
}

export function drawPropShape(g: Phaser.GameObjects.Graphics, type: string, x: number, y: number, angle: number, alpha = 1, health = 1) {
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const T = (lx: number, ly: number) => ({ x: X(x + lx * ca - ly * sa), y: Y(y + lx * sa + ly * ca) });
  const poly = (pts: number[][], fill: number, stroke = COL.ink, sw = 3) => {
    const P = pts.map(([a, b]) => T(a, b));
    g.fillStyle(fill, alpha);
    g.fillPoints(P as Phaser.Math.Vector2[], true);
    g.lineStyle(sw, stroke, alpha);
    g.strokePoints(P as Phaser.Math.Vector2[], true);
  };
  const seg = (a: number[], b: number[], c = COL.ink, w = 2.5) => {
    const A = T(a[0], a[1]), B = T(b[0], b[1]);
    g.lineStyle(w, c, alpha);
    g.lineBetween(A.x, A.y, B.x, B.y);
  };
  const cracked = health < 0.55;
  switch (type) {
    case "crate": {
      const w = 0.375, h = 0.35;
      poly([[-w, -h], [w, -h], [w, h], [-w, h]], 0xc28b4e);
      seg([-w, -h], [w, h]); seg([-w, h], [w, -h]);
      seg([-w, h - 0.08], [w, h - 0.08], COL.ink, 2); seg([-w, -h + 0.08], [w, -h + 0.08], COL.ink, 2);
      if (cracked) seg([0.1, h], [-0.05, 0.05], COL.ink, 2);
      break;
    }
    case "vase": {
      poly([[-0.12, -0.275], [0.12, -0.275], [0.2, -0.08], [0.16, 0.12], [0.08, 0.2], [0.1, 0.275], [-0.1, 0.275], [-0.08, 0.2], [-0.16, 0.12], [-0.2, -0.08]], 0x3a6ea5);
      seg([-0.18, -0.02], [0.18, -0.02], COL.paper, 2.5);
      seg([-0.15, 0.08], [0.15, 0.08], COL.paper, 2);
      break;
    }
    case "barrel": {
      const w = 0.3, h = 0.425;
      poly([[-w + 0.04, -h], [w - 0.04, -h], [w, -0.15], [w, 0.15], [w - 0.04, h], [-w + 0.04, h], [-w, 0.15], [-w, -0.15]], 0x9c6a3a);
      seg([-w, -0.2], [w, -0.2], COL.ink, 4); seg([-w, 0.2], [w, 0.2], COL.ink, 4);
      if (cracked) seg([-0.1, h], [0.05, 0.1], COL.ink, 2);
      break;
    }
    case "chair": {
      poly([[-0.25, -0.05], [0.25, -0.05], [0.25, 0.03], [-0.25, 0.03]], 0x8a5a33);
      seg([-0.22, -0.05], [-0.22, -0.4], 0x8a5a33, 5); seg([0.22, -0.05], [0.22, -0.4], 0x8a5a33, 5);
      seg([-0.22, 0.03], [-0.22, 0.4], 0x8a5a33, 5);
      seg([-0.22, 0.3], [0.0, 0.3], 0x8a5a33, 4);
      seg([-0.22, -0.4], [-0.22, -0.05]); seg([0.22, -0.4], [0.22, -0.05]); seg([-0.22, 0.03], [-0.22, 0.4]);
      break;
    }
    case "bench": {
      const w = 0.75;
      poly([[-w, 0.08], [w, 0.08], [w, 0.25], [-w, 0.25]], 0x7b5232);
      seg([-w + 0.15, 0.08], [-w + 0.15, -0.25], 0x7b5232, 7); seg([w - 0.15, 0.08], [w - 0.15, -0.25], 0x7b5232, 7);
      seg([-w + 0.15, 0.08], [-w + 0.15, -0.25], COL.ink, 2); seg([w - 0.15, 0.08], [w - 0.15, -0.25], COL.ink, 2);
      if (cracked) seg([0, 0.25], [0.1, 0.1], COL.ink, 2);
      break;
    }
    case "sword": {
      seg([-0.55, 0], [0.3, 0], 0xcfd6dc, 6); seg([-0.55, 0], [0.3, 0], COL.ink, 1.5);
      seg([0.3, -0.12], [0.3, 0.12], COL.gold, 5);
      seg([0.3, 0], [0.55, 0], 0x5a3a22, 6);
      break;
    }
    case "bow": {
      const P: { x: number; y: number }[] = [];
      for (let i = 0; i <= 12; i++) { const a = -1.1 + (2.2 * i) / 12; P.push(T(Math.cos(a) * 0.3 - 0.15, Math.sin(a) * 0.5)); }
      g.lineStyle(5, 0x8c5a2b, alpha); g.strokePoints(P as Phaser.Math.Vector2[], false);
      const A = P[0], B = P[P.length - 1];
      g.lineStyle(1.5, COL.ink, alpha); g.lineBetween(A.x, A.y, B.x, B.y);
      break;
    }
  }
}

// ---------------------------------------------------------------- small things

export function drawArrow(g: Phaser.GameObjects.Graphics, a: Arrow) {
  const sp = Math.hypot(a.vx, a.vy) || 1;
  const ux = a.vx / sp, uy = a.vy / sp;
  const alpha = a.stuck > 0 ? Math.max(0, 1 - Math.max(0, a.stuck - 1.8) / 0.7) : 1;
  const col = a.team === "hero" ? COL.ink : 0x2f6b4f;
  g.lineStyle(3, col, alpha);
  g.lineBetween(X(a.x - ux * 0.55), Y(a.y - uy * 0.55), X(a.x), Y(a.y));
  g.fillStyle(col, alpha);
  g.fillTriangle(X(a.x + ux * 0.12), Y(a.y + uy * 0.12), X(a.x - uy * 0.06), Y(a.y + ux * 0.06), X(a.x + uy * 0.06), Y(a.y - ux * 0.06));
  g.lineStyle(2, COL.red, alpha);
  g.lineBetween(X(a.x - ux * 0.55), Y(a.y - uy * 0.55), X(a.x - ux * 0.42 - uy * 0.06), Y(a.y - uy * 0.42 + ux * 0.06));
}

export function drawPickup(g: Phaser.GameObjects.Graphics, p: Pickup, time: number) {
  if (p.kind === "coin") {
    const squash = Math.abs(Math.cos(time * 6 + p.x * 3));
    g.fillStyle(COL.gold, 1);
    g.fillEllipse(X(p.x), Y(p.y), 0.22 * PX * (0.35 + 0.65 * squash), 0.22 * PX);
    g.lineStyle(2, COL.goldDark, 1);
    g.strokeEllipse(X(p.x), Y(p.y), 0.22 * PX * (0.35 + 0.65 * squash), 0.22 * PX);
  } else {
    const bob = p.rest ? Math.sin(time * 4) * 0.05 : 0;
    const x = X(p.x), y = Y(p.y + 0.12 + bob);
    g.fillStyle(COL.white, 1);
    g.fillRoundedRect(x - 12, y - 10, 24, 20, 4);
    g.lineStyle(2.5, COL.ink, 1);
    g.strokeRoundedRect(x - 12, y - 10, 24, 20, 4);
    g.fillStyle(COL.red, 1);
    g.fillRect(x - 2.5, y - 7, 5, 14);
    g.fillRect(x - 7, y - 2.5, 14, 5);
  }
}

export function drawPortal(g: Phaser.GameObjects.Graphics, x: number, y: number, open: boolean, time: number) {
  const cx = X(x), cy = Y(y + 1.2);
  if (!open) {
    g.lineStyle(4, COL.inkSoft, 0.35);
    g.strokeEllipse(cx, cy, 1.2 * PX, 2.3 * PX);
    return;
  }
  for (let i = 0; i < 4; i++) {
    const k = (time * 0.8 + i / 4) % 1;
    g.lineStyle(5 - i, i % 2 ? COL.red : COL.blue, 1 - k);
    g.strokeEllipse(cx, cy, (0.4 + 0.9 * k) * PX, (0.8 + 1.6 * k) * PX);
  }
  g.fillStyle(COL.blue, 0.25);
  g.fillEllipse(cx, cy, 1.1 * PX, 2.2 * PX);
}

export function drawTerrain(g: Phaser.GameObjects.Graphics, sim: Sim) {
  const L = sim.stage.length;
  g.fillStyle(COL.ground, 1);
  g.fillRect(X(-12), 0, X(L + 24), 30 * PX);
  g.lineStyle(5, COL.ink, 1);
  g.lineBetween(X(-12), 0, X(L + 12), 0);
  // grass / brush ticks
  g.lineStyle(2, COL.groundTop, 1);
  for (let x = -10; x < L + 10; x += 0.7) {
    const h = 0.12 + ((x * 7.3) % 1) * 0.12;
    g.lineBetween(X(x), 4, X(x + 0.1), 4 + h * PX);
  }
  for (const s of sim.stage.steps) {
    g.fillStyle(0x6b5545, 1);
    g.fillRect(X(s.x), Y(s.h), s.w * PX, s.h * PX);
    g.lineStyle(4, COL.ink, 1);
    g.strokeRect(X(s.x), Y(s.h), s.w * PX, s.h * PX);
    g.lineStyle(2, 0x4d3c31, 1);
    for (let yy = 0.3; yy < s.h; yy += 0.3) g.lineBetween(X(s.x) + 4, Y(yy), X(s.x + s.w) - 4, Y(yy));
  }
  // one-way platforms: a plank on two posts
  for (const pf of sim.stage.platforms ?? []) {
    const x0 = X(pf.x), x1 = X(pf.x + pf.w), y = Y(pf.y);
    g.lineStyle(0.16 * PX, 0x5c4330, 1);
    g.lineBetween(x0 + 0.35 * PX, y, x0 + 0.35 * PX, 0);
    g.lineBetween(x1 - 0.35 * PX, y, x1 - 0.35 * PX, 0);
    g.lineStyle(3, COL.ink, 1);
    g.lineBetween(x0 + 0.35 * PX - 4, y, x0 + 0.35 * PX - 4, 0);
    g.lineBetween(x1 - 0.35 * PX + 4, y, x1 - 0.35 * PX + 4, 0);
    // cross brace
    g.lineStyle(4, 0x5c4330, 1);
    g.lineBetween(x0 + 0.35 * PX, y + 0.25 * PX, x1 - 0.35 * PX, -0.15 * PX);
    g.fillStyle(0x9c6a3a, 1);
    g.fillRoundedRect(x0 - 4, y - 2, x1 - x0 + 8, 0.24 * PX, 5);
    g.lineStyle(3, COL.ink, 1);
    g.strokeRoundedRect(x0 - 4, y - 2, x1 - x0 + 8, 0.24 * PX, 5);
    g.lineStyle(1.5, 0x5c4330, 1);
    for (let xx = x0 + 0.6 * PX; xx < x1 - 4; xx += 0.6 * PX) g.lineBetween(xx, y, xx, y + 0.24 * PX - 3);
  }
  // snow on the ground, steps and planks (Frost Pass)
  if (sim.stage.look?.snow) {
    const SNOW = 0xf2f5f9;
    g.fillStyle(SNOW, 1);
    g.fillRect(X(-12), -0.06 * PX, X(L + 24) - X(-12), 0.16 * PX);
    for (let x = -10; x < L + 10; x += 1.3) g.fillEllipse(X(x), 0.1 * PX, 0.9 * PX, 0.12 * PX);
    for (const s of sim.stage.steps) g.fillRoundedRect(X(s.x) - 3, Y(s.h) - 0.08 * PX, s.w * PX + 6, 0.16 * PX, 4);
    for (const pf of sim.stage.platforms ?? []) g.fillRoundedRect(X(pf.x) - 4, Y(pf.y) - 0.1 * PX, pf.w * PX + 8, 0.12 * PX, 4);
    g.lineStyle(3, COL.ink, 0.7);
    g.lineBetween(X(-12), -0.06 * PX, X(L + 12), -0.06 * PX);
  }
  // end walls
  g.fillStyle(COL.ink, 1);
  g.fillRect(X(-12), Y(30), X(12), 30 * PX);
  g.fillRect(X(L), Y(30), X(12), 30 * PX);
}

export function drawLocks(g: Phaser.GameObjects.Graphics, sim: Sim, time: number) {
  for (const k of sim.locks) {
    for (const x of [k.lx, k.rx]) {
      for (let i = -1; i <= 1; i++) {
        const xx = X(x + i * 0.12);
        g.lineStyle(6, 0x6d8a4a, 0.9);
        g.lineBetween(xx, 0, xx, Y(3.2 + Math.sin(time * 2 + i) * 0.05));
        g.lineStyle(2, COL.ink, 0.9);
        for (let y = 0.6; y < 3.2; y += 0.6) g.lineBetween(xx - 3, Y(y), xx + 3, Y(y));
      }
    }
  }
}

// ---------------------------------------------------------------- backgrounds

export interface Theme { sky: number; far: number; mid: number; near: number; accent: number }
export const THEMES: Record<string, Theme> = {
  bamboo: { sky: 0xefe6d2, far: 0xcfd6c4, mid: 0xa9b89a, near: 0x6f8a5c, accent: 0xd6402f },
  terraces: { sky: 0xf2e7cf, far: 0xd7d8bd, mid: 0xb3bf8c, near: 0x7f9a58, accent: 0xd6402f },
  mountain: { sky: 0xe7e3dc, far: 0xc8c6cf, mid: 0x9b98a6, near: 0x6d6a78, accent: 0xd6402f },
  hall: { sky: 0xd9c8a8, far: 0xb89a74, mid: 0x8c6c4d, near: 0x5a4130, accent: 0xb3271c },
};

/** Draws one parallax layer covering [x0, x1] metres. depth 0 = far, 2 = near. */
export function drawBackLayer(g: Phaser.GameObjects.Graphics, theme: string, depth: number, x0: number, x1: number) {
  const T = THEMES[theme] ?? THEMES.bamboo;
  const rnd = (i: number) => { const v = Math.sin(i * 127.1 + depth * 311.7) * 43758.5453; return v - Math.floor(v); };
  if (theme === "hall") {
    if (depth === 0) {
      g.fillStyle(T.far, 1);
      g.fillRect(X(x0), Y(14), X(x1 - x0), 14 * PX);
      g.fillStyle(T.mid, 1);
      for (let x = x0; x < x1; x += 7) {
        g.fillRect(X(x), Y(12), 0.9 * PX, 12 * PX);
        g.fillStyle(T.accent, 0.9);
        g.fillRect(X(x - 0.6), Y(9.5), 2.1 * PX, 0.4 * PX);
        g.fillStyle(T.mid, 1);
      }
    } else if (depth === 1) {
      for (let x = x0, i = 0; x < x1; x += 5.5, i++) {
        const y = 5.5 + rnd(i) * 0.6;
        g.lineStyle(2, COL.ink, 0.6);
        g.lineBetween(X(x), Y(9), X(x), Y(y + 0.5));
        g.fillStyle(T.accent, 1);
        g.fillEllipse(X(x), Y(y), 0.7 * PX, 0.9 * PX);
        g.fillStyle(COL.gold, 0.35);
        g.fillEllipse(X(x), Y(y), 1.6 * PX, 1.6 * PX);
      }
    }
    return;
  }
  const base = [0, 0, 0][depth];
  void base;
  if (depth === 0) {
    // far ink-wash mountains
    g.fillStyle(T.far, 1);
    for (let x = x0, i = 0; x < x1; x += 9 + rnd(i) * 6, i++) {
      const h = theme === "mountain" ? 9 + rnd(i + 3) * 6 : 5 + rnd(i + 3) * 4;
      const w = 10 + rnd(i + 7) * 8;
      g.fillTriangle(X(x - w / 2), 0, X(x + w / 2), 0, X(x), Y(h));
      if (theme === "mountain") {
        g.fillStyle(0xf7f5f2, 1);
        g.fillTriangle(X(x - w * 0.12), Y(h * 0.76), X(x + w * 0.12), Y(h * 0.76), X(x), Y(h));
        g.fillStyle(T.far, 1);
      }
    }
    // sun
    g.fillStyle(T.accent, 0.8);
    g.fillCircle(X(x0 + 12), Y(9), 1.4 * PX);
  } else if (depth === 1) {
    g.fillStyle(T.mid, 1);
    if (theme === "terraces") {
      for (let x = x0, i = 0; x < x1; x += 14, i++) {
        const h = 3 + rnd(i) * 2;
        g.fillEllipse(X(x), 0, 18 * PX, h * 2 * PX);
        g.lineStyle(2, T.near, 0.6);
        for (let k = 0.6; k < h; k += 0.6) g.lineBetween(X(x - 8 + k), Y(k), X(x + 8 - k), Y(k));
      }
    } else {
      for (let x = x0, i = 0; x < x1; x += 7, i++) {
        const h = 2.5 + rnd(i) * 2.5;
        g.fillEllipse(X(x), 0, 11 * PX, h * 2 * PX);
      }
    }
  } else {
    if (theme === "bamboo") {
      for (let x = x0, i = 0; x < x1; x += 1.6 + rnd(i) * 1.6, i++) {
        const h = 6 + rnd(i + 1) * 4;
        g.lineStyle(0.22 * PX, T.near, 0.85);
        g.lineBetween(X(x), 0, X(x + 0.2), Y(h));
        g.lineStyle(2, COL.ink, 0.35);
        for (let y = 1.1; y < h; y += 1.2) g.lineBetween(X(x) - 5, Y(y), X(x) + 5, Y(y));
        g.fillStyle(T.near, 0.8);
        g.fillEllipse(X(x + 0.6), Y(h - 0.3), 1.1 * PX, 0.25 * PX);
      }
    } else if (theme === "mountain") {
      for (let x = x0, i = 0; x < x1; x += 6 + rnd(i) * 5, i++) {
        // pine
        const h = 2.5 + rnd(i + 2) * 2;
        g.fillStyle(T.near, 0.9);
        g.fillTriangle(X(x - 0.9), 0, X(x + 0.9), 0, X(x), Y(h));
        g.fillTriangle(X(x - 0.7), Y(h * 0.4), X(x + 0.7), Y(h * 0.4), X(x), Y(h + 0.6));
      }
    } else {
      for (let x = x0, i = 0; x < x1; x += 4 + rnd(i) * 3, i++) {
        // rice stalks
        g.lineStyle(2, T.near, 0.8);
        for (let k = 0; k < 5; k++) g.lineBetween(X(x + k * 0.15), 0, X(x + k * 0.15 + 0.2), Y(0.9 + rnd(i + k) * 0.4));
      }
    }
  }
}

/** Hand position and forearm angle for items drawn as images (sword, held prop). */
export function swordGrip(f: Fighter, sim: Sim) {
  const fp = sim.feet(f);
  const J = joints(f.pose, fp.x, fp.y, f.facing, f.scale);
  const angle = Math.atan2(J.handF.y - J.elbowF.y, J.handF.x - J.elbowF.x);
  const mid = { x: (J.handF.x + J.handB.x) / 2, y: Math.max(J.handF.y, J.handB.y) };
  return { hand: J.handF, angle, mid };
}

/** Pulsing hand over an enemy the hero can toss right now. */
export function drawTossMarker(g: Phaser.GameObjects.Graphics, x: number, y: number, time: number) {
  const cx = X(x), cy = Y(y);
  const pulse = 1 + 0.12 * Math.sin(time * 10);
  const r = 0.2 * PX * pulse;
  g.fillStyle(COL.paper, 0.95);
  g.fillCircle(cx, cy, r + 5);
  g.lineStyle(3, COL.red, 1);
  g.strokeCircle(cx, cy, r + 5);
  // palm and fingers
  g.fillStyle(COL.ink, 1);
  g.fillRoundedRect(cx - r * 0.45, cy - r * 0.05, r * 0.9, r * 0.75, 4);
  g.lineStyle(3.2, COL.ink, 1);
  for (let i = 0; i < 4; i++) {
    const fx = cx - r * 0.33 + i * r * 0.22;
    g.lineBetween(fx, cy, fx, cy - r * (0.55 + (i === 1 || i === 2 ? 0.1 : 0)));
  }
  g.lineBetween(cx - r * 0.45, cy + r * 0.25, cx - r * 0.75, cy - r * 0.05);
}

/** Bobbing arrow over the hero pointing the way on (when nothing is near). */
export function drawGuideArrow(g: Phaser.GameObjects.Graphics, x: number, y: number, dir: number, time: number) {
  const bob = Math.sin(time * 5) * 0.08;
  const cx = X(x + dir * (0.35 + bob)), cy = Y(y);
  const w = 0.42 * PX, h = 0.24 * PX;
  const pts = [
    { x: cx - dir * w * 0.5, y: cy - h * 0.35 }, { x: cx + dir * w * 0.1, y: cy - h * 0.35 }, { x: cx + dir * w * 0.1, y: cy - h * 0.8 },
    { x: cx + dir * w * 0.6, y: cy }, { x: cx + dir * w * 0.1, y: cy + h * 0.8 }, { x: cx + dir * w * 0.1, y: cy + h * 0.35 }, { x: cx - dir * w * 0.5, y: cy + h * 0.35 },
  ];
  g.fillStyle(COL.red, 0.9);
  g.fillPoints(pts as Phaser.Math.Vector2[], true);
  g.lineStyle(2.5, COL.ink, 0.9);
  g.strokePoints(pts as Phaser.Math.Vector2[], true);
}
