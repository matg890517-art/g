/** Everything drawn in code: stickmen, ragdolls, props, terrain, portal, backgrounds. y up in the sim, y down on screen. */
import Phaser from "phaser";
import type { Fighter, Prop, Sim, Arrow, Pickup } from "../core/sim";
import type { EnemyDef } from "../core/data";
import { HERO_ARM_SCALE, joints, type Joints, type P } from "../core/pose";
import { art } from "./art";
import { HERO_RED, INK, PAPER, drawBow, drawStickman, drawSword, ellipse, heroLook, luma, mixColor, rect, type Face, type Look, type Mark, type Pen } from "./stickman";

export const PX = 48; // pixels per metre
export const X = (x: number) => x * PX;
export const Y = (y: number) => -y * PX;

export const COL = {
  paper: PAPER,
  paperDark: 0xe0d4ba,
  ink: INK,
  inkSoft: 0x4a4550,
  red: HERO_RED,
  gold: 0xf2b632,
  goldDark: 0xa87412,
  green: 0x5aa469,
  blue: 0x3a6ea5,
  white: 0xffffff,
  ground: 0x3b3029,
  groundTop: 0x5c4a3c,
};

const hex = (s: string) => parseInt(s.replace("#", ""), 16);

/** A Pen that draws into a Phaser Graphics as plain triangles (no per-frame polygon triangulation). */
export function penOf(g: Phaser.GameObjects.Graphics): Pen {
  let lastC = -1, lastA = -1;
  return {
    tri(ax, ay, bx, by, cx, cy, c, a = 1) {
      if (c !== lastC || a !== lastA) { g.fillStyle(c, a); lastC = c; lastA = a; }
      g.fillTriangle(ax, ay, bx, by, cx, cy);
    },
  };
}

const WORLD = { ox: 0, oy: 0, k: PX };

/** An enemy type's look at rest: its own fill and outline, a darker far side, eyes that show on the fill. */
export function enemyLook(d: EnemyDef, over: Partial<Look> = {}): Look {
  const fill = hex(d.color), line = d.line ? hex(d.line) : mixColor(fill, INK, 0.75);
  return {
    fill, back: mixColor(fill, line, 0.22), line, eye: d.boss ? 0xff5a3c : luma(fill) < 0.4 ? 0xf6efe0 : INK,
    mark: (d.mark as Mark) ?? "none", face: "fight", blink: false, facing: 1, scale: d.scale, thin: 1, time: 0, wind: 0, ...over,
  };
}

/** Colours, face and hat for a fighter right now. */
export function fighterLook(f: Fighter, sim: Sim, time: number): Look {
  const hero = f.team === "hero";
  const d = f.def;
  const rest = hero ? heroLook() : enemyLook(d!);
  let fill = rest.fill;
  let line = rest.line;
  if (f.flash > 0) {
    if (hero) { fill = mixColor(fill, 0xff9a86, 0.5); line = mixColor(line, COL.red, 0.5); }
    else fill = mixColor(fill, COL.white, 0.65);
  }
  // hit-proof blink after a get-up: the outline fades every other moment
  if (hero && f.invuln > 0 && f.state !== "down" && f.alive && Math.floor(time * 20) % 2 === 0) line = mixColor(line, PAPER, 0.6);

  let face: Face = "fight";
  if (!f.alive || f.state === "dead") face = "ko";
  else if (f.state === "hurt" || f.state === "down" || f.state === "getup" || f.heldBy) face = "hurt";
  else if (f.state === "toss" || f.state === "slam") face = "shout";
  else if (f.state === "attack") face = f.animFace ?? "fight"; // the attack clip's keys say when to shout
  else if (hero && !sim.heroNear && (f.state === "idle" || f.state === "run" || f.state === "air")) face = "calm";
  const blink = (face === "calm" || face === "fight") && (time + f.id * 1.7) % 3.4 < 0.12;

  const thin = f.state === "dead" ? Math.max(0, Math.min(1, 1 - (f.deadT - 2.8) / 1.2)) : 1;
  const v = f.ragdoll ? f.ragdoll.torso.getLinearVelocity() : f.body.getLinearVelocity();
  return {
    ...rest, fill, back: mixColor(fill, line, hero ? 0.14 : 0.22), line, face, blink,
    facing: f.facing, scale: f.scale, thin, time, wind: v.x,
  };
}

/** Joints rebuilt from a ragdoll's physics parts: torso, head, upper/lower arms F and B, thighs/shins F and B. */
function ragJoints(f: Fighter): Joints {
  const parts = f.ragdoll!.parts;
  const end = (i: number, sgn: number): P => {
    const p = parts[i], pos = p.body.getPosition(), a = p.body.getAngle();
    return { x: pos.x + Math.cos(a) * p.hl * sgn, y: pos.y + Math.sin(a) * p.hl * sgn };
  };
  const avg = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const hip = end(0, -1), neck = end(0, 1);
  const hp = parts[1].body.getPosition();
  const head = { x: hp.x, y: hp.y };
  return {
    hip, mid: avg(hip, neck), neck, head, shoulder: avg(end(2, -1), end(4, -1)),
    headAng: Math.atan2((head.x - neck.x) * f.facing, head.y - neck.y),
    elbowF: avg(end(2, 1), end(3, -1)), handF: end(3, 1),
    elbowB: avg(end(4, 1), end(5, -1)), handB: end(5, 1),
    kneeF: avg(end(6, 1), end(7, -1)), footF: end(7, 1),
    kneeB: avg(end(8, 1), end(9, -1)), footB: end(9, 1),
  };
}

