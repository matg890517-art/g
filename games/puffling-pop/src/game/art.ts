import Phaser from "phaser";

/** Bubble colours: red, green, blue, yellow, purple. */
export const BUBBLE_HEX = [0xe8453c, 0x43b649, 0x3a8ee6, 0xf5c330, 0x9b59d0];
export const UI = {
  ink: 0x24324a,
  cream: 0xfff6e4,
  panel: 0xfff1d6,
  border: 0x3a8ee6,
  green: 0x3fb950,
  orange: 0xf2913d,
  grey: 0x9aa4b2,
  blue: 0x3a8ee6,
  gold: 0xf5c330,
  sky1: 0x9fd8f5,
  sky2: 0xffd9a0,
  sea: 0x3f8fc4,
  cliff: 0x6fae5a,
} as const;
export const FONT = '"Baloo 2", "Trebuchet MS", sans-serif';

/** Texture size for one bubble (diameter in texture pixels). Sprites are scaled to the field. */
export const BUBBLE_TEX = 128;

function shade(hex: number, f: number): number {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  const m = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return (m(r) << 16) | (m(g) << 8) | m(b);
}

/**
 * Placeholder art drawn in code. When the ChatGPT PNGs arrive they are loaded under the same
 * texture keys in BootScene and these are skipped.
 */
