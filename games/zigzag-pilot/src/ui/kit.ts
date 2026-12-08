/**
 * UI building blocks over our asset sheets: 3-slice buttons, pills and ribbons, 9-slice panels,
 * icon buttons, text. Buttons have no baked text; labels are drawn here (doc "Art, assets").
 */
import Phaser from 'phaser';
import { audio } from '../audio';
import SOLID from '../render/solid.json';

export const ATLAS = 'a';
export const FONT = 'ZPX, sans-serif';   // Baloo 2 ExtraBold (SIL OFL)
export const FONT_S = 'ZPS, sans-serif'; // Baloo 2 SemiBold (SIL OFL)

export type Btn = 'cyan' | 'purple' | 'coral' | 'pink' | 'grey';
type Parent = Phaser.GameObjects.Container;

export interface TxtOpts {
  color?: string; italic?: boolean; semi?: boolean; ox?: number; oy?: number; shadow?: boolean; stroke?: string; strokeW?: number; wrap?: number; align?: string;
  /** Shrinks the text (never grows it) so its visible width is at most this. */
  maxW?: number;
}

/**
 * 1.0.2: text was about a fifth smaller than in the designs; every size given to txt() is scaled
 * by this, and components fit their labels with maxW so they keep their padding.
 */
export const TEXT_SCALE = 1.08;
/** Portrait text sat further below the designs' sizes (about three quarters), so it gets more. */
export const TEXT_SCALE_P = 1.3;

/** Visible width of a text object (without its canvas padding), at its current scale. */
export const textW = (t: Phaser.GameObjects.Text) => (t.width - 16) * t.scaleX;

export function txt(sc: Phaser.Scene, parent: Parent | null, x: number, y: number, s: string, size0: number, o: TxtOpts = {}) {
  const size = size0 * (sc.scale.height > sc.scale.width ? TEXT_SCALE_P : TEXT_SCALE);
  const t = sc.add.text(x, y, s, {
    fontFamily: o.semi ? FONT_S : FONT, fontSize: `${Math.round(size)}px`, color: o.color ?? '#ffffff',
    fontStyle: o.italic ? 'italic' : 'normal', align: o.align ?? 'center',
    wordWrap: o.wrap ? { width: o.wrap } : undefined,
    padding: { left: 6, right: 10, top: 4, bottom: 4 },
  });
  t.setOrigin(o.ox ?? 0.5, o.oy ?? 0.5);
  if (o.shadow !== false) t.setShadow(0, Math.max(2, size * 0.05), 'rgba(18,6,60,0.55)', Math.max(3, size * 0.12), false, true);
  if (o.stroke) t.setStroke(o.stroke, o.strokeW ?? 4);
  if (o.maxW && t.width - 16 > o.maxW) t.setScale(o.maxW / (t.width - 16));
  parent?.add(t);
  return t;
}

export function img(sc: Phaser.Scene, parent: Parent | null, x: number, y: number, frame: string, w?: number, h?: number) {
  const i = sc.add.image(x, y, ATLAS, frame);
  if (w && h) i.setDisplaySize(w, h);
  else if (w) i.setScale(w / i.width);
  else if (h) i.setScale(h / i.height);
  parent?.add(i);
  return i;
}

/** A ship frame (art v2: 256 px frame, hull 180 px wide after the build) sized by hull width. */
export function shipImg(sc: Phaser.Scene, parent: Parent | null, x: number, y: number, frame: string, hull: number) {
  const i = sc.add.image(x, y, ATLAS, frame).setScale(hull / 180);
  parent?.add(i);
  return i;
}

/**
 * Art v2 frames carry a wide transparent glow around the visible part (up to a third of a pill's
 * height). 1.0.2 sizes every slice by its visible (solid) box, measured at build time into
 * solid.json, so a w × h component looks w × h on screen, as in the designs.
 */
export const solidOf = (frame: string) => (SOLID as Record<string, number[]>)[frame];

/** A horizontally stretched 3-slice of a sheet element whose visible part is w × h. */
export function hslice(sc: Phaser.Scene, parent: Parent | null, frame: string, x: number, y: number, w: number, h: number, lr: number) {
  const f = sc.textures.getFrame(ATLAS, frame);
  const sb = solidOf(frame) ?? [0, 0, f.width, f.height];
  const s = h / sb[3];
  const nw = w / s + (f.width - sb[2]);
  const ns = sc.add.nineslice(x, y, ATLAS, frame, Math.max(nw, lr * 2 + 2), f.height, lr, lr, 0, 0);
  ns.setScale(s);
  // Keep the visible part centred on (x, y) even where the glow is uneven.
  ns.setPosition(x - (sb[0] + sb[2] / 2 - f.width / 2) * s, y - (sb[1] + sb[3] / 2 - f.height / 2) * s);
  parent?.add(ns);
  return ns;
}

