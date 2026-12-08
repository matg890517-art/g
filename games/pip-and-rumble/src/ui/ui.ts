// Buttons, panels and popups drawn in code: chunky toy-like pieces with a dark ink outline,
// a darker base under each button (it presses down into it) and a glossy top. Fredoka font.
import Phaser from "phaser";
import { audio } from "../game/audio";

export const FONT = "Fredoka";
export const INK = 0x2a1b38;
export const INK_CSS = "#2a1b38";
export const UI = {
  panel: 0x3a3474, panelIn: 0x2a2558, panelEdge: 0x5a52a8, text: "#ffffff", dim: "#d6d2ff", gold: "#ffd23f",
  green: 0x3ccf6e, blue: 0x4a8dff, orange: 0xff8a3d, grey: 0x6a6f96, red: 0xe0485a, purple: 0x8f6cf0, cream: 0xfff1d6,
};

/** Text with an ink outline, so it reads on any background. */
export function text(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = UI.text, weight = "600") {
  const t = scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: weight, align: "center" }).setOrigin(0.5);
  t.setStroke(INK_CSS, Math.max(3, Math.round(size / 5)));
  return t;
}
/** Plain text (no outline) for text on light panels. */
export function plain(scene: Phaser.Scene, x: number, y: number, s: string, size = 18, color = INK_CSS, weight = "600") {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: weight, align: "center" }).setOrigin(0.5);
}

function darker(c: number, f: number) {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  return (Math.round(r * f) << 16) | (Math.round(g * f) << 8) | Math.round(b * f);
}

/** The chunky shape every button uses: ink outline, darker base, body, gloss. */
export function chunk(g: Phaser.GameObjects.Graphics, w: number, h: number, color: number, pressed: boolean, r = Math.min(18, h / 2.6)) {
  const depth = Math.max(4, Math.round(h * 0.11));
  const o = pressed ? depth - 1 : 0;
  g.clear();
  g.fillStyle(0x000000, 0.25); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 6, w, h, r);
  g.fillStyle(INK, 1); g.fillRoundedRect(-w / 2 - 3, -h / 2 - 3 + o, w + 6, h + 6 - o, r + 3);
  g.fillStyle(darker(color, 0.62), 1); g.fillRoundedRect(-w / 2, -h / 2 + o, w, h - o, r);
  g.fillStyle(color, 1); g.fillRoundedRect(-w / 2, -h / 2 + o, w, h - depth, r);
  g.fillStyle(0xffffff, 0.28); g.fillRoundedRect(-w / 2 + 5, -h / 2 + 4 + o, w - 10, (h - depth) * 0.38, Math.max(4, r - 5));
  return o - depth / 2;
}

export interface Btn extends Phaser.GameObjects.Container { setEnabled(on: boolean): Btn; label: Phaser.GameObjects.Text; setLabel(s: string): Btn }

/** A chunky button with a label; presses down on touch. */
export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, color: number = UI.blue, size = 20): Btn {
  const c = scene.add.container(x, y) as Btn;
  const g = scene.add.graphics();
  const t = text(scene, 0, 0, label, size);
  let enabled = true;
  const draw = (pressed: boolean) => { const dy = chunk(g, w, h, enabled ? color : UI.grey, pressed); t.y = dy - 1; };
  draw(false);
  c.add([g, t]);
  c.label = t;
  c.setSize(w + 6, h + 6);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { if (enabled) draw(true); });
  c.on("pointerout", () => draw(false));
  c.on("pointerup", () => { draw(false); if (enabled) { audio.unlock(); audio.play("click"); onClick(); } });
  c.setEnabled = (on: boolean) => { enabled = on; draw(false); t.setAlpha(on ? 1 : 0.7); return c; };
  c.setLabel = (s: string) => { t.setText(s); return c; };
  return c;
}

export type Icon = "pause" | "hint" | "switch" | "coins" | "sound" | "back" | "music" | "play" | "restart" | "menu";

