import Phaser from 'phaser';
import { FONT, NAVY } from './theme';
import { sfx } from '../audio';

/** 9-slice insets (native texture px) for stretchable art. t=b=0 means a horizontal 3-slice. */
export const SLICES: Record<string, [number, number, number, number]> = {
  popup_frame: [64, 64, 64, 64],
  hud_panel: [64, 64, 64, 64],
  howto_card: [64, 64, 64, 64],
  btn_cream_normal: [62, 62, 62, 62],
  btn_cream_pressed: [62, 62, 62, 62],
  btn_lime_normal: [62, 62, 62, 62],
  btn_lime_pressed: [62, 62, 62, 62],
  btn_pill_lime_normal: [70, 70, 0, 0],
  btn_pill_lime_pressed: [70, 70, 0, 0],
  btn_pill_cream_normal: [68, 68, 0, 0],
  btn_pill_cream_pressed: [68, 68, 0, 0],
  hud_panel_wide: [68, 68, 0, 0],
  stuck_banner: [44, 44, 0, 0],
  loading_track: [44, 44, 0, 0],
  loading_fill: [42, 42, 0, 0],
};

/** Stretchable art drawn at w x h (corners scaled by k so they stay proportionate). */
export function slice(scene: Phaser.Scene, x: number, y: number, key: string, w: number, h: number, k?: number) {
  const ins = SLICES[key];
  const src = scene.textures.getFrame(key);
  if (!ins) return scene.add.image(x, y, key).setDisplaySize(w, h);
  const three = ins[2] === 0 && ins[3] === 0;
  const s = k ?? (three ? h / src.height : Math.min(1, h / src.height, w / src.width) * 1.0);
  const ns = scene.add.nineslice(x, y, key, undefined, w / s, three ? src.height : h / s, ins[0], ins[1], ins[2], ins[3]);
  ns.setScale(s);
  return ns;
}

export function addBg(scene: Phaser.Scene, land: boolean) {
  const key = land ? 'garden_landscape_1920x1080' : 'garden_portrait_1080x1920';
  const img = scene.add.image(scene.scale.width / 2, scene.scale.height / 2, key);
  img.setScale(Math.max(scene.scale.width / img.width, scene.scale.height / img.height));
  img.setDepth(-10);   // below the drifting flowers (FlowerFx.ambient, depth -5) and all UI (depth 0+)
  return img;
}

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size = 36, color = NAVY, weight = '800') {
  return scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: weight }).setOrigin(0.5);
}

export function dim(scene: Phaser.Scene) {
  return scene.add.image(scene.scale.width / 2, scene.scale.height / 2, 'dim').setDisplaySize(scene.scale.width + 4, scene.scale.height + 4);
}

type BtnOpts = {
  x: number; y: number; w?: number; h?: number;
  texture?: string; pressed?: string; icon?: string; iconTint?: number;
  text?: string; textSize?: number; textColor?: string;
  onClick: () => void;
};

/** Art button: background art (no baked text), optional icon art, label drawn in code. */
export function button(scene: Phaser.Scene, opts: BtnOpts) {
  const w = opts.w ?? 160;
  const h = opts.h ?? 160;
  const texKey = opts.texture ?? 'btn_cream_normal';
  const pressKey = opts.pressed ?? texKey.replace('_normal', '_pressed');
  const c = scene.add.container(opts.x, opts.y);
  const up = slice(scene, 0, 0, texKey, w, h);
  const down = slice(scene, 0, 3, scene.textures.exists(pressKey) ? pressKey : texKey, w, h).setVisible(false);
  c.add([up, down]);
  const wide = w / h >= 1.8;
  const face = scene.add.container(0, 0);
  c.add(face);
  if (opts.icon && scene.textures.exists(opts.icon)) {
    const fr = scene.textures.getFrame(opts.icon);
    const box = wide ? h * 0.46 : opts.text ? Math.min(w, h) * 0.47 : Math.min(w, h) * 0.52;
    const sc = box / Math.max(fr.width, fr.height);
    const ix = wide ? (opts.text ? -w / 2 + h * 0.62 : 0) : 0;
    const iy = wide ? -2 : opts.text ? -h * 0.14 : -2;
    const ic = scene.add.image(ix, iy, opts.icon).setScale(sc);
    if (opts.iconTint !== undefined) ic.setTint(opts.iconTint);
    face.add(ic);
  }
  let caption: Phaser.GameObjects.Text | undefined;
  if (opts.text) {
    const tx = wide && opts.icon ? h * 0.2 : 0;
    const ty = wide || !opts.icon ? -3 : h * 0.27;
    caption = scene.add.text(tx, ty, opts.text, {
      fontFamily: FONT, fontSize: `${opts.textSize ?? 36}px`, color: opts.textColor ?? NAVY, fontStyle: '800',
    }).setOrigin(0.5);
    face.add(caption);
  }
  const hit = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  c.add(hit);
  const set = (p: boolean) => { up.setVisible(!p); down.setVisible(p); face.y = p ? 3 : 0; };
  hit.on('pointerdown', () => set(true));
  hit.on('pointerout', () => set(false));
  hit.on('pointerup', () => { set(false); sfx.click(); opts.onClick(); });
  c.setSize(w, h);
  return Object.assign(c, {
    setEnabled(on: boolean) {
      hit.disableInteractive();
      if (on) hit.setInteractive({ useHandCursor: true });
      c.setAlpha(on ? 1 : 0.5);
    },
    /** A longer text is made smaller to fit the button. */
    setText(t: string) {
      if (!caption || caption.text === t) return;
      caption.setText(t).setScale(1);
      caption.setScale(Math.min(1, (w * 0.88) / caption.width));
    },
  });
}

