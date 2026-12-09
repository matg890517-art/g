/**
 * The stickman look: a paper-white (hero) or coloured (enemy) body with a brush-ink outline,
 * curved tube limbs, a big head with a face, and each enemy's hat.
 *
 * Everything is drawn as plain triangles through a Pen, so Phaser never has to triangulate a
 * circle or polygon per frame, and the same code runs in tests without a browser. No Phaser here.
 */
import type { Joints, P } from "../core/pose";

export interface Pen {
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, color: number, alpha?: number): void;
}

/** Maps metres (y up) to pixels (y down): (ox + x * k, oy - y * k). */
export interface View { ox: number; oy: number; k: number }

export type Face = "calm" | "fight" | "shout" | "hurt" | "ko";
export type Mark = "hero" | "band" | "hat" | "shield" | "topknot" | "crown" | "none";

export interface Look {
  fill: number; // body
  back: number; // arm and leg on the far side
  line: number; // outline
  eye: number; // eyes, brows, mouth
  mark: Mark;
  face: Face;
  blink: boolean;
  facing: number; // 1 right, -1 left
  scale: number; // fighter scale
  thin: number; // 1 = full width; shrinks to 0 when a body fades away
  time: number; // seconds, for cloth flutter
  wind: number; // horizontal speed in m/s; blows cloth back
}

export const INK = 0x1d1b22;
export const PAPER = 0xefe6d2;
export const HERO_FILL = 0xfbf8f0;
export const HERO_RED = 0xd6402f;
/** Drawn head radius in metres (the face and hats are scaled to it). */
export const HEAD_R = 0.215;

export function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
}

export function luma(c: number): number {
  return (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
}

/** The hero's look with everything else at rest; callers change what they need. */
export function heroLook(over: Partial<Look> = {}): Look {
  return {
    fill: HERO_FILL, back: mixColor(HERO_FILL, INK, 0.14), line: INK, eye: INK, mark: "hero",
    face: "fight", blink: false, facing: 1, scale: 1, thin: 1, time: 0, wind: 0, ...over,
  };
}

// ---------------------------------------------------------------- triangle helpers (pixel space)

interface V { x: number; y: number }
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function steps(r: number, ang: number) {
  return Math.max(2, Math.min(28, Math.ceil((Math.abs(ang) * Math.sqrt(Math.max(1, r))) / 1.5)));
}

/** Pie slice from angle a0 to a1; r may vary with the angle (brush edges). */
function fan(pen: Pen, c: V, r: number | ((a: number) => number), a0: number, a1: number, col: number, alpha = 1) {
  const R = typeof r === "number" ? () => r : r;
  const n = steps(R(a0), a1 - a0);
  let r0 = R(a0);
  let px = c.x + Math.cos(a0) * r0, py = c.y + Math.sin(a0) * r0;
  for (let i = 1; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    r0 = R(a);
    const x = c.x + Math.cos(a) * r0, y = c.y + Math.sin(a) * r0;
    pen.tri(c.x, c.y, px, py, x, y, col, alpha);
    px = x; py = y;
  }
}

export function disc(pen: Pen, c: V, r: number, col: number, alpha = 1) {
  if (r > 0.05) fan(pen, c, r, 0, TAU, col, alpha);
}

/** Convex shape from points around a centre (in order). */
function convex(pen: Pen, pts: V[], col: number, alpha = 1) {
  for (let i = 1; i < pts.length - 1; i++) pen.tri(pts[0].x, pts[0].y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, col, alpha);
}

export function ellipse(pen: Pen, c: V, rx: number, ry: number, col: number, alpha = 1, n = 14) {
  const pts: V[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push({ x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry }); }
  convex(pen, pts, col, alpha);
}

export function rect(pen: Pen, x: number, y: number, w: number, h: number, col: number, alpha = 1) {
  pen.tri(x, y, x + w, y, x + w, y + h, col, alpha);
  pen.tri(x, y, x + w, y + h, x, y + h, col, alpha);
}

/** A thick line through pts with width w[i] at each point, round joins and round ends. */
export function tube(pen: Pen, pts: V[], w: number[], col: number, alpha = 1) {
  const n = pts.length;
  if (n === 0) return;
  if (n === 1) { disc(pen, pts[0], w[0] / 2, col, alpha); return; }
  const nx: number[] = [], ny: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y, l = Math.hypot(dx, dy);
    if (l < 1e-6) { nx.push(i ? nx[i - 1] : 0); ny.push(i ? ny[i - 1] : 1); continue; }
    nx.push(-dy / l); ny.push(dx / l);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1], ha = w[i] / 2, hb = w[i + 1] / 2;
    const a1x = a.x + nx[i] * ha, a1y = a.y + ny[i] * ha, a2x = a.x - nx[i] * ha, a2y = a.y - ny[i] * ha;
    const b1x = b.x + nx[i] * hb, b1y = b.y + ny[i] * hb, b2x = b.x - nx[i] * hb, b2y = b.y - ny[i] * hb;
    pen.tri(a1x, a1y, a2x, a2y, b2x, b2y, col, alpha);
    pen.tri(a1x, a1y, b2x, b2y, b1x, b1y, col, alpha);
  }
  for (let i = 1; i < n - 1; i++) {
    const a0 = Math.atan2(ny[i - 1], nx[i - 1]);
    let d = Math.atan2(ny[i], nx[i]) - a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    if (Math.abs(d) < 0.02) continue;
    fan(pen, pts[i], w[i] / 2, a0, a0 + d, col, alpha);
    fan(pen, pts[i], w[i] / 2, a0 + Math.PI, a0 + Math.PI + d, col, alpha);
  }
  const s0 = Math.atan2(ny[0], nx[0]);
  fan(pen, pts[0], w[0] / 2, s0, s0 + Math.PI, col, alpha);
  const e0 = Math.atan2(-ny[n - 2], -nx[n - 2]);
  fan(pen, pts[n - 1], w[n - 1] / 2, e0, e0 + Math.PI, col, alpha);
}

