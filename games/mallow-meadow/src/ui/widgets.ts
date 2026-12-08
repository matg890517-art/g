/**
 * UI building blocks. Every visual is a raster from the art pack (ui atlas), positioned and scaled;
 * the only things drawn in code are text labels (Fredoka), as the art prompt requires.
 */
import Phaser from "phaser";
import { sound } from "../audio/sound";

export const FONT = "Fredoka";
export const INK = "#4a2a22"; // dark brown body text
export const NAVY = "#1f4e79"; // settings / pause labels
export const BERRY_INK = "#6b2140"; // cream button labels

export interface TextOpts {
  size: number;
  color?: string;
  weight?: 500 | 600 | 700;
  stroke?: string;
  strokeW?: number;
  shadow?: string;
  shadowY?: number;
  align?: "left" | "center" | "right";
  originX?: number;
  wrap?: number;
}

export function text(scene: Phaser.Scene, x: number, y: number, str: string, o: TextOpts): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${Math.round(o.size)}px`,
    fontStyle: String(o.weight ?? 600),
    color: o.color ?? INK,
    align: o.align ?? "center",
    stroke: o.stroke,
    strokeThickness: o.stroke ? (o.strokeW ?? Math.max(2, Math.round(o.size / 9))) : 0,
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
    padding: { x: 4, y: 4 },
  });
  t.setOrigin(o.originX ?? 0.5, 0.5);
  if (o.shadow) t.setShadow(0, o.shadowY ?? Math.max(2, Math.round(o.size / 16)), o.shadow, 0, !!o.stroke, true);
  return t;
}

/** Makes any game object behave as a button: press scale, sound, click on release inside. */
export function pressable(obj: Phaser.GameObjects.Container | Phaser.GameObjects.Image, onClick: () => void, hit?: { w: number; h: number }) {
  if (hit) obj.setSize(hit.w, hit.h);
  obj.setInteractive({ useHandCursor: true });
  const base = { sx: obj.scaleX, sy: obj.scaleY };
  let down = false;
  obj.on("pointerdown", () => {
    down = true;
    base.sx = obj.scaleX; base.sy = obj.scaleY;
    obj.setScale(base.sx * 0.95, base.sy * 0.95);
  });
  const release = (fire: boolean) => {
    if (!down) return;
    down = false;
    obj.setScale(base.sx, base.sy);
    if (fire) { sound.unlock(); sound.play("tap"); onClick(); }
  };
  obj.on("pointerup", () => release(true));
  obj.on("pointerout", () => release(false));
  return obj;
}

export type ButtonKind = "primary" | "blue" | "lavender" | "cream";
const BTN: Record<ButtonKind, { frame: string; cap: number; srcH: number; label: string; stroke?: string }> = {
  primary: { frame: "ui-btn-primary-green", cap: 64, srcH: 116, label: "#fffaf0", stroke: "#3d7a1f" },
  blue: { frame: "ui-btn-secondary-blue", cap: 52, srcH: 93, label: "#ffffff", stroke: "#1d5f99" },
  lavender: { frame: "ui-btn-secondary-lavender", cap: 52, srcH: 91, label: "#ffffff", stroke: "#6347a6" },
  cream: { frame: "ui-btn-secondary-cream", cap: 52, srcH: 91, label: BERRY_INK },
};

export interface Button extends Phaser.GameObjects.Container { label?: Phaser.GameObjects.Text; setLabel(s: string): void }

/**
 * A pill button from the pack's 3-slice button bodies, scaled uniformly so the rounded caps keep
 * their shape. `icon` is an optional ui atlas frame shown before the label.
 */
export function button(scene: Phaser.Scene, x: number, y: number, kind: ButtonKind, w: number, h: number, label: string, onClick: () => void,
  opts: { fontSize?: number; icon?: string; iconSize?: number; coinIcon?: boolean } = {}): Button {
  const def = BTN[kind];
  const s = h / def.srcH;
  const body = scene.add.nineslice(0, 0, "ui", def.frame, w / s, def.srcH, def.cap, def.cap, 0, 0).setScale(s);
  const c = scene.add.container(x, y, [body]) as Button;
  const fs = opts.fontSize ?? h * 0.42;
  const children: Phaser.GameObjects.GameObject[] = [];
  let icon: Phaser.GameObjects.Image | null = null;
  if (opts.icon) {
    icon = scene.add.image(0, 0, "ui", opts.icon);
    const isz = opts.iconSize ?? h * 0.55;
    icon.setScale(isz / Math.max(icon.width, icon.height));
    children.push(icon);
  }
  const t = text(scene, 0, -h * 0.02, label, { size: fs, color: def.label, weight: 700, stroke: def.stroke, strokeW: def.stroke ? Math.max(3, fs / 8) : 0, shadow: def.stroke ? "rgba(0,0,0,0.22)" : undefined });
  children.push(t);
  c.add(children);
  c.label = t;
  const place = () => {
    if (!icon) return;
    const gap = h * 0.12;
    const total = icon.displayWidth + gap + t.width - 8;
    icon.x = -total / 2 + icon.displayWidth / 2;
    t.x = icon.x + icon.displayWidth / 2 + gap + (t.width - 8) / 2;
  };
  place();
  c.setLabel = (str: string) => { t.setText(str); place(); };
  pressable(c, onClick, { w, h });
  return c;
}

/** Round icon button (pause, settings, close, home, map, music, sound). */
export function iconButton(scene: Phaser.Scene, x: number, y: number, frame: string, size: number, onClick: () => void): Phaser.GameObjects.Image {
  const img = scene.add.image(x, y, "ui", frame);
  img.setScale(size / img.width);
  pressable(img, onClick);
  return img;
}

/** Cream panel (9-slice, corners 60 px at design size). */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, frame = "ui-panel-cream-9slice", inset = 60) {
  return scene.add.nineslice(x, y, "ui", frame, w, h, inset, inset, inset, inset);
}

/** Inner card (9-slice, corners 40). */
export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
  return scene.add.nineslice(x, y, "ui", "ui-card-objective", w, h, 40, 40, 40, 40);
}

/** Strawberry ribbon header with its title drawn in code. Scaled uniformly to the requested width. */
export function ribbon(scene: Phaser.Scene, x: number, y: number, w: number, title: string, fontSize?: number) {
  const img = scene.add.image(0, 0, "ui", "ui-ribbon-header-blank");
  img.setScale(w / img.width);
  const fs = fontSize ?? img.displayHeight * 0.4;
  const t = text(scene, 0, -img.displayHeight * 0.1, title, { size: fs, color: "#fff7ea", weight: 700, stroke: "#c4506a", strokeW: Math.max(2, fs / 14), shadow: "rgba(110,30,50,0.45)", shadowY: Math.max(2, fs / 14) });
  // Long titles shrink to stay inside the ribbon body.
  const maxW = img.displayWidth * 0.66;
  if (t.width > maxW) t.setScale(maxW / t.width);
  return scene.add.container(x, y, [img, t]);
}

/** Coin counter pill (coin raster + number in code). */
export function coinPill(scene: Phaser.Scene, x: number, y: number, h: number, value: string, onClick?: () => void) {
  const s = h / 108;
  const w = 290;
  const body = scene.add.nineslice(0, 0, "ui", "ui-pill-counter", w / s, 108, 60, 60, 0, 0).setScale(s);
  const coin = scene.add.image(-w / 2 + h * 0.42, 0, "ui", "ui-coin");
  coin.setScale((h * 0.92) / coin.height);
  const t = text(scene, -w / 2 + h * 0.95, 0, value, { size: h * 0.46, weight: 600, color: INK, originX: 0 });
  const c = scene.add.container(x, y, [body, coin, t]);
  if (onClick) pressable(c, onClick, { w, h });
  return { c, t, w };
}

export function fitImage(img: Phaser.GameObjects.Image, size: number) {
  img.setScale(size / Math.max(img.width, img.height));
  return img;
}

/** Promise wrapper around a tween. */
export function tween(scene: Phaser.Scene, cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
  return new Promise((res) => { scene.tweens.add({ ...cfg, onComplete: () => res() }); });
}

export const wait = (scene: Phaser.Scene, ms: number) => new Promise<void>((res) => scene.time.delayedCall(ms, res));
