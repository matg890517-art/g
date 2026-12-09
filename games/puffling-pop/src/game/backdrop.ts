import Phaser from "phaser";

/** The few drawing calls the scenery needs, on a 2D canvas (real gradients, drawn once). */
class Pen {
  private grad: [number, number, number, number] | null = null;
  constructor(private c: CanvasRenderingContext2D) {}
  private css(color: number, a: number): string {
    return `rgba(${(color >> 16) & 255},${(color >> 8) & 255},${color & 255},${a})`;
  }
  fillStyle(color: number, a = 1): this { this.grad = null; this.c.fillStyle = this.css(color, a); return this; }
  /** Vertical gradient (top colour → bottom colour) for the next fillRect. */
  fillGradientStyle(top: number, _tr: number, bottom: number, _br: number, aTop = 1, _a2 = aTop, aBottom = aTop): this {
    this.grad = [top, bottom, aTop, aBottom];
    return this;
  }
  fillRect(x: number, y: number, w: number, h: number): this {
    if (this.grad) {
      const g = this.c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, this.css(this.grad[0], this.grad[2]));
      g.addColorStop(1, this.css(this.grad[1], this.grad[3]));
      this.c.fillStyle = g;
    }
    this.c.fillRect(x, y, w, h);
    return this;
  }
  fillCircle(x: number, y: number, r: number): this { this.c.beginPath(); this.c.arc(x, y, Math.max(0, r), 0, Math.PI * 2); this.c.fill(); return this; }
  fillEllipse(x: number, y: number, w: number, h: number): this { this.c.beginPath(); this.c.ellipse(x, y, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2); this.c.fill(); return this; }
  fillRoundedRect(x: number, y: number, w: number, h: number, r: number): this {
    this.c.beginPath();
    this.c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
    this.c.fill();
    return this;
  }
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this {
    this.c.beginPath(); this.c.moveTo(x1, y1); this.c.lineTo(x2, y2); this.c.lineTo(x3, y3); this.c.closePath(); this.c.fill(); return this;
  }
}
import { switches } from "../platform/switches";



/** Puffy cloud made of circles. */
function cloud(g: Pen, x: number, y: number, r: number): void {
  g.fillStyle(0xf7c6d8, 0.75);
  g.fillCircle(x - r * 1.1, y + r * 0.35, r * 0.7).fillCircle(x + r * 1.2, y + r * 0.3, r * 0.75).fillCircle(x, y + r * 0.2, r * 0.95);
  g.fillStyle(0xffffff, 0.92);
  g.fillCircle(x - r * 1.0, y + r * 0.2, r * 0.62).fillCircle(x + r * 1.05, y + r * 0.15, r * 0.66).fillCircle(x, y, r * 0.88);
  g.fillCircle(x - r * 0.4, y - r * 0.35, r * 0.6);
}

function flower(g: Pen, x: number, y: number, r: number, color: number): void {
  g.fillStyle(color, 1);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.fillCircle(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.55);
  }
  g.fillStyle(0xffd23f, 1).fillCircle(x, y, r * 0.4);
}

