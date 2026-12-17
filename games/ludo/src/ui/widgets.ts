// Reusable UI pieces built from the asset sheets: buttons (nine-sliced so one sprite fits every
// width), round icon buttons, ribbons, popup frames, toggles, chips and pills. Every pressable
// piece shrinks to 0.95 for 0.1 s and clicks (requirements doc: feedback table, "Any button").

import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { BTN_STROKE, type BtnColour, text, INK } from './theme';

/** Sprite heights of the button art (used to keep the rounded ends round when scaling). */
const BTN_H = 142;

/** Makes a container respond to taps with the standard press feedback. Not while DareHop has the game paused. */
export function pressable(scene: Phaser.Scene, target: Phaser.GameObjects.Container, w: number, h: number, onClick: () => void, onDown?: (down: boolean) => void) {
  target.setSize(w, h);
  target.setInteractive({ useHandCursor: true });
  let down = false;
  const base = () => (target.getData('baseScale') as number) ?? 1;
  const release = () => {
    if (!down) return;
    down = false;
    onDown?.(false);
    scene.tweens.add({ targets: target, scale: base(), duration: 100, ease: 'Quad.Out' });
  };
  target.on('pointerdown', () => {
    if (target.getData('disabled') || app.platformPaused) return;
    down = true;
    onDown?.(true);
    scene.tweens.add({ targets: target, scale: base() * 0.95, duration: 100, ease: 'Quad.Out' });
  });
  target.on('pointerup', () => {
    if (!down) return;
    release();
    if (app.platformPaused) return;
    audio.play('click');
    onClick();
  });
  target.on('pointerout', release);
  return target;
}

export function setDisabled(c: Phaser.GameObjects.Container, disabled: boolean) {
  c.setData('disabled', disabled);
  c.setAlpha(disabled ? 0.55 : 1);
}

/** A horizontally stretched button sprite of size w x h. */
export function buttonBg(scene: Phaser.Scene, colour: BtnColour, w: number, h: number, pressed = false) {
  const s = h / BTN_H;
  const ns = scene.add.nineslice(0, 0, `btn_${colour}${pressed ? '_pressed' : ''}`, undefined, w / s, BTN_H, 72, 72, 0, 0);
  ns.setScale(s);
  return ns;
}

export interface ButtonOpts {
  w: number;
  h: number;
  colour: BtnColour;
  label?: string;
  icon?: string;
  /** Icon height in px. */
  iconSize?: number;
  fontSize?: number;
  onClick: () => void;
}

/** A coloured button with an optional icon on the left and a label (no text baked in the art). */
export function button(scene: Phaser.Scene, x: number, y: number, o: ButtonOpts) {
  const c = scene.add.container(x, y);
  const bg = buttonBg(scene, o.colour, o.w, o.h);
  const bgDown = buttonBg(scene, o.colour, o.w, o.h, true).setVisible(false);
  c.add([bg, bgDown]);
  const fs = o.fontSize ?? Math.round(o.h * 0.42);
  let label: Phaser.GameObjects.Text | null = null;
  if (o.icon) {
    const ih = o.iconSize ?? o.h * 0.52;
    const icon = scene.add.image(0, -o.h * 0.03, o.icon);
    icon.setScale(ih / icon.height);
    icon.x = o.label ? -o.w / 2 + Math.max(o.h * 0.62, icon.displayWidth / 2 + o.h * 0.3) : 0;
    c.add(icon);
    c.setData('icon', icon);
  }
  if (o.label) {
    const offset = o.icon ? (o.h * 0.35) : 0;
    label = text(scene, offset, -o.h * 0.04, o.label, fs, { color: '#ffffff', stroke: BTN_STROKE[o.colour], strokeThickness: Math.round(fs / 7) });
    if (label.width > o.w - offset * 2 - o.h * 0.7) label.setScale((o.w - offset * 2 - o.h * 0.7) / label.width);
    c.add(label);
    c.setData('label', label);
  }
  pressable(scene, c, o.w, o.h, o.onClick, (d) => { bg.setVisible(!d); bgDown.setVisible(d); });
  return c;
}

