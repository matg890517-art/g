// Canvas drawing: board holes, planks (drawn in code in the sprite sheet's cartoon style), screws,
// the lifted screw, booster effects and particles. Sprites come from assets/ui (cut from the art kit).
import { HOLE_R, PHOLE_R, PLANK_R, SCREW_R } from './geom.js';
import { HAMMER } from './game.js';
const TAU = Math.PI * 2;

export const PALETTE = {
  blue:   { main: '#2f8fd8', light: '#69bdf3', dark: '#1f6cad', line: '#143f6b' },
  brown:  { main: '#c8762e', light: '#e9a45e', dark: '#9a5520', line: '#5a2e0e' },
  pink:   { main: '#f46a86', light: '#ff9db0', dark: '#cc4864', line: '#7f2238' },
  grey:   { main: '#9ba1a7', light: '#c8ccd0', dark: '#767c82', line: '#43484d' },
  yellow: { main: '#fcc21b', light: '#ffe170', dark: '#d99a0a', line: '#7c5204' },
  green:  { main: '#6cc02a', light: '#9ee05e', dark: '#4c9419', line: '#2b580b' },
};

const IMG_NAMES = ['panel_wood', 'screw', 'screw_side', 'hole', 'ico_hammer', 'ico_drill', 'hand', 'star_gold', 'diamond', 'sparkle'];
export const images = {};
export function loadImages(base = 'assets/ui/') {
  return Promise.all(IMG_NAMES.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { images[n] = im; res(); };
    im.onerror = () => res();
    im.src = base + n + '.png';
  })));
}

const backOut = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };

// ---------------------------------------------------------------- plank artwork (cached per plank)
function shapePath(ctx, shape, ox = 0, oy = 0) {
  ctx.beginPath();
  const p = shape.pts;
  if (shape.type === 'disc') { ctx.arc(p[0][0] + ox, p[0][1] + oy, shape.R, 0, Math.PI * 2); return; }
  ctx.moveTo(p[0][0] + ox, p[0][1] + oy);
  for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0] + ox, p[i][1] + oy);
  if (shape.type === 'poly') ctx.closePath();
}
// Paint the solid area of a shape (lines are strokes 2R wide; polygons are filled and stroked).
function paint(ctx, shape, color, grow = 0, ox = 0, oy = 0) {
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineJoin = ctx.lineCap = 'round';
  shapePath(ctx, shape, ox, oy);
  if (shape.type === 'disc') { ctx.save(); ctx.beginPath(); ctx.arc(shape.pts[0][0] + ox, shape.pts[0][1] + oy, Math.max(1, shape.R + grow), 0, Math.PI * 2); ctx.fill(); ctx.restore(); return; }
  const w = PLANK_R * 2 + grow * 2;
  if (w <= 0) return;
  ctx.lineWidth = w;
  ctx.stroke();
  if (shape.type === 'poly') ctx.fill();
}

function bounds(shape) {
  const m = (shape.type === 'disc' ? shape.R : PLANK_R) + 10;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of shape.pts) { x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); }
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