/** Closed outline around a polygon. */
function loop(pen: Pen, pts: V[], w: number, col: number) {
  tube(pen, [...pts, pts[0]], new Array(pts.length + 1).fill(w), col);
}

interface Path { p: V[]; w: number[] }

/** A limb A-B-C whose joint B is rounded off (soft = how round), widths tapering wA → wC. */
function bentPath(A: V, B: V, C: V, wA: number, wB: number, wC: number, soft: number): Path {
  const d1x = B.x - A.x, d1y = B.y - A.y, L1 = Math.hypot(d1x, d1y);
  const d2x = C.x - B.x, d2y = C.y - B.y, L2 = Math.hypot(d2x, d2y);
  if (L1 < 1e-6 || L2 < 1e-6) return { p: [A, B, C], w: [wA, wB, wC] };
  const u1x = d1x / L1, u1y = d1y / L1, u2x = d2x / L2, u2y = d2y / L2;
  const turn = Math.acos(Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y)));
  if (turn < 0.06) return { p: [A, B, C], w: [wA, wB, wC] };
  const t = Math.min(0.45 * L1, 0.45 * L2, soft * Math.tan(Math.min(turn, 3) / 2));
  const P1 = { x: B.x - u1x * t, y: B.y - u1y * t }, P2 = { x: B.x + u2x * t, y: B.y + u2y * t };
  const m = Math.max(2, Math.min(6, Math.ceil(turn / 0.3)));
  const p: V[] = [A, P1], w = [wA, lerp(wA, wB, 1 - t / L1)];
  for (let j = 1; j < m; j++) {
    const q = j / m, a = (1 - q) * (1 - q), b = 2 * q * (1 - q), c = q * q;
    p.push({ x: a * P1.x + b * B.x + c * P2.x, y: a * P1.y + b * B.y + c * P2.y });
    w.push(wB);
  }
  p.push(P2, C);
  w.push(lerp(wB, wC, t / L2), wC);
  return { p, w };
}

/** Outline widths wobble a little along each part, like a brush. */
function brushed(path: Path, o: number, seed: number): number[] {
  return path.w.map((w, i) => w + 2 * o * (1 + 0.28 * Math.sin(seed * 2.7 + i * 2.3)));
}

// ---------------------------------------------------------------- the stickman

