/** Helpers shared by scenes: layout frame, background, top bar pieces. */
import Phaser from 'phaser';
import { BASE, type Orient } from '../app';

export interface Frame { W: number; H: number; o: Orient; bw: number; bh: number; ox: number; oy: number; L: boolean }

export function frameOf(sc: Phaser.Scene): Frame {
  const W = sc.scale.gameSize.width, H = sc.scale.gameSize.height;
  const o: Orient = W >= H ? 'landscape' : 'portrait';
  const b = BASE[o];
  return { W, H, o, bw: b.w, bh: b.h, ox: (W - b.w) / 2, oy: (H - b.h) / 2, L: o === 'landscape' };
}

/** Full-screen background image (cover). */
export function addBg(sc: Phaser.Scene, f: Frame, parent?: Phaser.GameObjects.Container, darken = 0) {
  const im = sc.add.image(f.W / 2, f.H / 2, f.L ? 'bg-landscape' : 'bg-portrait');
  im.setScale(Math.max(f.W / im.width, f.H / im.height));
  parent?.add(im);
  if (darken > 0) {
    const r = sc.add.rectangle(f.W / 2, f.H / 2, f.W, f.H, 0x070420, darken);
    parent?.add(r);
  }
  return im;
}

/** A container in design space (1920×1080 or 1080×1920), centred in the game. */
export function designRoot(sc: Phaser.Scene, f: Frame, parent?: Phaser.GameObjects.Container) {
  const c = sc.add.container(f.ox, f.oy);
  parent?.add(c);
  return c;
}

/** Fades in a newly built screen. */
export function fadeIn(sc: Phaser.Scene, c: Phaser.GameObjects.Container, ms = 160) {
  c.setAlpha(0);
  sc.tweens.add({ targets: c, alpha: 1, duration: ms });
}