export function makeTextures(scene: Phaser.Scene): void {
  const S = BUBBLE_TEX, C = S / 2, R = S / 2 - 3;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const tex = (key: string, w: number, h: number) => {
    if (!scene.textures.exists(key)) g.generateTexture(key, w, h);
    g.clear();
  };

  BUBBLE_HEX.forEach((hex, i) => {
    g.fillStyle(shade(hex, -0.35), 1).fillCircle(C, C, R);
    g.fillStyle(hex, 1).fillCircle(C, C, R - 5);
    g.fillStyle(shade(hex, 0.18), 1).fillCircle(C - 6, C - 6, R - 16);
    g.fillStyle(hex, 1).fillCircle(C + 4, C + 4, R - 20);
    g.fillStyle(0xffffff, 0.75).fillEllipse(C - 20, C - 24, 30, 18);
    g.fillStyle(0xffffff, 0.5).fillCircle(C + 24, C + 22, 5);
    tex(`b${i}`, S, S);
  });

  // Stone.
  g.fillStyle(0x5d6470, 1).fillCircle(C, C, R);
  g.fillStyle(0x8a919c, 1).fillCircle(C, C, R - 5);
  g.fillStyle(0xa3aab4, 1).fillCircle(C - 8, C - 8, R - 22);
  g.fillStyle(0x6b727d, 1);
  [[-20, 18, 5], [16, -22, 4], [24, 14, 6], [-6, 30, 3], [-30, -6, 4]].forEach(([x, y, r]) => g.fillCircle(C + x, C + y, r));
  g.lineStyle(4, 0x5d6470, 1).beginPath().moveTo(C - 10, C - 36).lineTo(C - 2, C - 14).lineTo(C + 14, C - 6).strokePath();
  tex("stone", S, S);

  // Ice shell (laid over a colour bubble).
  g.fillStyle(0xdff4ff, 0.55).fillCircle(C, C, R);
  g.lineStyle(6, 0xffffff, 0.95).strokeCircle(C, C, R - 3);
  g.lineStyle(3, 0xffffff, 0.9);
  g.beginPath().moveTo(C - 34, C - 10).lineTo(C - 14, C - 2).lineTo(C - 18, C + 20).strokePath();
  g.beginPath().moveTo(C + 30, C - 26).lineTo(C + 12, C - 8).lineTo(C + 26, C + 12).strokePath();
  g.fillStyle(0xffffff, 0.9).fillEllipse(C - 22, C - 30, 26, 12);
  tex("ice", S, S);

  // Puffling face (laid over a colour bubble).
  drawPuffling(g, C, C + 4, 1);
  tex("puff", S, S);
  drawPuffling(g, C, C, 1, true);
  tex("puffFly", S, S);

  // Aim dot, ghost ring, sparkle, shard.
  g.fillStyle(0xffffff, 1).fillCircle(16, 16, 12);
  tex("dot", 32, 32);
  g.lineStyle(8, 0xffffff, 0.9).strokeCircle(C, C, R - 6);
  tex("ghost", S, S);
  g.fillStyle(0xffffff, 1).fillCircle(16, 16, 10);
  tex("spark", 32, 32);
  g.fillStyle(0xe6f7ff, 1).fillTriangle(0, 30, 14, 0, 24, 26);
  tex("shard", 24, 32);

  // Stars and coin.
  drawStar(g, 64, 64, 58, 26, UI.gold, 0xc98a12);
  tex("star", 128, 128);
  drawStar(g, 64, 64, 58, 26, 0xd9d2c3, 0xb4ab98);
  tex("starEmpty", 128, 128);
  g.fillStyle(0xc98a12, 1).fillCircle(64, 64, 60);
  g.fillStyle(UI.gold, 1).fillCircle(64, 64, 50);
  g.fillStyle(0xffe27a, 1).fillCircle(56, 56, 30);
  g.fillStyle(UI.gold, 1).fillCircle(64, 64, 26);
  g.lineStyle(8, 0xc98a12, 1).strokeCircle(64, 64, 26);
  tex("coin", 128, 128);

  // Launcher: a clam shell.
  g.fillStyle(0xd9a066, 1).fillEllipse(120, 150, 230, 70);
  g.fillStyle(0xf2c38b, 1).slice(120, 140, 110, Math.PI, 0, false).fillPath();
  g.lineStyle(6, 0xc98a4f, 1);
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (i * Math.PI) / 8;
    g.beginPath().moveTo(120, 140).lineTo(120 + Math.cos(a) * 108, 140 + Math.sin(a) * 108).strokePath();
  }
  g.lineStyle(8, 0xb5773d, 1).strokeCircle(120, 100, 52);
  g.fillStyle(0x7a5536, 1).fillRect(20, 168, 200, 22);
  g.fillStyle(0x8c99a6, 1).fillEllipse(120, 186, 240, 34);
  tex("launcher", 240, 200);

  drawMama(g, 0);
  tex("mama", 200, 280);
  drawMama(g, 1);
  tex("mamaHappy", 200, 280);
  drawMama(g, 2);
  tex("mamaSad", 200, 280);

  // Fallbacks for the SVG art (tools/make-svg-art.ts): fire, fish, rainbow, long-aim icon.
  g.fillStyle(0x1c1022, 1).fillCircle(C, C, R);
  g.fillStyle(0x3a2340, 1).fillCircle(C, C, R - 6);
  g.fillStyle(0xff8a1f, 1).fillTriangle(C - 22, C + 28, C + 22, C + 28, C + 4, C - 34);
  g.fillStyle(0xffd84a, 1).fillTriangle(C - 11, C + 28, C + 11, C + 28, C + 2, C - 6);
  g.lineStyle(4, 0xe2431c, 1).strokeCircle(C, C, R - 2);
  tex("fire", S, S);
  g.fillStyle(0xcfe9ff, 0.7).fillCircle(C, C, R);
  g.lineStyle(4, 0x7fb4e6, 1).strokeCircle(C, C, R - 2);
  g.fillStyle(0xff9a3c, 1).fillEllipse(C - 4, C, 62, 40).fillTriangle(C + 24, C, C + 44, C - 18, C + 44, C + 18);
  g.fillStyle(0x46c43a, 1).fillCircle(C + 34, C + 32, 18);
  tex("fish", S, S);
  BUBBLE_HEX.forEach((hex, i) => g.fillStyle(hex, 1).slice(C, C, R, (i / 5) * Math.PI * 2, ((i + 1) / 5) * Math.PI * 2, false).fillPath());
  g.fillStyle(0xffffff, 0.8).fillCircle(C, C, 20);
  tex("b5", S, S);
  g.fillStyle(0xffffff, 1);
  for (let i = 0; i < 6; i++) g.fillCircle(34 + i * 11, 110 - i * 8, 6).fillCircle(96 - i * 10, 64 - i * 8, 5);
  tex("icAim", S, S);

  // Panel and button pieces (stretched with nine-slice-like drawing in ui.ts, so only a dimmer here).
  g.fillStyle(0x000000, 1).fillRect(0, 0, 8, 8);
  tex("px", 8, 8);
  g.destroy();
}

function drawStar(g: Phaser.GameObjects.Graphics, cx: number, cy: number, ro: number, ri: number, fill: number, edge: number): void {
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  g.fillStyle(edge, 1).fillPoints(pts as Phaser.Math.Vector2[], true);
  const inner = pts.map((p) => ({ x: cx + (p.x - cx) * 0.8, y: cy + (p.y - cy) * 0.8 }));
  g.fillStyle(fill, 1).fillPoints(inner as Phaser.Math.Vector2[], true);
}