/** Draws one stickman from its joints (metres). */
export function drawStickman(pen: Pen, J: Joints, L: Look, v: View) {
  const k = v.k, f = L.facing, sk = L.scale * k;
  const S = (p: P): V => ({ x: v.ox + p.x * k, y: v.oy - p.y * k });
  const W = (m: number) => m * sk * L.thin; // a width in metres → pixels
  const o = W(0.036); // outline
  const soft = 0.1 * sk;
  const hip = S(J.hip), mid = S(J.mid), neck = S(J.neck), head = S(J.head), shoulder = S(J.shoulder);
  const headR = W(HEAD_R);

  const arm = (e: P, h: P) => bentPath(shoulder, S(e), S(h), W(0.13), W(0.118), W(0.106), soft);
  const leg = (kn: P, ft: P) => bentPath(hip, S(kn), S(ft), W(0.155), W(0.14), W(0.128), soft);
  const foot = (kn: P, ft: P): Path => {
    // a short rounded boot, square to the shin, toward the facing side
    const dx = ft.x - kn.x, dy = ft.y - kn.y, l = Math.hypot(dx, dy) || 1;
    const toe = { x: ft.x + (-dy / l) * f * 0.075 * L.scale, y: ft.y + (dx / l) * f * 0.075 * L.scale };
    return { p: [S(ft), S(toe)], w: [W(0.128), W(0.11)] };
  };
  const torso = bentPath(hip, mid, neck, W(0.17), W(0.185), W(0.175), 1e4);
  const armF = arm(J.elbowF, J.handF), armB = arm(J.elbowB, J.handB);
  const legF = leg(J.kneeF, J.footF), legB = leg(J.kneeB, J.footB);
  const footF = foot(J.kneeF, J.footF), footB = foot(J.kneeB, J.footB);
  const fistR = W(0.078);
  const handF = S(J.handF), handB = S(J.handB);

  // 1. far arm and leg: one shape, a shade darker
  const backParts = [legB, footB, armB];
  backParts.forEach((p, i) => tube(pen, p.p, brushed(p, o, i + 1), L.line));
  disc(pen, handB, fistR + o, L.line);
  for (const p of backParts) tube(pen, p.p, p.w, L.back);
  disc(pen, handB, fistR, L.back);

  // 2. cloth and hair behind the head
  // face and hats are laid out for a 0.18 m head; the frame scales them to the real head
  const H = headFrame(head, J.headAng, f, (sk * L.thin * HEAD_R) / 0.18);
  marksBehind(pen, L, H, o);

  // 3. body, near leg and head as one shape
  const mainParts = [legF, footF, torso];
  mainParts.forEach((p, i) => tube(pen, p.p, brushed(p, o, i + 4), L.line));
  fan(pen, head, (a) => headR + o * (1 + 0.25 * Math.sin(a * 3 + 1.3)), 0, TAU, L.line);
  for (const p of mainParts) tube(pen, p.p, p.w, L.fill);
  disc(pen, head, headR, L.fill);

  // 4. face, then hats on top
  drawFace(pen, L, H, (sk * L.thin * HEAD_R) / 0.18);
  marksFront(pen, L, H, o);

  // 5. near arm, on top of everything; hide its outline where it joins the shoulder
  tube(pen, armF.p, brushed(armF, o, 8), L.line);
  disc(pen, handF, fistR + o, L.line);
  tube(pen, armF.p, armF.w, L.fill);
  disc(pen, handF, fistR, L.fill);
  disc(pen, shoulder, W(0.085), L.fill);

  // 6. things held in front
  if (L.mark === "shield") drawShield(pen, S, J.handF, f, L.scale, L.thin, o);
}

/** Head-local coordinates (u forward, v up, metres × scale) → pixels. */
type HeadFn = (u: number, v: number) => V;
function headFrame(c: V, ang: number, f: number, sc: number): HeadFn {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  return (u, v) => ({ x: c.x + (ca * f * u + sa * f * v) * sc, y: c.y + (sa * u - ca * v) * sc });
}

function stroke(pen: Pen, H: HeadFn, pts: [number, number][], w: number, col: number) {
  tube(pen, pts.map(([u, v]) => H(u, v)), new Array(pts.length).fill(w), col);
}

function headEllipse(pen: Pen, H: HeadFn, u: number, v: number, ru: number, rv: number, col: number) {
  const pts: V[] = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; pts.push(H(u + Math.cos(a) * ru, v + Math.sin(a) * rv)); }
  convex(pen, pts, col);
}

