// Buttons, panels and popups drawn in code (Fredoka font, rounded shapes).
import Phaser from "phaser";
import { audio } from "../game/audio";

export const FONT = "Fredoka";
export const UI = { panel: 0x1e2546, panelEdge: 0x3c4780, text: "#ffffff", dim: "#aab3dd", gold: "#ffd23f", green: 0x3ddc84, blue: 0x4a7dff, orange: 0xf08a2c, grey: 0x4a5275, red: 0xe0485a };

export function text(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = UI.text, weight = "600") {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: weight, align: "center" }).setOrigin(0.5);
}

export interface Btn extends Phaser.GameObjects.Container { setEnabled(on: boolean): Btn; label: Phaser.GameObjects.Text; setLabel(s: string): Btn }

/** A rounded button. `icon` draws a small symbol instead of / before the label. */
export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, color: number = UI.blue, size = 20): Btn {
  const c = scene.add.container(x, y) as Btn;
  const g = scene.add.graphics();
  const draw = (pressed: boolean, enabled: boolean) => {
    g.clear();
    const col = enabled ? color : UI.grey;
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, Math.min(16, h / 2));
    g.fillStyle(col, 1); g.fillRoundedRect(-w / 2, -h / 2 + (pressed ? 3 : 0), w, h - 2, Math.min(16, h / 2));
    g.fillStyle(0xffffff, pressed ? 0.05 : 0.15); g.fillRoundedRect(-w / 2 + 4, -h / 2 + (pressed ? 5 : 2), w - 8, h * 0.35, Math.min(12, h / 3));
  };
  let enabled = true;
  draw(false, true);
  const t = text(scene, 0, -1, label, size);
  c.add([g, t]);
  c.label = t;
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { if (enabled) { draw(true, enabled); t.y = 2; } });
  c.on("pointerout", () => { draw(false, enabled); t.y = -1; });
  c.on("pointerup", () => { draw(false, enabled); t.y = -1; if (enabled) { audio.unlock(); audio.play("click"); onClick(); } });
  c.setEnabled = (on: boolean) => { enabled = on; draw(false, on); t.setAlpha(on ? 1 : 0.6); return c; };
  c.setLabel = (s: string) => { t.setText(s); return c; };
  return c;
}

/** A small round icon button (pause, hint, sound...). Icons are drawn in code. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, r: number, icon: "pause" | "hint" | "switch" | "coins" | "sound" | "back" | "music", onClick: () => void, color: number = UI.panelEdge) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (p: boolean) => {
    g.clear();
    g.fillStyle(0x000000, 0.35); g.fillCircle(0, 3, r);
    g.fillStyle(color, 1); g.fillCircle(0, p ? 2 : 0, r);
    g.fillStyle(0xffffff, 1);
    const o = p ? 2 : 0;
    if (icon === "pause") { g.fillRoundedRect(-r * 0.35, -r * 0.4 + o, r * 0.25, r * 0.8, 2); g.fillRoundedRect(r * 0.1, -r * 0.4 + o, r * 0.25, r * 0.8, 2); }
    if (icon === "hint") { g.fillCircle(0, -r * 0.12 + o, r * 0.38); g.fillRect(-r * 0.18, r * 0.2 + o, r * 0.36, r * 0.32); g.fillStyle(color); g.fillRect(-r * 0.18, r * 0.32 + o, r * 0.36, r * 0.06); }
    if (icon === "switch") { g.fillTriangle(-r * 0.5, -r * 0.15 + o, -r * 0.1, -r * 0.45 + o, -r * 0.1, r * 0.15 + o); g.fillTriangle(r * 0.5, r * 0.15 + o, r * 0.1, -r * 0.15 + o, r * 0.1, r * 0.45 + o); g.fillRect(-r * 0.1, -r * 0.25 + o, r * 0.4, r * 0.2); g.fillRect(-r * 0.3, r * 0.05 + o, r * 0.4, r * 0.2); }
    if (icon === "coins") { g.fillStyle(0xffd23f); g.fillCircle(0, o, r * 0.5); g.fillStyle(0xb8860b); g.fillCircle(0, o, r * 0.3); }
    if (icon === "back") { g.fillTriangle(-r * 0.45, o, r * 0.1, -r * 0.4 + o, r * 0.1, r * 0.4 + o); g.fillRect(0, -r * 0.13 + o, r * 0.4, r * 0.26); }
    if (icon === "music") { g.fillCircle(-r * 0.18, r * 0.28 + o, r * 0.2); g.fillRect(-r * 0.02, -r * 0.42 + o, r * 0.1, r * 0.72); g.fillTriangle(r * 0.08, -r * 0.42 + o, r * 0.42, -r * 0.2 + o, r * 0.08, -r * 0.1 + o); }
    if (icon === "sound") { g.fillRect(-r * 0.45, -r * 0.18 + o, r * 0.25, r * 0.36); g.fillTriangle(-r * 0.25, o, r * 0.15, -r * 0.45 + o, r * 0.15, r * 0.45 + o); }
  };
  draw(false);
  c.add(g);
  c.setSize(r * 2, r * 2);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => draw(true));
  c.on("pointerout", () => draw(false));
  c.on("pointerup", () => { draw(false); audio.unlock(); audio.play("click"); onClick(); });
  return c;
}

/** A popup: dims the screen, shows a panel, returns the container to fill. Width/height in screen px. */
export function popup(scene: Phaser.Scene, w: number, h: number, title: string): Phaser.GameObjects.Container {
  const W = scene.scale.width, H = scene.scale.height;
  const root = scene.add.container(0, 0).setDepth(1000);
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x05070f, 0.6).setInteractive();
  const s = Math.min(1, (W - 24) / w, (H - 24) / h);
  const panel = scene.add.container(W / 2, H / 2).setScale(s);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35); g.fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 22);
  g.fillStyle(UI.panel, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 22);
  g.lineStyle(4, UI.panelEdge, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 22);
  panel.add([g, text(scene, 0, -h / 2 + 36, title, 30, UI.text, "700")]);
  root.add([dim, panel]);
  (root as unknown as { panel: Phaser.GameObjects.Container }).panel = panel;
  panel.setScale(s * 0.85); panel.setAlpha(0);
  scene.tweens.add({ targets: panel, scale: s, alpha: 1, duration: 160, ease: "Back.Out" });
  return root;
}
export function panelOf(p: Phaser.GameObjects.Container) { return (p as unknown as { panel: Phaser.GameObjects.Container }).panel; }

/** Short message at the top of the screen. */
export function toast(scene: Phaser.Scene, s: string, ms = 2200) {
  const t = text(scene, scene.scale.width / 2, 90, s, 18).setDepth(2000).setBackgroundColor("#000000aa").setPadding(12, 6, 12, 6);
  scene.tweens.add({ targets: t, alpha: 0, delay: ms, duration: 400, onComplete: () => t.destroy() });
}
