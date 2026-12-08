import Phaser from "phaser";
import { COL } from "./draw";
import { sfx } from "./audio";

export const FONT = "'Baloo 2', 'Trebuchet MS', sans-serif";

export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size = 24, color = "#1d1b22", weight = "700"): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: weight, align: "center" });
  t.setResolution(Math.min(2, window.devicePixelRatio || 1));
  return t;
}

export interface Button extends Phaser.GameObjects.Container {
  label: Phaser.GameObjects.Text;
  bg: Phaser.GameObjects.Graphics;
  setEnabled(on: boolean): Button;
  w: number;
  h: number;
}

/** A paper-and-ink button. */
export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: { fill?: number; color?: string; size?: number } = {}): Button {
  const c = scene.add.container(x, y) as Button;
  const bg = scene.add.graphics();
  const fill = opts.fill ?? COL.paper;
  const draw = (hover: boolean, enabled: boolean) => {
    bg.clear();
    bg.fillStyle(COL.ink, enabled ? 1 : 0.4);
    bg.fillRoundedRect(-w / 2 + 3, -h / 2 + 4, w, h, 14);
    bg.fillStyle(enabled ? (hover ? 0xfff6e0 : fill) : 0xcfc6b2, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.lineStyle(3, COL.ink, enabled ? 1 : 0.4);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
  };
  draw(false, true);
  const t = txt(scene, 0, 0, label, opts.size ?? Math.min(28, h * 0.45), opts.color ?? "#1d1b22").setOrigin(0.5);
  c.add([bg, t]);
  c.label = t;
  c.bg = bg;
  c.w = w;
  c.h = h;
  c.setSize(w, h);
  let enabled = true;
  c.setInteractive({ useHandCursor: true });
  c.on("pointerover", () => enabled && draw(true, true));
  c.on("pointerout", () => draw(false, enabled));
  c.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
    ev?.stopPropagation?.();
    if (!enabled) return;
    sfx.unlock();
    sfx.click();
    onClick();
  });
  c.setEnabled = (on: boolean) => {
    enabled = on;
    draw(false, on);
    t.setAlpha(on ? 1 : 0.5);
    return c;
  };
  return c;
}

/** A dim layer that eats clicks, for popups. */
export function dimmer(scene: Phaser.Scene, w: number, h: number, alpha = 0.55): Phaser.GameObjects.Rectangle {
  const r = scene.add.rectangle(0, 0, w, h, COL.ink, alpha).setOrigin(0).setInteractive();
  r.on("pointerdown", (_p: any, _x: any, _y: any, ev: Phaser.Types.Input.EventData) => ev?.stopPropagation?.());
  return r;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(COL.ink, 1);
  g.fillRoundedRect(x - w / 2 + 5, y - h / 2 + 6, w, h, 22);
  g.fillStyle(COL.paper, 1);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 22);
  g.lineStyle(4, COL.ink, 1);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 22);
  return g;
}

export function coinIcon(scene: Phaser.Scene, x: number, y: number, r = 11): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(COL.gold, 1);
  g.fillCircle(x, y, r);
  g.lineStyle(2.5, COL.goldDark, 1);
  g.strokeCircle(x, y, r);
  g.lineStyle(2, COL.goldDark, 1);
  g.strokeCircle(x, y, r * 0.55);
  return g;
}

export function isTouch(): boolean {
  return (navigator.maxTouchPoints ?? 0) > 0 && window.matchMedia?.("(pointer: coarse)").matches;
}