function drawFace(pen: Pen, L: Look, H: HeadFn, sc: number) {
  const c = L.eye, lw = 0.022 * sc;
  const eyes: [number, number][] = [[0.005, 0.03], [0.09, 0.03]];
  // brows: [back brow, front brow], each from outer-back to front
  const brows: Record<Face, [number, number][][] | null> = {
    calm: [[[-0.03, 0.074], [0.035, 0.08]], [[0.06, 0.08], [0.12, 0.074]]],
    fight: [[[-0.035, 0.09], [0.036, 0.064]], [[0.058, 0.064], [0.128, 0.09]]],
    shout: [[[-0.035, 0.096], [0.036, 0.06]], [[0.058, 0.06], [0.13, 0.096]]],
    hurt: [[[-0.035, 0.064], [0.036, 0.092]], [[0.058, 0.092], [0.128, 0.064]]],
    ko: null,
  };
  const b = brows[L.face];
  if (b) for (const br of b) stroke(pen, H, br, 0.028 * sc, c);

  if (L.face === "ko") {
    for (const [u, v] of eyes) {
      stroke(pen, H, [[u - 0.024, v + 0.024], [u + 0.024, v - 0.024]], lw, c);
      stroke(pen, H, [[u - 0.024, v - 0.024], [u + 0.024, v + 0.024]], lw, c);
    }
  } else if (L.face === "hurt") {
    const [[ub, vb], [uf, vf]] = eyes;
    stroke(pen, H, [[ub - 0.022, vb + 0.022], [ub + 0.018, vb], [ub - 0.022, vb - 0.022]], lw, c);
    stroke(pen, H, [[uf + 0.022, vf + 0.022], [uf - 0.018, vf], [uf + 0.022, vf - 0.022]], lw, c);
  } else if (L.blink) {
    for (const [u, v] of eyes) stroke(pen, H, [[u - 0.024, v - 0.006], [u + 0.024, v - 0.006]], lw, c);
  } else {
    const ry = L.face === "shout" ? 0.042 : 0.038;
    for (const [u, v] of eyes) headEllipse(pen, H, u, v, 0.025, ry, c);
  }

  switch (L.face) {
    case "calm": stroke(pen, H, [[0.048, -0.07], [0.076, -0.084], [0.104, -0.07]], 0.02 * sc, c); break;
    case "fight": stroke(pen, H, [[0.05, -0.086], [0.108, -0.08]], 0.022 * sc, c); break;
    case "shout": headEllipse(pen, H, 0.08, -0.084, 0.036, 0.03, c); break;
    case "hurt": headEllipse(pen, H, 0.08, -0.086, 0.018, 0.023, c); break;
    case "ko": stroke(pen, H, [[0.046, -0.08], [0.062, -0.09], [0.078, -0.08], [0.094, -0.09], [0.11, -0.08]], 0.018 * sc, c); break;
  }
}