function drawPuffling(g: Phaser.GameObjects.Graphics, cx: number, cy: number, s: number, flying = false): void {
  const brown = 0x6e6259, light = 0xb8aea4;
  if (flying) {
    g.fillStyle(brown, 1).fillEllipse(cx - 34 * s, cy + 4 * s, 34 * s, 16 * s);
    g.fillStyle(brown, 1).fillEllipse(cx + 34 * s, cy + 4 * s, 34 * s, 16 * s);
  }
  g.fillStyle(brown, 1).fillCircle(cx, cy, 34 * s);
  g.fillStyle(light, 1).fillEllipse(cx, cy + 8 * s, 46 * s, 40 * s);
  g.fillStyle(0xffffff, 1).fillEllipse(cx - 12 * s, cy - 4 * s, 18 * s, 20 * s).fillEllipse(cx + 12 * s, cy - 4 * s, 18 * s, 20 * s);
  g.fillStyle(0x1d1d24, 1).fillCircle(cx - 11 * s, cy - 2 * s, 6.5 * s).fillCircle(cx + 11 * s, cy - 2 * s, 6.5 * s);
  g.fillStyle(0xffffff, 1).fillCircle(cx - 9 * s, cy - 5 * s, 2.2 * s).fillCircle(cx + 13 * s, cy - 5 * s, 2.2 * s);
  g.fillStyle(0x2f2a2a, 1).fillTriangle(cx - 6 * s, cy + 8 * s, cx + 6 * s, cy + 8 * s, cx, cy + 18 * s);
  if (flying) g.fillStyle(0xff8f6b, 0.7).fillCircle(cx - 22 * s, cy + 8 * s, 5 * s).fillCircle(cx + 22 * s, cy + 8 * s, 5 * s);
}

/** mood: 0 idle, 1 happy (wings up), 2 sad. */
function drawMama(g: Phaser.GameObjects.Graphics, mood: number): void {
  const cx = 100;
  // Feet.
  g.fillStyle(0xf08a24, 1).fillEllipse(cx - 24, 268, 40, 14).fillEllipse(cx + 24, 268, 40, 14);
  // Wings.
  g.fillStyle(0x15171c, 1);
  if (mood === 1) {
    g.fillTriangle(cx - 52, 170, cx - 96, 70, cx - 40, 130);
    g.fillTriangle(cx + 52, 170, cx + 96, 70, cx + 40, 130);
  } else if (mood === 2) {
    g.fillEllipse(cx - 56, 210, 26, 80).fillEllipse(cx + 56, 210, 26, 80);
  } else {
    g.fillEllipse(cx - 58, 190, 28, 90).fillEllipse(cx + 58, 190, 28, 90);
  }
  // Body and belly.
  g.fillStyle(0x15171c, 1).fillEllipse(cx, 190, 120, 160);
  g.fillStyle(0xffffff, 1).fillEllipse(cx, 205, 84, 120);
  // Head.
  g.fillStyle(0x15171c, 1).fillCircle(cx, 82, 52);
  g.fillStyle(0xf1f1f1, 1).fillEllipse(cx - 18, 88, 46, 56).fillEllipse(cx + 18, 88, 46, 56);
  // Beak: striped.
  g.fillStyle(0xe8453c, 1).fillTriangle(cx - 2, 80, cx + 54, 104, cx - 2, 124);
  g.fillStyle(0xf5c330, 1).fillTriangle(cx - 2, 86, cx + 22, 96, cx - 2, 118);
  g.fillStyle(0x5c6778, 1).fillRect(cx - 6, 82, 8, 40);
  // Eyes.
  const eyeY = mood === 2 ? 78 : 74;
  g.fillStyle(0x1d1d24, 1).fillCircle(cx - 22, eyeY, 7).fillCircle(cx + 14, eyeY, 7);
  g.fillStyle(0xffffff, 1).fillCircle(cx - 20, eyeY - 2, 2.5).fillCircle(cx + 16, eyeY - 2, 2.5);
  if (mood === 2) g.fillStyle(0x7fc7ff, 1).fillEllipse(cx - 28, eyeY + 14, 8, 12);
}
