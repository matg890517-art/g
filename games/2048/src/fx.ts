/*
 * fx.ts: celebration effects drawn on one full-screen canvas above the game (no clicks caught).
 *  - sparkle(x, y): gold stars and a ring burst out of a tile (every 2048+ merge)
 *  - confetti(rect): two cannons fire glaze-coloured confetti up over the board, then it flutters down
 * Pieces are our own shapes: small glazed squares, four-point gold stars (the tile motif) and dots.
 * Off under prefers-reduced-motion (the banner and tile shine still show).
 */

type Kind = "sq" | "star" | "dot" | "ring";
interface P {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number;
  color: string; kind: Kind; life: number; max: number; drag: number; g: number; wob: number; wv: number;
}

const GLAZE = ["#5DC4B2", "#42A4D0", "#3A6EC3", "#6B57C2", "#A050A6", "#D95571", "#EB7D3F", "#F4B740", "#FFE39A", "#EEF4F1"];
const GOLD = ["#F4B740", "#FFE39A", "#FFF4C8", "#F2C45A"];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

class Fx {
  private cv: HTMLCanvasElement | null = null;
  private cx: CanvasRenderingContext2D | null = null;
  private parts: P[] = [];
  private raf = 0;
  private last = 0;
  private dpr = 1;
  readonly reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  private ensure(): boolean {
    if (this.cv) return !!this.cx;
    const cv = document.createElement("canvas");
    cv.className = "fx";
    cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    this.cv = cv;
    this.cx = cv.getContext("2d");
    const fit = () => {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(innerWidth * this.dpr);
      cv.height = Math.round(innerHeight * this.dpr);
    };
    fit();
    addEventListener("resize", fit);
    return !!this.cx;
  }

  /** Gold stars, dots and a ring bursting from a point (a tile centre), sized to the tile. */
  sparkle(x: number, y: number, tile: number): void {
    if (this.reduced || !this.ensure()) return;
    this.parts.push({ x, y, vx: 0, vy: 0, rot: 0, vr: 0, size: tile * 0.45, color: "#FFE39A", kind: "ring", life: 0, max: 0.55, drag: 0, g: 0, wob: 0, wv: 0 });
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.15, 0.15);
      const sp = rnd(tile * 2.2, tile * 5.2);
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: rnd(0, 6), vr: rnd(-6, 6),
        size: rnd(tile * 0.07, tile * 0.15), color: pick(GOLD), kind: i % 3 === 0 ? "dot" : "star",
        life: 0, max: rnd(0.5, 0.9), drag: 4.2, g: tile * 2, wob: 0, wv: 0,
      });
    }
    this.start();
  }

  /** Confetti from two cannons at the board's lower corners, plus a light shower from the top. */
  confetti(r: DOMRect, amount = 1): void {
    if (this.reduced || !this.ensure()) return;
    const scale = Math.max(0.6, Math.min(1.4, r.width / 480));
    const shots = Math.round(70 * amount);
    for (const side of [-1, 1]) {
      const ox = side < 0 ? r.left + r.width * 0.06 : r.right - r.width * 0.06;
      const oy = r.bottom;
      for (let i = 0; i < shots; i++) {
        const a = -Math.PI / 2 + side * -rnd(0.12, 0.62); // up and inward
        const sp = rnd(700, 1350) * scale;
        this.parts.push(this.piece(ox, oy, Math.cos(a) * sp, Math.sin(a) * sp, scale, rnd(0, 0.25)));
      }
    }
    for (let i = 0; i < 40 * amount; i++) {
      this.parts.push(this.piece(rnd(r.left, r.right), r.top - rnd(10, 160), rnd(-40, 40), rnd(0, 120), scale, rnd(0.3, 0.9)));
    }
    this.start();
  }

  private piece(x: number, y: number, vx: number, vy: number, s: number, delay: number): P {
    const kind: Kind = Math.random() < 0.62 ? "sq" : Math.random() < 0.6 ? "star" : "dot";
    return {
      x, y, vx, vy, rot: rnd(0, 6), vr: rnd(-9, 9), size: rnd(7, 13) * s, color: kind === "star" ? pick(GOLD) : pick(GLAZE),
      kind, life: -delay, max: rnd(2.2, 3.2), drag: 1.6, g: 900 * s, wob: rnd(0, 6), wv: rnd(6, 12),
    };
  }

  private start(): void {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const c = this.cx!, d = this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.cv!.width, this.cv!.height);
    c.setTransform(d, 0, 0, d, 0, 0);
    this.parts = this.parts.filter((p) => p.life < p.max);
    for (const p of this.parts) {
      p.life += dt;
      if (p.life < 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt;
      if (p.kind === "sq" || p.kind === "star") { p.vx += Math.sin(p.wob) * 30 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt; p.wob += p.wv * dt;
      const t = p.life / p.max;
      const alpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      c.globalAlpha = Math.max(0, alpha);
      c.save();
      c.translate(p.x, p.y);
      if (p.kind === "ring") {
        c.globalAlpha = 1 - t;
        c.strokeStyle = p.color;
        c.lineWidth = Math.max(2, p.size * 0.12 * (1 - t));
        c.beginPath();
        c.arc(0, 0, p.size * (0.7 + t * 1.6), 0, Math.PI * 2);
        c.stroke();
      } else if (p.kind === "sq") {
        c.rotate(p.rot);
        c.scale(1, Math.cos(p.wob) * 0.8 + 0.2); // flutter
        c.fillStyle = p.color;
        const s = p.size;
        c.beginPath();
        c.roundRect(-s / 2, -s / 2, s, s * 0.8, s * 0.2);
        c.fill();
        c.fillStyle = "rgba(255,255,255,.35)";
        c.fillRect(-s / 2 + s * 0.15, -s / 2 + s * 0.1, s * 0.7, s * 0.18);
      } else if (p.kind === "star") {
        c.rotate(p.rot);
        c.fillStyle = p.color;
        star(c, p.size);
      } else {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    c.globalAlpha = 1;
    if (this.parts.length) this.raf = requestAnimationFrame(this.tick);
    else { this.raf = 0; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv!.width, this.cv!.height); }
  };

  /** Removes every piece at once (new game, leaving the board). */
  clear(): void { this.parts = []; }
}

function star(c: CanvasRenderingContext2D, s: number): void {
  const r1 = s * 0.75, r2 = s * 0.22;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? r1 : r2, a = (Math.PI * i) / 4;
    const x = Math.sin(a) * r, y = -Math.cos(a) * r;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath();
  c.fill();
}

export const fx = new Fx();