/** Pixels per metre of head-local space. */
function headUnit(H: HeadFn): number {
  const a = H(0, 0), b = H(1, 0);
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Cloth tails, the Brute's topknot and the Warlord's ribbons: behind the head. */
function marksBehind(pen: Pen, L: Look, H: HeadFn, o: number) {
  const f = L.facing, t = L.time, u = headUnit(H);
  const lift = Math.min(1, Math.abs(L.wind) / 6);
  const ribbon = (col: number, len: number) => {
    // two tails from a knot at the back of the head; they hang, flutter and blow back when running
    const b = H(-0.15, 0.12);
    for (const [ph, droop, l] of [[0, 0, 1], [1.3, 0.09, 0.8]] as const) {
      const wv = Math.sin(t * 12 + ph) * 0.05;
      const pts = [
        b,
        { x: b.x - f * 0.17 * len * l * u, y: b.y + (0.06 + droop - lift * 0.05 - wv) * u },
        { x: b.x - f * 0.33 * len * l * u, y: b.y + (0.15 + droop * 1.4 - lift * 0.13 - wv * 1.7) * u },
      ];
      const w = [0.05 * u, 0.043 * u, 0.028 * u];
      tube(pen, pts, w.map((x) => x + 1.6 * o), L.line);
      tube(pen, pts, w, col);
    }
  };
  if (L.mark === "hero") ribbon(HERO_RED, 1);
  else if (L.mark === "crown") ribbon(HERO_RED, 1.25);
  else if (L.mark === "topknot") {
    const knot = H(-0.04, 0.22);
    const tail = [H(-0.07, 0.26), H(-0.17, 0.27 + Math.sin(t * 6) * 0.02), H(-0.27, 0.22 + Math.sin(t * 6 + 1) * 0.03)];
    const tw = [0.05 * u, 0.04 * u, 0.025 * u];
    tube(pen, tail, tw.map((x) => x + 2 * o), L.line);
    disc(pen, knot, 0.088 * u + o, L.line);
    tube(pen, tail, tw, INK);
    disc(pen, knot, 0.088 * u, INK);
    stroke(pen, H, [[-0.11, 0.165], [0.03, 0.165]], 0.035 * u, 0xe9dcc0);
  }
}

/** Headbands, hats, helmets and crowns: on top of the head. */
function marksFront(pen: Pen, L: Look, H: HeadFn, o: number) {
  const unit = headUnit(H);
  const band = (col: number) => {
    const v = 0.122, half = Math.sqrt(0.18 * 0.18 - v * v) * 0.99;
    const pts = [H(-half, v), H(half, v)];
    tube(pen, pts, [0.05 * unit + 2 * o * 0.7, 0.05 * unit + 2 * o * 0.7], L.line);
    tube(pen, pts, [0.05 * unit, 0.05 * unit], col);
    disc(pen, H(-0.15, 0.12), 0.034 * unit + o * 0.7, L.line);
    disc(pen, H(-0.15, 0.12), 0.034 * unit, col);
  };
  switch (L.mark) {
    case "hero": band(HERO_RED); break;
    case "band": band(0xe9dfc8); break;
    case "hat": {
      // a straw kasa
      const pts = [H(-0.39, 0.06), H(-0.33, 0.1), H(0, 0.35), H(0.33, 0.1), H(0.39, 0.06)];
      loop(pen, pts, 2 * o, L.line);
      convex(pen, pts, 0xd9b46a);
      stroke(pen, H, [[-0.13, 0.09], [-0.03, 0.29]], 0.014 * unit, 0xa8823e);
      stroke(pen, H, [[0.13, 0.09], [0.03, 0.29]], 0.014 * unit, 0xa8823e);
      stroke(pen, H, [[-0.33, 0.085], [0.33, 0.085]], 0.012 * unit, 0xa8823e);
      break;
    }
    case "shield": {
      // an iron helmet with a brim
      const dome: V[] = [];
      const r = 0.2, v0 = 0.07, a0 = Math.asin(v0 / r);
      for (let i = 0; i <= 10; i++) { const a = a0 + ((Math.PI - 2 * a0) * i) / 10; dome.push(H(Math.cos(a) * r, Math.sin(a) * r)); }
      loop(pen, dome, 2 * o, L.line);
      convex(pen, dome, 0x8e98a3);
      const brim = [H(-0.24, 0.045), H(0.24, 0.045)];
      tube(pen, brim, [0.05 * unit + 2 * o, 0.05 * unit + 2 * o], L.line);
      tube(pen, brim, [0.05 * unit, 0.05 * unit], 0x6d7781);
      disc(pen, H(0, 0.225), 0.035 * unit + o, L.line);
      disc(pen, H(0, 0.225), 0.035 * unit, 0xc99a3a);
      break;
    }
    case "crown": {
      const base = [H(-0.185, 0.1), H(0.185, 0.1), H(0.195, 0.2), H(-0.195, 0.2)];
      const spikes = [
        [H(-0.195, 0.2), H(-0.21, 0.33), H(-0.08, 0.2)],
        [H(-0.1, 0.2), H(0, 0.37), H(0.1, 0.2)],
        [H(0.08, 0.2), H(0.21, 0.33), H(0.195, 0.2)],
      ];
      const outline = [H(-0.185, 0.1), H(0.185, 0.1), H(0.195, 0.2), H(0.21, 0.33), H(0.1, 0.2), H(0, 0.37), H(-0.1, 0.2), H(-0.21, 0.33), H(-0.195, 0.2)];
      loop(pen, outline, 2 * o, L.line);
      convex(pen, base, 0xf2b632);
      for (const s of spikes) convex(pen, s, 0xf2b632);
      disc(pen, H(0, 0.15), 0.03 * unit, HERO_RED);
      break;
    }
  }
}

function drawShield(pen: Pen, S: (p: P) => V, hand: P, f: number, sc: number, thin: number, o: number) {
  const c = { x: hand.x + f * 0.07 * sc, y: hand.y + 0.06 * sc };
  const w = 0.15 * sc * thin, h = 0.44 * sc * thin, r = 0.08 * sc * thin;
  const pts: P[] = [];
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4) * (Math.PI / 2); pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }); } };
  corner(c.x + w - r, c.y + h - r, 0);
  corner(c.x - w + r, c.y + h - r, Math.PI / 2);
  corner(c.x - w + r, c.y - h + r, Math.PI);
  corner(c.x + w - r, c.y - h + r, Math.PI * 1.5);
  const P = pts.map(S);
  loop(pen, P, 2 * o, INK);
  convex(pen, P, 0x9a6a3c);
  const k = Math.abs(S({ x: 1, y: 0 }).x - S({ x: 0, y: 0 }).x);
  for (const dx of [-0.05, 0.05]) tube(pen, [S({ x: c.x + dx * sc, y: c.y - h * 0.85 }), S({ x: c.x + dx * sc, y: c.y + h * 0.85 })], [0.012 * k, 0.012 * k], 0x6e4826);
  disc(pen, S(c), 0.06 * sc * thin * k + o, INK);
  disc(pen, S(c), 0.06 * sc * thin * k, 0xf2b632);
}