export function plankArt(plank, scale) {
  const key = scale.toFixed(3) + ':' + plank.holes.length;   // rebuilt when the scale or the holes change
  if (plank._art && plank._art.key === key) return plank._art;
  const sh = plank.shape, c = PALETTE[plank.color] || PALETTE.brown;
  const b = bounds(sh);
  const W = Math.ceil(b.w * scale), H = Math.ceil(b.h * scale);
  const mk = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.y0 * scale); return [cv, x]; };
  const [cv, ctx] = mk();
  // outline, dark base, main body, light top rim
  // drawn edge = collision edge (PLANK_R), so a plank touching a screw never looks sunk into it
  paint(ctx, sh, c.line, 0);
  paint(ctx, sh, c.dark, -3);
  // composite ops act per draw call, so masks are painted into their own canvas first
  const mask = (grow, ox, oy) => { const [m, x] = mk(); paint(x, sh, '#000', grow, ox, oy); return m; };
  const [mid, mx] = mk();
  paint(mx, sh, c.main, -5, 0, -3);
  mx.globalCompositeOperation = 'destination-in';
  mx.setTransform(1, 0, 0, 1, 0, 0); mx.drawImage(mask(-6, 0, 1), 0, 0);
  ctx.drawImage(mid, b.x0, b.y0, b.w, b.h);
  // light highlight band along the top
  const [hi, hx] = mk();
  paint(hx, sh, c.light, -8, 0, -5);
  hx.globalCompositeOperation = 'destination-out';
  hx.setTransform(1, 0, 0, 1, 0, 0); hx.drawImage(mask(-8, 0, 0), 0, 0);
  ctx.globalAlpha = 0.9; ctx.drawImage(hi, b.x0, b.y0, b.w, b.h); ctx.globalAlpha = 1;
  // wood grain
  ctx.save();
  ctx.globalAlpha = 0.16; ctx.strokeStyle = c.line; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  if (sh.type === 'line') {
    for (let i = 0; i < sh.pts.length - 1; i++) {
      const [ax, ay] = sh.pts[i], [bx, by] = sh.pts[i + 1];
      const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
      for (const [o, f0, f1] of [[-8, 0.12, 0.62], [5, 0.38, 0.9], [11, 0.05, 0.35]]) {
        ctx.beginPath();
        ctx.moveTo(ax + (bx - ax) * f0 + nx * o, ay + (by - ay) * f0 + ny * o);
        ctx.lineTo(ax + (bx - ax) * f1 + nx * o, ay + (by - ay) * f1 + ny * o);
        ctx.stroke();
      }
    }
  } else {
    const cx = sh.pts.reduce((s, p) => s + p[0], 0) / sh.pts.length, cy = sh.pts.reduce((s, p) => s + p[1], 0) / sh.pts.length;
    for (const o of [-14, 2, 16]) { ctx.beginPath(); ctx.moveTo(cx - 22, cy + o); ctx.lineTo(cx + 18, cy + o + 2); ctx.stroke(); }
  }
  ctx.restore();
  // holes: cut right through the plank so the board (and its hole) shows underneath
  for (const [hx2, hy2] of plank.holes) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(hx2, hy2, PHOLE_R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;                  // drilled edge
    ctx.beginPath(); ctx.arc(hx2, hy2, PHOLE_R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;                  // depth: inner shadow on the top half
    ctx.beginPath(); ctx.arc(hx2, hy2, PHOLE_R - 1.5, Math.PI, Math.PI * 2); ctx.stroke();
  }
  // shadow silhouette
  const [sv, sx] = mk();
  sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalAlpha = 0.32; sx.drawImage(mask(0, 0, 0), 0, 0);
  sx.globalCompositeOperation = 'source-in'; sx.globalAlpha = 1; sx.fillStyle = '#28140a'; sx.fillRect(0, 0, W, H);
  sx.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.y0 * scale); sx.globalCompositeOperation = 'destination-out';
  for (const [hx2, hy2] of plank.holes) { sx.beginPath(); sx.arc(hx2, hy2, PHOLE_R, 0, Math.PI * 2); sx.fill(); }
  // flash outline (hammer mode)
  const [fv, fx] = mk();
  paint(fx, sh, '#fff', 4);
  fx.globalCompositeOperation = 'destination-out';
  fx.setTransform(1, 0, 0, 1, 0, 0); fx.drawImage(mask(-1, 0, 0), 0, 0);
  plank._art = { key, cv, shadow: sv, flash: fv, b };
  return plank._art;
}