/** A 9-slice panel whose visible part is w × h; cs scales the corners. */
export function nslice(sc: Phaser.Scene, parent: Parent | null, frame: string, x: number, y: number, w: number, h: number, inset: number, cs = 1) {
  const f = sc.textures.getFrame(ATLAS, frame);
  const sb = solidOf(frame) ?? [0, 0, f.width, f.height];
  const ns = sc.add.nineslice(x, y, ATLAS, frame, w / cs + (f.width - sb[2]), h / cs + (f.height - sb[3]), inset, inset, inset, inset);
  ns.setScale(cs);
  ns.setPosition(x - (sb[0] + sb[2] / 2 - f.width / 2) * cs, y - (sb[1] + sb[3] / 2 - f.height / 2) * cs);
  parent?.add(ns);
  return ns;
}

export interface ButtonOpts {
  x: number; y: number; w: number; h: number; color: Btn; label?: string; icon?: string;
  /** Icon above the label (portrait 2×2 grids) instead of to its left. */
  stack?: boolean; size?: number; onClick: () => void; disabled?: boolean; sound?: boolean;
}

/** A sheet button with an optional icon and a code-drawn label; press scale 0.95. */
export function button(sc: Phaser.Scene, parent: Parent, o: ButtonOpts) {
  const c = sc.add.container(o.x, o.y);
  const bg = hslice(sc, c, `button_${o.color}_${o.disabled ? 'disabled' : 'normal'}`, 0, 0, o.w, o.h, 70);
  const size = o.size ?? Math.min(o.h * 0.42, 48);
  const content: Phaser.GameObjects.GameObject[] = [];
  if (o.stack && o.icon) {
    const ic = img(sc, c, 0, -o.h * 0.17, o.icon, undefined, o.h * 0.3);
    const t = txt(sc, c, 0, o.h * 0.2, o.label ?? '', size * 0.85, { maxW: o.w * 0.86 });
    content.push(ic, t);
  } else {
    const t = o.label ? txt(sc, null, 0, 0, o.label, size) : null;
    const ic = o.icon ? img(sc, null, 0, 0, o.icon, undefined, size * 0.95) : null;
    const gap = t && ic ? size * 0.35 : 0;
    // Keep side padding: the label shrinks if icon + label would pass 86 % of the visible width.
    const room = o.w * 0.86 - (ic ? ic.displayWidth : 0) - gap;
    if (t && t.width - 16 > room) t.setScale(room / (t.width - 16));
    const total = (t ? textW(t) : 0) + (ic ? ic.displayWidth : 0) + gap;
    let x = -total / 2;
    if (ic) { ic.setX(x + ic.displayWidth / 2); c.add(ic); x += ic.displayWidth + gap; }
    if (t) { t.setOrigin(0, 0.5).setX(x - 6 * t.scaleX); c.add(t); }
  }
  c.setSize(o.w, o.h);
  if (!o.disabled) {
    c.setInteractive(new Phaser.Geom.Rectangle(0, 0, o.w, o.h), Phaser.Geom.Rectangle.Contains);
    let down = false;
    c.on('pointerdown', () => { down = true; c.setScale(0.95); bg.setFrame(`button_${o.color}_pressed`); });
    const up = (fire: boolean) => {
      if (!down) return;
      down = false; c.setScale(1); bg.setFrame(`button_${o.color}_normal`);
      if (fire) { if (o.sound !== false) audio.play('click'); o.onClick(); }
    };
    c.on('pointerup', () => up(true));
    c.on('pointerout', () => up(false));
  } else {
    // Disabled: the sheet's disabled frame; the label and icon are dimmed a little.
    for (const ch of c.list) if (ch !== bg) (ch as Phaser.GameObjects.Image).setAlpha(0.7);
  }
  parent.add(c);
  return c;
}