/** Round icon button (Pause, Settings, Back, Close). */
export function roundButton(scene: Phaser.Scene, x: number, y: number, size: number, colour: 'blue' | 'red', icon: string, onClick: () => void, iconScale = 0.5) {
  const c = scene.add.container(x, y);
  const bg = scene.add.image(0, 0, `btn_round_${colour}`);
  bg.setScale(size / bg.width);
  const ic = scene.add.image(0, -size * 0.02, icon);
  ic.setScale((size * iconScale) / Math.max(ic.width, ic.height));
  c.add([bg, ic]);
  pressable(scene, c, size, size, onClick);
  return c;
}

/** The red title ribbon with white text, stretched in the middle so it can be any width. */
export function ribbon(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, fontSize?: number, key = 'ribbon_title_blank') {
  const c = scene.add.container(x, y);
  const src = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const s = h / src.height;
  const side = Math.round(src.width * 0.3);
  const img = scene.add.nineslice(0, 0, key, undefined, Math.max(w / s, side * 2 + 4), src.height, side, side, 0, 0).setScale(s);
  const fs = fontSize ?? Math.round(h * 0.42);
  const t = text(scene, 0, -h * 0.1, label, fs, { color: '#ffffff', stroke: '#8f1310', strokeThickness: Math.round(fs / 7) });
  c.add([img, t]);
  c.setData('text', t);
  c.setData('w', w);
  c.setSize(w, h);
  fitRibbon(c);
  return c;
}

function fitRibbon(r: Phaser.GameObjects.Container) {
  const t = r.getData('text') as Phaser.GameObjects.Text;
  const maxW = (r.getData('w') as number) * 0.66;
  t.setScale(1);
  if (t.width > maxW) t.setScale(maxW / t.width);
}

export function setRibbonText(r: Phaser.GameObjects.Container, label: string) {
  (r.getData('text') as Phaser.GameObjects.Text).setText(label);
  fitRibbon(r);
}

/** Cream frame with a dark-red rim, any size. */
export function frame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, key = 'popup_frame') {
  return scene.add.nineslice(x, y, key, undefined, w, h, 60, 60, 60, 60);
}

/** A soft rounded rectangle (rows, fields, cards drawn in the style of the sheets). */
export function roundRect(scene: Phaser.Scene, w: number, h: number, r: number, fill: number, alpha = 1, stroke?: { w: number; color: number; alpha?: number }) {
  const g = scene.add.graphics();
  if (stroke) {
    g.fillStyle(stroke.color, stroke.alpha ?? 1);
    g.fillRoundedRect(-w / 2 - stroke.w, -h / 2 - stroke.w, w + stroke.w * 2, h + stroke.w * 2, r + stroke.w);
  }
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
  return g;
}

/** Stretches a pill/chip sprite to w x h keeping its round ends. */
export function pillBg(scene: Phaser.Scene, key: string, w: number, h: number) {
  const tex = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const s = h / tex.height;
  const edge = Math.floor(tex.height / 2) - 2;
  const ns = scene.add.nineslice(0, 0, key, undefined, w / s, tex.height, edge, edge, 0, 0);
  ns.setScale(s);
  return ns;
}

/** On/off switch. */
export function toggle(scene: Phaser.Scene, x: number, y: number, h: number, on: boolean, onChange: (on: boolean) => void) {
  const c = scene.add.container(x, y);
  const img = scene.add.image(0, 0, on ? 'toggle_on' : 'toggle_off');
  img.setScale(h / img.height);
  c.add(img);
  let state = on;
  pressable(scene, c, img.displayWidth, h, () => {
    state = !state;
    img.setTexture(state ? 'toggle_on' : 'toggle_off');
    onChange(state);
  });
  return c;
}

/** Page dots for How to Play. */
export function dots(scene: Phaser.Scene, n: number, active: number, r: number, gap: number) {
  const g = scene.add.graphics();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * gap;
    g.fillStyle(0xc9b79a, 1).fillCircle(x, 0, r + 3);
    g.fillStyle(i === active ? 0xf5b800 : 0xffffff, 1).fillCircle(x, 0, r);
  }
  return g;
}

export { INK };