export function iconButton(scene: Phaser.Scene, x: number, y: number, icon: string, onClick: () => void, size = 120) {
  return button(scene, { x, y, w: size, h: size * 0.92, texture: 'btn_cream_normal', icon, onClick });
}

/** Simple confetti burst from the fx art. */
export function confetti(scene: Phaser.Scene, n = 40) {
  const keys = ['confetti_0', 'confetti_1', 'confetti_2', 'confetti_3', 'confetti_4', 'confetti_5', 'daisy', 'leaf', 'sparkle', 'star_small'];
  for (let i = 0; i < n; i++) {
    const k = keys[i % keys.length];
    const img = scene.add.image(scene.scale.width * ((i * 37) % 100) / 100, -40 - (i % 7) * 30, k);
    const fr = scene.textures.getFrame(k);
    img.setScale((k.startsWith('confetti') ? 34 : 44) / Math.max(fr.width, fr.height));
    scene.tweens.add({
      targets: img, y: scene.scale.height + 60, x: img.x + (((i * 53) % 21) - 10) * 18,
      angle: ((i * 71) % 2 ? 1 : -1) * (180 + (i * 29) % 360), duration: 1400 + (i * 61) % 900, delay: (i * 23) % 300,
      onComplete: () => img.destroy(),
    });
  }
}

const BURST_KEYS = ['confetti_0', 'confetti_1', 'confetti_2', 'confetti_3', 'confetti_4', 'confetti_5', 'daisy', 'leaf', 'sparkle', 'star_small'];
/**
 * Physics burst of confetti / petals / sparkles from a point (gravity, spin, fade).
 * `up` biases the burst upward; `depth` lets it sit above the dim layer.
 */
export function burst(scene: Phaser.Scene, x: number, y: number, n: number, opts: { speed?: number; up?: number; depth?: number; size?: number; spread?: number; angle?: number } = {}) {
  const speed = opts.speed ?? 900; const up = opts.up ?? 500; const size = opts.size ?? 46;
  const spread = opts.spread ?? Math.PI * 2; const base = opts.angle ?? -Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const k = BURST_KEYS[(i * 7 + Math.floor(x + y)) % BURST_KEYS.length];
    const img = scene.add.image(x, y, k).setDepth(opts.depth ?? 40);
    img.setScale((k.startsWith('confetti') ? size * 0.75 : size) / Math.max(img.width, img.height));
    const a = base + (Math.random() - 0.5) * spread;
    const v = speed * (0.45 + Math.random() * 0.6);
    let vx = Math.cos(a) * v; let vy = Math.sin(a) * v - up * Math.random();
    const spin = (Math.random() - 0.5) * 720; const life = 1300 + Math.random() * 700;
    let t = 0;
    const ev = scene.time.addEvent({
      delay: 16, loop: true, callback: () => {
        const dt = 0.016; t += 16;
        vy += 1500 * dt; vx *= 0.985;
        img.x += vx * dt; img.y += vy * dt; img.angle += spin * dt;
        if (t > life * 0.7) img.setAlpha(Math.max(0, 1 - (t - life * 0.7) / (life * 0.3)));
        if (t >= life) { ev.remove(); img.destroy(); }
      },
    });
  }
}

/** Gentle continuous confetti rain (for under/around a popup). Returns a stop function. */
export function confettiRain(scene: Phaser.Scene, depth: number, every = 110) {
  const ev = scene.time.addEvent({
    delay: every, loop: true, callback: () => {
      const k = BURST_KEYS[Math.floor(Math.random() * BURST_KEYS.length)];
      const img = scene.add.image(Math.random() * scene.scale.width, -40, k).setDepth(depth);
      img.setScale((k.startsWith('confetti') ? 32 : 42) / Math.max(img.width, img.height));
      scene.tweens.add({
        targets: img, y: scene.scale.height + 60, x: img.x + (Math.random() - 0.5) * 260, angle: (Math.random() - 0.5) * 900,
        duration: 2600 + Math.random() * 1600, onComplete: () => img.destroy(),
      });
    },
  });
  return () => ev.remove();
}