/** Rounded-square icon button (back, settings, pause) from the purple button art. */
export function iconButton(sc: Phaser.Scene, parent: Parent, x: number, y: number, size: number, icon: string, onClick: () => void, color: Btn = 'purple') {
  return button(sc, parent, { x, y, w: size, h: size, color, icon, size: size * 0.5, onClick });
}

/** Round icon button (How to Play arrows, popup close). */
export function roundButton(sc: Phaser.Scene, parent: Parent, x: number, y: number, d: number, frame: 'round_icon_button_violet' | 'round_icon_button_coral', icon: string, onClick: () => void, disabled = false, iconScale = 0.42) {
  const c = sc.add.container(x, y);
  // Unused arrow (How to Play): the sheet's disabled disc.
  const b = img(sc, c, 0, 0, disabled ? 'round_icon_button_disabled' : frame, d, d);
  img(sc, c, 0, 0, icon, undefined, d * iconScale);
  if (!disabled) {
    c.setSize(d, d);
    c.setInteractive(new Phaser.Geom.Circle(d / 2, d / 2, d / 2), Phaser.Geom.Circle.Contains);
    const pressed = `${frame}_pressed`;
    let down = false;
    c.on('pointerdown', () => { down = true; c.setScale(0.95); b.setFrame(pressed).setDisplaySize(d, d); });
    c.on('pointerout', () => { down = false; c.setScale(1); b.setFrame(frame).setDisplaySize(d, d); });
    c.on('pointerup', () => { if (!down) return; down = false; c.setScale(1); b.setFrame(frame).setDisplaySize(d, d); audio.play('click'); onClick(); });
  }
  parent.add(c);
  return c;
}

/** Coin pill: coin icon + wallet with a thousands comma. */
export function coinPill(sc: Phaser.Scene, parent: Parent, x: number, y: number, w: number, h: number, value: number) {
  const c = sc.add.container(x, y);
  hslice(sc, c, 'coin_pill', 0, 0, w, h, 60);
  const coin = img(sc, c, -w / 2 + h * 0.55, 0, 'icon_coin', undefined, h * 0.72);
  const cx = (coin.x + coin.displayWidth / 2 + w / 2 - h * 0.2) / 2;
  const room = w / 2 - h * 0.2 - (coin.x + coin.displayWidth / 2) - h * 0.15;
  const t = txt(sc, c, cx, 0, value.toLocaleString('en-US'), h * 0.5, { maxW: room });
  parent.add(c);
  return {
    c, coin, t,
    set(v: number) { t.setScale(1).setText(v.toLocaleString('en-US')); if (t.width - 16 > room) t.setScale(room / (t.width - 16)); },
  };
}

/** Title ribbon with a label (and optional icon). */
export function ribbon(sc: Phaser.Scene, parent: Parent, color: 'coral' | 'cyan' | 'violet', x: number, y: number, w: number, h: number, label: string, icon?: string, size?: number) {
  const c = sc.add.container(x, y);
  hslice(sc, c, `title_ribbon_${color}`, 0, 0, w, h, 70);
  const s = size ?? h * 0.48;
  const t = txt(sc, null, 0, -2, label, s, { italic: true, maxW: w * 0.8 });
  if (icon) {
    const ic = img(sc, c, 0, 0, icon, undefined, s * 0.8);
    const gap = s * 0.3;
    const room = w * 0.8 - ic.displayWidth - gap;
    if (t.width - 16 > room) t.setScale(room / (t.width - 16));
    const total = ic.displayWidth + gap + textW(t);
    ic.setX(-total / 2 + ic.displayWidth / 2);
    t.setOrigin(0, 0.5).setX(-total / 2 + ic.displayWidth + gap - 6 * t.scaleX);
  }
  c.add(t);
  parent.add(c);
  return c;
}

export type PillColor = 'gold' | 'violet' | 'pink' | 'cyan';
/** Dark info pill ("Best 72%", coins earned, toasts) from the sheet's dark_pill_* frames. */
export function darkPill(sc: Phaser.Scene, parent: Parent, x: number, y: number, w: number, h: number, color: PillColor = 'gold') {
  return hslice(sc, parent, `dark_pill_${color}`, x, y, w, h, 60);
}

/** Full-screen dim layer that also swallows input under a popup. */
export function dim(sc: Phaser.Scene, parent: Parent, w: number, h: number, alpha = 0.62) {
  const r = sc.add.rectangle(w / 2, h / 2, w * 3, h * 3, 0x070420, alpha);
  r.setInteractive();
  parent.add(r);
  return r;
}