/** A cliff: rows of rounded purple-grey rock blocks under a grass cap (the designs' layered rock). */
function cliff(g: Pen, x0: number, x1: number, capY: number, h: number, seed: number): void {
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const left = Math.min(x0, x1), right = Math.max(x0, x1);
  g.fillStyle(0x5e4d70, 1).fillRect(left, capY, right - left, h - capY);
  // Tall rock pillars (vertical strata), a little staggered.
  const rowH = h * 0.16;
  for (let y = capY, row = 0; y < h; y += rowH * (0.75 + rnd() * 0.3), row++) {
    let x = left - rnd() * rowH * 0.3;
    while (x < right) {
      const bw = rowH * (0.28 + rnd() * 0.3);
      const bh = rowH * (0.85 + rnd() * 0.3);
      const shade = [0x8c7898, 0x9b86a6, 0x7f6c8e, 0xa591ad][Math.floor(rnd() * 4)];
      g.fillStyle(0x5e4d70, 1).fillRoundedRect(x, y, bw, bh, bw * 0.25);
      g.fillStyle(shade, 1).fillRoundedRect(x + bw * 0.06, y + bw * 0.06, bw * 0.88, bh * 0.9, bw * 0.2);
      g.fillStyle(0xc2b0c8, 0.5).fillRoundedRect(x + bw * 0.14, y + bw * 0.12, bw * 0.16, bh * 0.6, bw * 0.08);
      x += bw;
    }
  }
  // Grass cap with a soft overhang.
  const mid = (left + right) / 2, wid = right - left;
  g.fillStyle(0x3f8f34, 1).fillEllipse(mid, capY + h * 0.012, wid * 1.12, h * 0.05);
  g.fillStyle(0x6cbf45, 1).fillEllipse(mid, capY, wid * 1.08, h * 0.04);
  g.fillStyle(0x9ad86a, 1).fillEllipse(mid - wid * 0.1, capY - h * 0.006, wid * 0.7, h * 0.018);
  for (let i = 0; i < 6; i++) flowerDot(g, left + wid * (0.1 + i * 0.15), capY - h * 0.004 + (i % 2) * h * 0.008, h * 0.006);
}

function flowerDot(g: Pen, x: number, y: number, r: number): void {
  g.fillStyle(0xffffff, 1).fillCircle(x, y, r);
  g.fillStyle(0xffd23f, 1).fillCircle(x, y, r * 0.45);
}

/**
 * Seaside cliff at sunset, drawn in code to match the approved designs (the art pack has no
 * standalone background). `kind` changes the foreground a little.
 */
export function drawBackdrop(scene: Phaser.Scene, w: number, h: number, kind: "home" | "levels" | "play" = "home"): Phaser.GameObjects.GameObject {
  // The owner's painted background (art/levels/background.png), scaled to cover the screen.
  if (!switches.flat && scene.textures.exists("bg")) {
    const img = scene.add.image(w / 2, h / 2, "bg").setDepth(-10);
    return img.setScale(Math.max(w / img.width, h / img.height));
  }
  // Drawn once into a texture: a Graphics with hundreds of shapes would be re-drawn every frame.
  const key = `backdrop-${kind}-${w}x${h}-${switches.flat ? 1 : 0}`;
  if (!scene.textures.exists(key)) {
    // Drop backdrops made for another window size.
    for (const k of scene.textures.getTextureKeys()) if (k.startsWith("backdrop-") && !k.includes(`-${w}x${h}-`)) scene.textures.remove(k);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    paint(new Pen(canvas.getContext("2d")!), w, h, kind);
    scene.textures.addCanvas(key, canvas);
  }
  return scene.add.image(0, 0, key).setOrigin(0).setDepth(-10);
}