// ---------------------------------------------------------------- the board scene
export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.rect = { x: 0, y: 0, w: 100, h: 100 };
    this.k = 1;
    this.shake = 0;
    this.vb = null; this.ox = 0; this.oy = 0;
  }
  resize(rect, dpr) {
    this.dpr = dpr;
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.rect = rect;
    this.fit();
  }
  // The part of the 600x720 board shown in the frame (zoomed in on small layouts).
  setView(v) { this.vb = v; this.fit(); }
  fit() {
    const v = this.vb || { x: 0, y: 0, w: 600, h: 720 };
    this.k = this.rect.w / v.w;
    this.ox = this.rect.x - v.x * this.k; this.oy = this.rect.y - v.y * this.k;
  }
  toBoard(cx, cy) { return [(cx - this.ox) / this.k, (cy - this.oy) / this.k]; }
  toScreen(x, y) { return [this.ox + x * this.k, this.oy + y * this.k]; }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);
  }

  begin() {
    const { ctx, dpr } = this;
    this.clear();
    // the wooden board (9-sliced so its corner screws keep their shape)
    const fr = images.panel_wood, r = this.rect;
    if (fr) {
      const p = r.pad;
      nine(ctx, fr, (r.x - p) * dpr, (r.y - p) * dpr, (r.w + 2 * p) * dpr, (r.h + 2 * p) * dpr, 72, p * 2.1 * dpr);
    }
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() * 2 - 1) * this.shake; sy = (Math.random() * 2 - 1) * this.shake; }   // ±shake px
    ctx.setTransform(dpr * this.k, 0, 0, dpr * this.k, dpr * (this.ox + sx), dpr * (this.oy + sy));
  }

  // view: { selected, liftT, hidden:Set, moving, mode, time, highlightHoles, hammer, particles, pops }
  draw(board, view) {
    const ctx = this.ctx;
    this.begin();
    const t = view.time;
    // board holes (a hole added by "+1 Hole" fades in)
    for (const h of board.holes) {
      const pop = view.holePops && view.holePops.find(hp => hp.h === h);
      if (pop) { ctx.globalAlpha = Math.min(1, pop.t); drawImg(ctx, images.hole, h.x, h.y, (HOLE_R * 2 + 9) * (0.85 + 0.15 * pop.t)); ctx.globalAlpha = 1; }
      else drawImg(ctx, images.hole, h.x, h.y, HOLE_R * 2 + 9);
      if (view.highlightHoles && h.open && board.validHole(h)) {
        ctx.strokeStyle = `rgba(255,236,120,${0.5 + 0.4 * Math.sin(t * 6)})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(h.x, h.y, HOLE_R + 6, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // "+1 Hole" armed: free grid spots glow softly
    if (view.spots) {
      const a = 0.35 + 0.25 * Math.sin(t * 4);
      for (const sp of view.spots) {
        const g = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, HOLE_R + 10);
        g.addColorStop(0, `rgba(255,246,190,${a + 0.25})`); g.addColorStop(1, 'rgba(255,230,120,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sp.x, sp.y, HOLE_R + 10, 0, Math.PI * 2); ctx.fill();
      }
    }
    // planks and screws interleaved by depth
    const items = [];
    for (const p of board.planks) if (p.alive) items.push({ d: p.depth, p });
    for (const s of board.screws) if (!view.hidden.has(s)) items.push({ d: s.depth, s });
    items.sort((a, b) => a.d - b.d);
    const scale = this.k * this.dpr;
    const flashOn = view.mode === 'hammer' && Math.floor(t * 2) % 2 === 0;
    const rest = new Set(view.rest || []);
    for (const it of items) {
      if (it.p) {
        const p = it.p, art = plankArt(p, scale), pos = p.body.position;
        // a loose plank resting on screws for 3 s: a soft, slowly pulsing outline (a hint, nothing more)
        if (rest.has(p)) {
          const sh = p.shape, R = sh.R || PLANK_R, a = 0.35 + 0.2 * Math.sin(t * 4);
          ctx.save(); ctx.translate(pos.x, pos.y); ctx.rotate(p.body.angle);
          ctx.strokeStyle = `rgba(255, 238, 150, ${a})`; ctx.fillStyle = ctx.strokeStyle; ctx.lineCap = ctx.lineJoin = 'round';
          ctx.beginPath();
          if (sh.type === 'disc') { ctx.arc(sh.pts[0][0], sh.pts[0][1], R + 7, 0, TAU); ctx.fill(); }
          else {
            sh.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            if (sh.type === 'poly') { ctx.closePath(); ctx.fill(); }
            ctx.lineWidth = 2 * R + 14; ctx.stroke();
          }
          ctx.restore();
        }
        ctx.save(); ctx.translate(pos.x + 3, pos.y + 6); ctx.rotate(p.body.angle);
        ctx.drawImage(art.shadow, art.b.x0, art.b.y0, art.b.w, art.b.h); ctx.restore();
        ctx.save(); ctx.translate(pos.x, pos.y); ctx.rotate(p.body.angle);
        ctx.drawImage(art.cv, art.b.x0, art.b.y0, art.b.w, art.b.h);
        if (flashOn) ctx.drawImage(art.flash, art.b.x0, art.b.y0, art.b.w, art.b.h);
        ctx.restore();
      } else {
        const s = it.s;
        // Unscrew armed: removable screws wiggle gently (±6°, once a second); the board stays clean
        const wig = view.mode === 'unscrew' && board.canLift(s) ? Math.sin(t * Math.PI * 2) * (6 * Math.PI / 180) : 0;
        drawScrew(ctx, s.x, s.y, wig, 1);
      }
    }
    // the animated screw, always above every plank: shadow, shaft, head
    if (view.lift) drawLiftedScrew(ctx, view.lift);
    // pops (unscrew booster), hammer, particles
    for (const pp of view.pops) {
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - pp.t); ctx.translate(pp.x, pp.y - pp.t * 90); ctx.rotate(pp.t * 8);
      drawImg(ctx, images.screw_side, 0, 0, 40, 53); ctx.restore();
    }
    if (view.hammer) {                                   // angle comes from one eased swing (game.js)
      const H = view.hammer;
      ctx.save(); ctx.globalAlpha = H.alpha;
      // turn around the handle's end; at HAMMER.hit the face sits on the tapped point
      ctx.translate(H.x - HAMMER.reach[0], H.y - HAMMER.reach[1]); ctx.rotate(H.angle);
      if (images.ico_hammer) ctx.drawImage(images.ico_hammer, -HAMMER.pivot[0], -HAMMER.pivot[1], HAMMER.size, HAMMER.size * images.ico_hammer.naturalHeight / images.ico_hammer.naturalWidth);
      ctx.restore();
    }
    if (view.drill) drawDrill(ctx, view.drill);
    if (view.driver) drawDriver(ctx, view.driver);
    for (const q of view.particles) {
      const k = q.t / q.life;
      if (q.dust || q.smoke) {                       // soft dust / smoke puff
        ctx.fillStyle = q.c; ctx.globalAlpha = Math.max(0, (q.smoke ? 0.8 : 0.7) * (1 - k));
        ctx.beginPath(); ctx.arc(q.x, q.y, q.s * (1 + k * (q.smoke ? 2 : 1.5)), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        continue;
      }
      if (q.ring) {                                  // dust ring around a new hole
        ctx.strokeStyle = q.c; ctx.lineWidth = 4 * (1 - k); ctx.globalAlpha = Math.max(0, 0.9 * (1 - k));
        ctx.beginPath(); ctx.arc(q.x, q.y, q.s + 22 * k, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        continue;
      }
      if (q.spark) {                                 // sparkle trail
        ctx.fillStyle = q.c; ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.beginPath(); ctx.arc(q.x, q.y, q.s * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        continue;
      }
      if (q.star) {
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(q.x, q.y); ctx.rotate(q.r);
        ctx.fillStyle = q.c; ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 1.5; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? q.s * 0.45 : q.s; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        continue;
      }
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - q.t / q.life); ctx.translate(q.x, q.y); ctx.rotate(q.r);
      ctx.fillStyle = q.c; ctx.strokeStyle = 'rgba(60,30,10,0.6)'; ctx.lineWidth = 1.5;
      ctx.fillRect(-q.s, -q.s * 0.45, q.s * 2, q.s * 0.9); ctx.strokeRect(-q.s, -q.s * 0.45, q.s * 2, q.s * 0.9); ctx.restore();
    }
    // tutorial hand
    if (view.hand) {
      const bob = Math.sin(t * 5) * 6;
      drawImg(ctx, images.hand, view.hand.x + 34, view.hand.y + 44 + bob, 70, 86);
    }
  }
}

// 9-slice: corners keep their size (src slice s px -> dest d px), edges and centre stretch.
export function nine(ctx, im, x, y, w, h, s, d) {
  const W = im.naturalWidth, H = im.naturalHeight;
  const sx = [0, s, W - s, W], sy = [0, s, H - s, H];
  const dx = [x, x + d, x + w - d, x + w], dy = [y, y + d, y + h - d, y + h];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    ctx.drawImage(im, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j], dx[i], dy[j], dx[i + 1] - dx[i] + 0.5, dy[j + 1] - dy[j] + 0.5);
  }
}

export function drawImg(ctx, im, x, y, w, h = w) {
  if (!im) return;
  ctx.drawImage(im, x - w / 2, y - h / 2, w, h);
}
// the screw sprite has a 3 px margin around a 111 px head: draw it so the head's radius is SCREW_R,
// the same circle the physics uses
const HEAD = SCREW_R * 2 * 117 / 111;
// A seated screw: head only, small soft shadow.
export function drawScrew(ctx, x, y, rot, a) {
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(40,20,5,0.35)'; ctx.beginPath(); ctx.ellipse(x, y + 2, SCREW_R, SCREW_R * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y); ctx.rotate(rot);
  drawImg(ctx, images.screw, 0, 0, HEAD);
  ctx.restore();
}
// A lifted screw in 2.5D. L: { sx, sy (shadow, at the hole), x, y (head), shaft (px), rot, scale, sw, sa }.
export function drawLiftedScrew(ctx, L) {
  ctx.save();
  ctx.fillStyle = `rgba(40,20,5,${L.sa})`;
  ctx.beginPath(); ctx.ellipse(L.sx, L.sy + 2, SCREW_R * L.sw, SCREW_R * 0.62 * L.sw, 0, 0, Math.PI * 2); ctx.fill();
  const im = images.screw_side;
  if (im && L.shaft > 0.5) {
    // the thread part of the side view (below its head), cropped to the visible height
    const top = im.naturalHeight * 0.4, full = im.naturalHeight * 0.57;
    const frac = Math.min(1, L.shaft / 28);
    const w = SCREW_R * 1.25 * L.scale;
    const into = 6 * frac;                                   // the thread runs a little way into the hole
    ctx.drawImage(im, 0, top, im.naturalWidth, full * frac, L.x - w / 2, L.y, w, L.shaft + into);
  }
  ctx.translate(L.x, L.y); ctx.rotate(L.rot); ctx.scale(L.scale, L.scale);
  drawImg(ctx, images.screw, 0, 0, HEAD);
  ctx.restore();
}

// Static picture of a layout (home screen, how-to-play) in a small canvas.
export function drawPreview(canvas, board, opts = {}) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const k = Math.min(w / (opts.w || 600), h / (opts.h || 720));
  const ox = (w - (opts.w || 600) * k) / 2 - (opts.x0 || 0) * k, oy = (h - (opts.h || 720) * k) / 2 - (opts.y0 || 0) * k;
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  const r = new Renderer(canvas);
  r.ctx = ctx; r.k = k; r.dpr = dpr;
  for (const hl of board.holes) drawImg(ctx, images.hole, hl.x, hl.y, HOLE_R * 2 + 9);
  const items = [];
  for (const p of board.planks) if (p.alive) items.push({ d: p.depth, p });
  for (const s of board.screws) items.push({ d: s.depth, s });
  items.sort((a, b) => a.d - b.d);
  for (const it of items) {
    if (it.p) {
      const p = it.p, art = plankArt(p, k * dpr), pos = p.body.position;
      ctx.save(); ctx.translate(pos.x + 3, pos.y + 6); ctx.rotate(p.body.angle); ctx.drawImage(art.shadow, art.b.x0, art.b.y0, art.b.w, art.b.h); ctx.restore();
      ctx.save(); ctx.translate(pos.x, pos.y); ctx.rotate(p.body.angle); ctx.drawImage(art.cv, art.b.x0, art.b.y0, art.b.w, art.b.h); ctx.restore();
    } else drawScrew(ctx, it.s.x, it.s.y, 0, 1);
  }
  if (opts.after) opts.after(ctx);
}

// Frame the level: the box around every hole and plank plus a margin, at the board's 5:6 shape.
export function viewBox(board) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const h of board.holes) add(h.x, h.y, HOLE_R);
  for (const p of board.planks) for (const [x, y] of p.shape.pts) add(x + p.body.position.x, y + p.body.position.y, p.shape.type === 'disc' ? p.shape.R : PLANK_R);
  const m = 50;
  let w = Math.max(x1 - x0 + 2 * m, 420), h = Math.max(y1 - y0 + 2 * m, 504);
  if (w / h > 600 / 720) h = w * 1.2; else w = h / 1.2;
  if (w > 600) { w = 600; h = 720; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const x = Math.max(0, Math.min(600 - w, cx - w / 2)), y = Math.max(0, Math.min(720 - h, cy - h / 2));
  return { x, y, w, h };
}

// +1 Hole drill: the sprite's bit points left; turned so it points down onto the spot (tip at x, y).
function drawDrill(ctx, D) {
  const im = images.ico_drill;
  if (!im) return;
  const w = 96, h = w * im.naturalHeight / im.naturalWidth;
  ctx.save();
  ctx.globalAlpha = D.alpha ?? 1;
  ctx.translate(D.x + (D.ox || 0) + (D.jx || 0), D.y + (D.oy || 0) + (D.jy || 0) + (D.push || 0));
  ctx.rotate(-Math.PI / 2 + (D.tilt || 0));
  ctx.drawImage(im, -0.032 * w, -0.30 * h, w, h);
  ctx.restore();
}

// Unscrew: a cartoon screwdriver (drawn in code) on the screw, and the screw rising with it.
function drawDriver(ctx, V) {
  const S = V.screw, k = Math.min(1, S.lift / 28);
  if (!V.gone) drawLiftedScrew(ctx, { sx: V.sx, sy: V.sy, x: S.x, y: S.y, shaft: Math.min(S.lift, 28), rot: S.rot, scale: 1 + 0.15 * k, sw: 1 + 0.4 * k, sa: 0.35 - 0.15 * k });
  else { ctx.save(); ctx.globalAlpha = V.alpha; drawLiftedScrew(ctx, { sx: S.x, sy: S.y + 28, x: S.x, y: S.y, shaft: 28, rot: S.rot, scale: 1.15, sw: 0.6, sa: 0 }); ctx.restore(); }
  ctx.save();
  ctx.globalAlpha = V.alpha;
  ctx.translate(V.x, V.y - 4); ctx.rotate(V.tilt);
  const tw = Math.cos(V.rot * 2);                                  // fake spin: the handle's highlight slides
  ctx.lineJoin = 'round';
  // shaft and tip
  ctx.fillStyle = '#c9ced3'; ctx.strokeStyle = '#4a4f55'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.rect(-4, -58, 8, 50); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(4, -8); ctx.lineTo(1.5, 0); ctx.lineTo(-1.5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  // handle
  ctx.fillStyle = '#e8483c'; ctx.strokeStyle = '#7f1f17'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-13, -112, 26, 56, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.roundRect(-8 + tw * 4, -106, 5, 44, 3); ctx.fill();
  ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-14, -62, 28, 9, 4); ctx.fill(); ctx.stroke();
  ctx.restore();
}