/** Draws an icon (white, with an ink edge) centred on 0,0 at radius r. */
export function drawIcon(g: Phaser.GameObjects.Graphics, icon: Icon, r: number, oy = 0, color = 0xffffff) {
  const pass = (col: number, grow: number) => {
    g.fillStyle(col, 1);
    const e = grow;
    if (icon === "pause") { g.fillRoundedRect(-r * 0.38 - e, -r * 0.42 + oy - e, r * 0.27 + 2 * e, r * 0.84 + 2 * e, 3); g.fillRoundedRect(r * 0.11 - e, -r * 0.42 + oy - e, r * 0.27 + 2 * e, r * 0.84 + 2 * e, 3); }
    if (icon === "play") { g.fillTriangle(-r * 0.3 - e, -r * 0.45 + oy - e * 1.4, -r * 0.3 - e, r * 0.45 + oy + e * 1.4, r * 0.5 + e * 1.6, oy); }
    if (icon === "hint") {
      g.fillCircle(0, -r * 0.12 + oy, r * 0.36 + e);
      g.fillRoundedRect(-r * 0.17 - e, r * 0.16 + oy - e, r * 0.34 + 2 * e, r * 0.3 + 2 * e, 2);
    }
    if (icon === "back") { g.fillTriangle(-r * 0.5 - e * 1.5, oy, r * 0.08 + e, -r * 0.45 + oy - e * 1.4, r * 0.08 + e, r * 0.45 + oy + e * 1.4); g.fillRect(0, -r * 0.14 + oy - e, r * 0.45 + e, r * 0.28 + 2 * e); }
    if (icon === "music") { g.fillCircle(-r * 0.18, r * 0.28 + oy, r * 0.2 + e); g.fillRect(-r * 0.02 - e, -r * 0.42 + oy - e, r * 0.12 + 2 * e, r * 0.72 + e); g.fillTriangle(r * 0.08, -r * 0.44 + oy - e, r * 0.46 + e, -r * 0.2 + oy, r * 0.08, -r * 0.06 + oy + e); }
    if (icon === "sound") { g.fillRect(-r * 0.46 - e, -r * 0.18 + oy - e, r * 0.26 + 2 * e, r * 0.36 + 2 * e); g.fillTriangle(-r * 0.26 - e, oy, r * 0.16 + e, -r * 0.46 + oy - e * 1.4, r * 0.16 + e, r * 0.46 + oy + e * 1.4); g.fillRect(r * 0.26 - e, -r * 0.22 + oy - e, r * 0.1 + 2 * e, r * 0.44 + 2 * e); }
    if (icon === "menu") { for (const yy of [-0.3, 0, 0.3]) g.fillRoundedRect(-r * 0.42 - e, yy * r - r * 0.08 + oy - e, r * 0.84 + 2 * e, r * 0.16 + 2 * e, 2); }
    if (icon === "switch") {
      g.fillTriangle(-r * 0.52 - e, -r * 0.16 + oy, -r * 0.1 + e, -r * 0.48 + oy - e, -r * 0.1 + e, r * 0.16 + oy + e);
      g.fillTriangle(r * 0.52 + e, r * 0.16 + oy, r * 0.1 - e, -r * 0.16 + oy - e, r * 0.1 - e, r * 0.48 + oy + e);
      g.fillRect(-r * 0.12 - e, -r * 0.26 + oy - e, r * 0.44 + 2 * e, r * 0.2 + 2 * e); g.fillRect(-r * 0.32 - e, r * 0.06 + oy - e, r * 0.44 + 2 * e, r * 0.2 + 2 * e);
    }
  };
  if (icon === "coins") {
    g.fillStyle(INK, 1); g.fillCircle(0, oy, r * 0.55 + 2.5);
    g.fillStyle(0xffc53d, 1); g.fillCircle(0, oy, r * 0.55);
    g.fillStyle(0xffe58a, 1); g.fillCircle(-r * 0.12, oy - r * 0.12, r * 0.3);
    g.fillStyle(0xd99a1e, 1); g.fillRect(-r * 0.07, oy - r * 0.26, r * 0.14, r * 0.52);
    return;
  }
  if (icon === "restart") {
    // a ring with an arrow head
    for (const [col, lw, e] of [[INK, r * 0.18 + 5, 2.5], [color, r * 0.18, 0]] as [number, number, number][]) {
      g.lineStyle(lw, col, 1); g.beginPath(); g.arc(0, oy, r * 0.36, -Math.PI * 0.35, Math.PI * 1.35); g.strokePath();
      g.fillStyle(col, 1); g.fillTriangle(r * 0.1 - e, -r * 0.62 + oy - e, r * 0.55 + e * 1.5, -r * 0.3 + oy, r * 0.1 - e, -r * 0.02 + oy + e);
    }
    return;
  }
  pass(INK, 2.5);
  pass(color, 0);
  if (icon === "hint") { g.fillStyle(INK, 1); g.fillRect(-r * 0.17, r * 0.27 + oy, r * 0.34, 2); }
}

/** A square icon button (pause, hint, sound...). */
export function iconButton(scene: Phaser.Scene, x: number, y: number, r: number, icon: Icon, onClick: () => void, color: number = UI.purple) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const ig = scene.add.graphics();
  const draw = (p: boolean) => { const dy = chunk(g, r * 2, r * 2, color, p, r * 0.5); ig.clear(); drawIcon(ig, icon, r * 0.95, dy); };
  draw(false);
  c.add([g, ig]);
  c.setSize(r * 2 + 6, r * 2 + 6);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => draw(true));
  c.on("pointerout", () => draw(false));
  c.on("pointerup", () => { draw(false); audio.unlock(); audio.play("click"); onClick(); });
  return c;
}