export function drawFighter(g: Phaser.GameObjects.Graphics, f: Fighter, sim: Sim, time: number) {
  const pen = penOf(g);
  const look = fighterLook(f, sim, time);
  if (look.thin <= 0) return;
  if (f.ragdoll) {
    drawStickman(pen, ragJoints(f), look, WORLD);
    return;
  }
  const s = f.scale;
  const fp = sim.feet(f);
  const J = joints(f.pose, fp.x, fp.y, f.facing, s, f.team === "hero" ? HERO_ARM_SCALE : 1);
  // shadow
  ellipse(pen, { x: X(fp.x), y: Y(sim.surfaceBelow(fp.x, fp.y + 0.1)) + 2 }, 0.45 * s * PX, 0.08 * PX, INK, 0.12);
  drawStickman(pen, J, look, WORLD);
  // weapons and held props
  if ((f.weapon === "sword" || f.def?.boss) && !art.props) drawSword(pen, WORLD, J.handF, J.elbowF, f.def?.boss ? 1.5 : 0.95, s);
  if (f.weapon === "bow" || f.def?.ai === "ranged") drawBow(pen, WORLD, J.handF, f.facing, bowPull(f), s, look.line);
  if (f.weapon === "axe" && !art.props) {
    // haft along the forearm, head beyond the hand
    const a = Math.atan2(J.handF.y - J.elbowF.y, J.handF.x - J.elbowF.x);
    drawPropShape(g, "axe", J.handF.x + Math.cos(a) * 0.4, J.handF.y + Math.sin(a) * 0.4, a + Math.PI, 1);
  }
  if (f.held && !art.props) {
    const k = holdFrame(J, f.held.def.h);
    drawPropShape(g, f.held.type, k.x, k.y, k.a - Math.PI / 2, 1);
  }
  // enemy health bar
  if (f.team === "enemy" && f.alive && f.hp < f.hpMax && !f.def?.boss) {
    const bw = 0.8 * PX, bx = X(fp.x) - bw / 2, by = Y(fp.y + 2.25 * s);
    rect(pen, bx - 1.5, by - 1.5, bw + 3, 7, INK, 0.75);
    rect(pen, bx, by, bw * Math.max(0, f.hp / f.hpMax), 4, COL.red);
  }
}

/** The menu's hero, drawn from a pose at (ox, oy) with k pixels per metre. */
export function drawMenuHero(g: Phaser.GameObjects.Graphics, J: Joints, ox: number, oy: number, k: number, time: number, face: Face = "calm") {
  const blink = time % 3.4 < 0.12;
  drawStickman(penOf(g), J, heroLook({ face, blink, time }), { ox, oy, k });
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
    case "axe": {
      seg([-0.46, 0], [0.48, 0], 0x8a5a33, 5); seg([-0.46, 0], [0.48, 0], COL.ink, 1.2);
      poly([[-0.4, -0.03], [-0.26, -0.03], [-0.23, 0.1], [-0.12, 0.23], [-0.44, 0.24], [-0.48, 0.1]], 0xcfd6dc);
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

/** How far the bow string is pulled (0–1): the Quill's draw, or the hero's shot up to its release. */
export function bowPull(f: Fighter): number {
  if (f.state === "draw") return Math.min(1, f.stateT / (f.def?.draw ?? 0.7));
  const a = f.attack;
  if (f.state === "attack" && a && (a.kind === "bow" || a.def.id === "e_shot")) {
    const p = a.t / a.dur;
    return p < a.def.hit ? Math.min(1, p / (a.def.hit * 0.75)) : 0;
  }
  return 0;
}

/** A held prop sits on both hands and points the way the forearms point (overhead when carried, forward in a swing). */
export function holdFrame(J: ReturnType<typeof joints>, h: number) {
  const dx = J.handF.x - J.elbowF.x + J.handB.x - J.elbowB.x;
  const dy = J.handF.y - J.elbowF.y + J.handB.y - J.elbowB.y;
  const a = Math.atan2(dy, dx);
  const r = h / 2 - 0.05;
  return { x: (J.handF.x + J.handB.x) / 2 + Math.cos(a) * r, y: (J.handF.y + J.handB.y) / 2 + Math.sin(a) * r, a };
}

/** Hand position and forearm angle for items drawn as images (sword, held prop). */
export function swordGrip(f: Fighter, sim: Sim) {
  const fp = sim.feet(f);
  const J = joints(f.pose, fp.x, fp.y, f.facing, f.scale, f.team === "hero" ? HERO_ARM_SCALE : 1);
  const angle = Math.atan2(J.handF.y - J.elbowF.y, J.handF.x - J.elbowF.x);
  const hold = f.held ? holdFrame(J, f.held.def.h) : null;
  return { hand: J.handF, angle, hold };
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