/** A bow in the near hand; pull 0..1 draws the string back. */
export function drawBow(pen: Pen, v: View, hand: P, f: number, pull: number, sc: number, line = INK) {
  const k = v.k;
  const S = (p: P): V => ({ x: v.ox + p.x * k, y: v.oy - p.y * k });
  const R = 0.5 * sc, cx = hand.x - f * R, cy = hand.y;
  const pts: V[] = [];
  for (let i = 0; i <= 10; i++) { const a = -1.2 + (2.4 * i) / 10; pts.push(S({ x: cx + f * R * Math.cos(a), y: cy + R * Math.sin(a) })); }
  const tipA = { x: cx + f * R * Math.cos(1.2), y: cy - R * Math.sin(1.2) }, tipB = { x: tipA.x, y: cy + R * Math.sin(1.2) };
  const nock = { x: tipA.x - f * pull * 0.3 * sc, y: cy };
  const sw = 0.014 * k;
  tube(pen, [S(tipA), S(nock), S(tipB)], [sw, sw, sw], line);
  const w = pts.map((_, i) => (0.055 - 0.02 * Math.abs(i - 5) / 5) * sc * k);
  tube(pen, pts, w.map((x) => x + 0.06 * k), line);
  tube(pen, pts, w, 0x8c5a2b);
}

/** An axe in the near hand (test pages): haft along the forearm, the head past the hand with its edge on the striking side. */
export function drawAxe(pen: Pen, v: View, hand: P, elbow: P, sc: number) {
  const k = v.k;
  const S = (p: P): V => ({ x: v.ox + p.x * k, y: v.oy - p.y * k });
  const dx = hand.x - elbow.x, dy = hand.y - elbow.y, l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, nx = uy, ny = -ux;
  const at = (t: number, n = 0): P => ({ x: hand.x + (ux * t + nx * n) * sc, y: hand.y + (uy * t + ny * n) * sc });
  const haft = [S(at(-0.1)), S(at(0.8))];
  tube(pen, haft, [0.05 * sc * k + 4, 0.05 * sc * k + 4], INK);
  tube(pen, haft, [0.05 * sc * k, 0.05 * sc * k], 0x8a5a33);
  const head = [S(at(0.66, 0.02)), S(at(0.66, 0.3))];
  tube(pen, head, [0.13 * sc * k + 4, 0.26 * sc * k + 4], INK);
  tube(pen, head, [0.13 * sc * k, 0.26 * sc * k], 0xcfd6dc);
}

/** Fallback sword when the sword picture is missing. */
export function drawSword(pen: Pen, v: View, hand: P, elbow: P, len: number, sc: number) {
  const k = v.k;
  const S = (p: P): V => ({ x: v.ox + p.x * k, y: v.oy - p.y * k });
  const dx = hand.x - elbow.x, dy = hand.y - elbow.y, l = Math.hypot(dx, dy) || 1;
  const tip = { x: hand.x + (dx / l) * len, y: hand.y + (dy / l) * len };
  const blade = [S(hand), S(tip)];
  tube(pen, blade, [0.07 * sc * k + 4, 0.04 * sc * k + 4], INK);
  tube(pen, blade, [0.07 * sc * k, 0.04 * sc * k], 0xcfd6dc);
  const nx = -dy / l, ny = dx / l;
  const guard = [S({ x: hand.x + nx * 0.12, y: hand.y + ny * 0.12 }), S({ x: hand.x - nx * 0.12, y: hand.y - ny * 0.12 })];
  tube(pen, guard, [0.06 * k + 4, 0.06 * k + 4], INK);
  tube(pen, guard, [0.06 * k, 0.06 * k], 0xf2b632);
}