/** Panel shape: ink outline, body, lighter inner area. */
export function panelShape(g: Phaser.GameObjects.Graphics, w: number, h: number, color: number = UI.panel, r = 26) {
  g.fillStyle(0x000000, 0.35); g.fillRoundedRect(-w / 2 + 4, -h / 2 + 10, w, h, r);
  g.fillStyle(INK, 1); g.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, r + 4);
  g.fillStyle(darker(color, 0.7), 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
  g.fillStyle(color, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h - 8, r);
  g.fillStyle(UI.panelIn, 1); g.fillRoundedRect(-w / 2 + 14, -h / 2 + 50, w - 28, h - 72, r - 10);
  g.fillStyle(0xffffff, 0.08); g.fillRoundedRect(-w / 2 + 8, -h / 2 + 6, w - 16, 30, r - 8);
}

/** A popup: dims the screen, shows a panel with a ribbon title, returns the container to fill. */
export function popup(scene: Phaser.Scene, w: number, h: number, title: string, ribbon: number = UI.orange): Phaser.GameObjects.Container {
  const W = scene.scale.width, H = scene.scale.height;
  const root = scene.add.container(0, 0).setDepth(1000);
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x0a0618, 0.62).setInteractive();
  const s = Math.min(1, (W - 24) / (w + 20), (H - 24) / (h + 40));
  const panel = scene.add.container(W / 2, H / 2 + 10).setScale(s);
  const g = scene.add.graphics();
  panelShape(g, w, h);
  // ribbon with the title
  const t = text(scene, 0, -h / 2 - 2, title, 30, UI.text, "700");
  const rw = Math.max(220, t.width + 70), rh = 52;
  const rg = scene.add.graphics();
  rg.fillStyle(INK, 1); rg.fillTriangle(-rw / 2 - 24, -h / 2 + 8, -rw / 2 + 10, -h / 2 - 16, -rw / 2 + 10, -h / 2 + 30);
  rg.fillTriangle(rw / 2 + 24, -h / 2 + 8, rw / 2 - 10, -h / 2 - 16, rw / 2 - 10, -h / 2 + 30);
  rg.fillStyle(darker(ribbon, 0.6), 1); rg.fillTriangle(-rw / 2 - 17, -h / 2 + 8, -rw / 2 + 10, -h / 2 - 10, -rw / 2 + 10, -h / 2 + 24);
  rg.fillTriangle(rw / 2 + 17, -h / 2 + 8, rw / 2 - 10, -h / 2 - 10, rw / 2 - 10, -h / 2 + 24);
  chunk(rg, rw, rh, ribbon, false, 14);
  rg.y = -h / 2 + 2;
  t.y = -h / 2 - 2;
  panel.add([g, rg, t]);
  root.add([dim, panel]);
  (root as unknown as { panel: Phaser.GameObjects.Container }).panel = panel;
  panel.setScale(s * 0.8); panel.setAlpha(0);
  scene.tweens.add({ targets: panel, scale: s, alpha: 1, duration: 220, ease: "Back.Out" });
  return root;
}
export function panelOf(p: Phaser.GameObjects.Container) { return (p as unknown as { panel: Phaser.GameObjects.Container }).panel; }

/** Short message near the top of the screen. */
export function toast(scene: Phaser.Scene, s: string, ms = 2200) {
  const W = scene.scale.width;
  const c = scene.add.container(W / 2, 92).setDepth(2000);
  const t = text(scene, 0, 0, s, 17, UI.text, "600").setWordWrapWidth(Math.min(620, W - 60));
  const g = scene.add.graphics();
  const w = t.width + 34, h = t.height + 16;
  g.fillStyle(INK, 0.92); g.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
  g.lineStyle(2, UI.panelEdge, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
  c.add([g, t]);
  c.setAlpha(0).setY(80);
  scene.tweens.add({ targets: c, alpha: 1, y: 92, duration: 180 });
  scene.tweens.add({ targets: c, alpha: 0, delay: ms, duration: 400, onComplete: () => c.destroy() });
  return c;
}

/** A star shape (for HUD, cards and popups): ink edge, gold body, shine. */
export function star(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color = 0xffd23f, edge = true) {
  const pts = (rr: number, dx = 0, dy = 0) => {
    const p: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? rr * 0.48 : rr; p.push(new Phaser.Math.Vector2(cx + dx + Math.cos(a) * q, cy + dy + Math.sin(a) * q)); }
    return p;
  };
  if (edge) { g.fillStyle(INK, 1); g.fillPoints(pts(r + Math.max(2.5, r * 0.16)), true); }
  g.fillStyle(darker(color, 0.75), 1); g.fillPoints(pts(r), true);
  g.fillStyle(color, 1); g.fillPoints(pts(r * 0.86, -r * 0.03, -r * 0.06), true);
  g.fillStyle(0xffffff, 0.55); g.fillEllipse(cx - r * 0.22, cy - r * 0.2, r * 0.32, r * 0.2);
}