function paint(g: Pen, w: number, h: number, kind: "home" | "levels" | "play"): void {
  if (switches.flat) {
    g.fillStyle(0x7cc1f2, 1).fillRect(0, 0, w, h * 0.62);
    g.fillStyle(0x2f86d0, 1).fillRect(0, h * 0.62, w, h * 0.38);
    return;
  }
  const portrait = h >= w;
  const hz = h * (portrait ? 0.6 : 0.64); // horizon
  const m = Math.min(w, h);

  // Sky: deep blue → light blue → pink → peach at the horizon.
  g.fillGradientStyle(0x2c7fdc, 0x2c7fdc, 0x86c6f2, 0x86c6f2, 1).fillRect(0, 0, w, hz * 0.45);
  g.fillGradientStyle(0x86c6f2, 0x86c6f2, 0xf5b5cf, 0xf5b5cf, 1).fillRect(0, hz * 0.45 - 1, w, hz * 0.35 + 1);
  g.fillGradientStyle(0xf5b5cf, 0xf5b5cf, 0xffd59a, 0xffd59a, 1).fillRect(0, hz * 0.8 - 1, w, hz * 0.2 + 2);

  // Clouds.
  cloud(g, w * 0.16, h * 0.08, m * 0.05);
  cloud(g, w * 0.82, h * 0.14, m * 0.06);
  cloud(g, w * 0.55, h * 0.27, m * 0.04);
  cloud(g, w * 0.08, h * 0.36, m * 0.035);

  // Sun sitting on the horizon.
  g.fillStyle(0xfff2b0, 0.35).fillCircle(w * 0.5, hz, m * 0.15);
  g.fillStyle(0xfff6c8, 1).fillCircle(w * 0.5, hz, m * 0.085);

  // Sea with the sun's reflection.
  g.fillGradientStyle(0x56aee8, 0x56aee8, 0x1b64b0, 0x1b64b0, 1).fillRect(0, hz, w, h - hz);
  g.fillStyle(0xffe9a8, 0.75);
  for (let i = 0; i < 8; i++) {
    const y = hz + (h - hz) * (0.04 + i * 0.07);
    g.fillEllipse(w * 0.5, y, m * (0.16 - i * 0.012), m * 0.012);
  }
  g.fillStyle(0xffffff, 0.35);
  for (let i = 0; i < 14; i++) {
    g.fillEllipse(((i * 0.371 + 0.05) % 1) * w, hz + (h - hz) * ((i * 0.23) % 0.8 + 0.08), m * 0.05, m * 0.006);
  }

  // Cliffs on both sides; an arch and a lighthouse on the right.
  const lw = w * (portrait ? 0.24 : 0.17);
  cliff(g, 0, lw * 0.75, h * 0.36, h, 7);
  cliff(g, 0, lw, h * 0.47, h, 11);
  const rw = w * (portrait ? 0.22 : 0.16);
  cliff(g, w - rw * 0.7, w, h * 0.45, h, 3);
  cliff(g, w - rw, w, h * 0.53, h, 5);
  // Lighthouse.
  const lx = w - rw * 0.35, ly = h * 0.45, lh = m * 0.13, lwid = lh * 0.28;
  g.fillStyle(0xffffff, 1).fillRect(lx - lwid / 2, ly - lh, lwid, lh);
  g.fillStyle(0xe8453c, 1);
  for (let i = 0; i < 3; i++) g.fillRect(lx - lwid / 2, ly - lh + lh * (0.25 + i * 0.25), lwid, lh * 0.11);
  g.fillStyle(0x2f3f5a, 1).fillRect(lx - lwid * 0.7, ly - lh - lwid * 0.15, lwid * 1.4, lwid * 0.2);
  g.fillStyle(0xfff2a0, 1).fillRect(lx - lwid * 0.38, ly - lh - lwid * 0.55, lwid * 0.76, lwid * 0.42);
  g.fillStyle(0xe8453c, 1).fillTriangle(lx - lwid * 0.6, ly - lh - lwid * 0.5, lx + lwid * 0.6, ly - lh - lwid * 0.5, lx, ly - lh - lwid * 1.1);

  // Foreground: stone ledge and grass with flowers.
  const fy = kind === "levels" ? h * 0.9 : h * 0.86;
  g.fillStyle(0x5aa83f, 1).fillEllipse(w * 0.12, fy + h * 0.05, w * 0.6, h * 0.16);
  g.fillStyle(0x5aa83f, 1).fillEllipse(w * 0.9, fy + h * 0.05, w * 0.55, h * 0.15);
  g.fillStyle(0x9c8f96, 1).fillEllipse(w * 0.5, fy + h * 0.06, w * (portrait ? 0.95 : 0.6), h * 0.12);
  g.fillStyle(0xb9adb1, 1).fillEllipse(w * 0.5, fy + h * 0.045, w * (portrait ? 0.88 : 0.55), h * 0.08);
  g.fillStyle(0x86cc55, 1).fillEllipse(w * 0.04, fy + h * 0.09, w * 0.35, h * 0.1).fillEllipse(w * 0.97, fy + h * 0.09, w * 0.35, h * 0.1);
  const fr = m * 0.016;
  const spots: [number, number, number][] = [[0.03, 0.04, 0xf27aa8], [0.08, 0.08, 0xffffff], [0.14, 0.11, 0xf27aa8], [0.9, 0.05, 0xffffff], [0.95, 0.09, 0xf27aa8], [0.86, 0.12, 0xffffff], [0.2, 0.13, 0xffffff]];
  for (const [fx, dy, col] of spots) flower(g, w * fx, fy + h * dy, fr, col);
}
