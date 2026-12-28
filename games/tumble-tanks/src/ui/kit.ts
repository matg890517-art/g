/**
 * UI kit on the production art: text, buttons (sliced kit buttons), round icon buttons (kit badges),
 * popup panels (sliced kit panel with a coloured title band), stars, dim layer.
 * Every button is at least 64 px on a phone.
 */
import { dpr } from "./dpr";
import Phaser from "phaser";
import { sfx } from "../audio/sfx";
import { buttonKey, INSETS, nine, panelKey, size, type ArtColor } from "../art/art";

export const FONT = "'Baloo 2', 'Trebuchet MS', sans-serif";

export const C = {
  ink: 0x1a2240,
  inkS: "#1a2240",
  paper: 0xfdf8ec,
  paperS: "#fdf8ec",
  green: 0x58b04a,
  greenD: 0x2f7a2a,
  orange: 0xf29b38,
  orangeD: 0xb8661a,
  red: 0xe0523a,
  redD: 0x9c2d1c,
  blue: 0x4a8ad8,
  blueD: 0x2a5a9c,
  gold: 0xffc93a,
  grey: 0x9aa0ad,
  greyD: 0x5d6475,
  white: 0xffffff,
};

/** Old colour numbers → kit colour names. */
function artColor(c: number | ArtColor | undefined, def: ArtColor = "green"): ArtColor {
  if (c === undefined) return def;
  if (typeof c === "string") return c;
  switch (c) {
    case C.orange:
      return "orange";
    case C.blue:
      return "blue";
    case C.red:
      return "red";
    case C.gold:
      return "gold";
    case C.grey:
      return "grey";
    default:
      return "green";
  }
}

export interface TextOpts {
  size?: number;
  color?: string;
  weight?: string;
  stroke?: number;
  align?: "left" | "center" | "right";
  wrap?: number;
}

export function text(s: Phaser.Scene, x: number, y: number, str: string, o: TextOpts = {}): Phaser.GameObjects.Text {
  const t = s.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${o.size ?? 24}px`,
    color: o.color ?? "#ffffff",
    fontStyle: o.weight ?? "800",
    align: o.align ?? "center",
    wordWrap: o.wrap ? { width: o.wrap } : undefined,
  });
  t.setOrigin(0.5);
  if (o.stroke !== 0) t.setStroke(C.inkS, o.stroke ?? Math.max(3, Math.round((o.size ?? 24) / 6)));
  return t;
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  color?: number | ArtColor;
  /** Unused (kept for old calls). */
  dark?: number;
  label?: string;
  /** Text glyph before the label, or a texture key ("icons/…", "ui/coin") drawn as a picture. */
  icon?: string;
  size?: number;
  disabled?: boolean;
  /** Fires on pointer down instead of up (game controls). */
  onDown?: boolean;
}

export type Button = Phaser.GameObjects.Container & {
  setLabel(s: string): void;
  setDisabled(d: boolean): void;
  isDisabled(): boolean;
};

/** A kit button stretched to w × h with a label. `fn` runs on release (or press, with onDown). */
export function button(s: Phaser.Scene, x: number, y: number, o: ButtonOpts, fn: () => void): Button {
  const w = o.w ?? 220;
  const h = o.h ?? 72;
  const c = s.add.container(x, y) as Button;
  const col = artColor(o.color);
  let disabled = !!o.disabled;
  const cs = h / size("ui/buttons/green_normal").h;
  let normal: Phaser.GameObjects.Container;
  let pressed: Phaser.GameObjects.Container;
  const build = () => {
    normal?.destroy(true);
    pressed?.destroy(true);
    const cc = disabled ? "grey" : col;
    normal = nine(s, 0, 0, buttonKey(cc, false), w, h, INSETS.button, cs);
    pressed = nine(s, 0, 0, buttonKey(cc, true), w, h, INSETS.button, cs).setVisible(false);
    c.addAt(pressed, 0);
    c.addAt(normal, 0);
  };
  build();
  const size2 = o.size ?? Math.round(h * 0.42);
  const isPic = !!o.icon && /^(icons|ui|battle)\//.test(o.icon);
  const label = text(s, 0, -h * 0.06, (!isPic && o.icon ? o.icon + (o.label ? " " : "") : "") + (o.label ?? ""), { size: size2 });
  c.add(label);
  let pic: Phaser.GameObjects.Image | null = null;
  if (isPic) {
    const ps = size(o.icon!);
    const ph = size2 * 1.25;
    pic = s.add.image(0, -h * 0.06, o.icon!).setDisplaySize((ph * ps.w) / ps.h, ph);
    c.add(pic);
  }
  const placeLabel = () => {
    if (pic) {
      const total = pic.displayWidth + 8 + label.width;
      pic.x = -total / 2 + pic.displayWidth / 2;
      label.x = pic.x + pic.displayWidth / 2 + 8 + label.width / 2;
    }
  };
  placeLabel();
  const zone = s.add.zone(0, 0, w + 10, h + 10).setInteractive({ useHandCursor: true });
  c.add(zone);
  c.setSize(w, h);
  let down = false;
  const show = (p: boolean) => {
    normal.setVisible(!p);
    pressed.setVisible(p);
    label.y = -h * 0.06 + (p ? h * 0.04 : 0);
    if (pic) pic.y = label.y;
  };
  zone.on("pointerdown", () => {
    if (disabled) return;
    down = true;
    show(true);
    if (o.onDown) {
      sfx.play("click");
      fn();
    }
  });
  const up = (fire: boolean) => {
    if (!down) return;
    down = false;
    show(false);
    if (fire && !o.onDown && !disabled) {
      sfx.play("click");
      fn();
    }
  };
  zone.on("pointerup", () => up(true));
  zone.on("pointerout", () => up(false));
  c.setLabel = (str: string) => {
    label.setText(str);
    placeLabel();
  };
  c.setDisabled = (d: boolean) => {
    if (d === disabled) return;
    disabled = d;
    build();
  };
  c.isDisabled = () => disabled;
  return c;
}

/**
 * Round icon button. `icon` is a kit badge key ("ui/pause_badge") drawn as is, or a text glyph drawn on
 * the kit's round cream button. setLabel() swaps the badge (or the glyph).
 */
export function iconButton(s: Phaser.Scene, x: number, y: number, icon: string, fn: () => void, r = 32, _color?: number): Button {
  const c = s.add.container(x, y) as Button;
  const isKey = icon.startsWith("ui/");
  const base = s.add.image(0, 0, isKey ? icon : "ui/round_icon_button").setDisplaySize(r * 2.1, r * 2.1);
  c.add(base);
  const t = text(s, 0, -1, isKey ? "" : icon, { size: Math.round(r * 1.0), color: C.inkS, stroke: 0 });
  c.add(t);
  const zone = s.add.zone(0, 0, r * 2 + 14, r * 2 + 14).setInteractive({ useHandCursor: true });
  c.add(zone);
  const sx = base.scaleX;
  zone.on("pointerdown", () => base.setScale(sx * 0.9));
  zone.on("pointerout", () => base.setScale(sx));
  zone.on("pointerup", () => {
    base.setScale(sx);
    sfx.play("click");
    fn();
  });
  c.setLabel = (str: string) => {
    if (str.startsWith("ui/")) base.setTexture(str).setDisplaySize(r * 2.1, r * 2.1);
    else t.setText(str);
  };
  c.setDisabled = () => undefined;
  c.isDisabled = () => false;
  return c;
}

/** A popup panel (kit panel, coloured title band), centred; add children at y offsets. */
export function panel(s: Phaser.Scene, w: number, h: number, title?: string, color: number | ArtColor = C.blue): Phaser.GameObjects.Container {
  const c = s.add.container(s.scale.width / 2, s.scale.height / 2);
  const cs = 0.72;
  c.add(nine(s, 0, 0, panelKey(artColor(color, "blue")), w, h, INSETS.panel, cs));
  if (title) c.add(text(s, 0, -h / 2 + 62 * cs, title, { size: 36 }));
  return c;
}

/** A full-screen dim layer that swallows clicks. */
export function dim(s: Phaser.Scene, alpha = 0.55): Phaser.GameObjects.Rectangle {
  return s.add.rectangle(0, 0, s.scale.width, s.scale.height, 0x0b1020, alpha).setOrigin(0).setInteractive();
}

/** Scale factor for UI so it fits small phones and big monitors. */
export function uiScale(s: Phaser.Scene): number {
  const d = dpr();
  const W = s.scale.width / d;
  const H = s.scale.height / d;
  return d * Math.max(0.55, Math.min(1.25, Math.min(W / 960, H / 600)));
}

/** Pops an object in. */
export function popIn(s: Phaser.Scene, o: Phaser.GameObjects.Container | Phaser.GameObjects.Text | Phaser.GameObjects.Image, scale = 1, delay = 0): void {
  o.setScale(scale * 0.5);
  o.setAlpha(0);
  s.tweens.add({ targets: o, scale, alpha: 1, duration: 240, ease: "Back.Out", delay });
}

/** Kit star (filled or empty), r = half its width. */
export function starImg(s: Phaser.Scene, x: number, y: number, r: number, filled: boolean): Phaser.GameObjects.Image {
  return s.add.image(x, y, filled ? "ui/star_filled" : "ui/star_empty").setDisplaySize(r * 2.15, r * 2.0);
}
