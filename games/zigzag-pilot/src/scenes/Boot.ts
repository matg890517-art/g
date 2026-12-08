/** Loading screen: logo, "Prepare for launch", loading bar, "Loading..." (design 01), art v2. */
import Phaser from 'phaser';
import { platform } from '../platform';
import { test } from '../testtools';
import { createAnims } from '../render/frames';
import { ATLAS, txt } from '../ui/kit';
import { addBg, designRoot, frameOf } from './common';

export class BootScene extends Phaser.Scene {
  private progress = 0;
  constructor() { super('boot'); }

  preload() {
    // Only what the Loading screen itself shows (all from the art v2 pack).
    this.load.image('bg-landscape', 'assets/bg-landscape.jpg');
    this.load.image('bg-portrait', 'assets/bg-portrait.jpg');
    this.load.image('logo', 'assets/logo.png');
    for (const k of ['loading_bar_track', 'loading_bar_fill', 'ui_line_cyan', 'ui_line_magenta']) this.load.image(`boot_${k}`, `assets/boot/${k}.png`);
  }

  create() {
    let root: Phaser.GameObjects.Container | null = null;
    let fill: Phaser.GameObjects.Image | null = null;
    const draw = () => {
      root?.destroy();
      const f = frameOf(this);
      root = this.add.container(0, 0);
      addBg(this, f, root);
      const d = designRoot(this, f, root);
      const L = f.L;
      const logo = this.add.image(L ? 960 : 540, L ? 300 : 600, 'logo');
      logo.setScale((L ? 1060 : 900) / logo.width);
      d.add(logo);
      const ty = L ? 628 : 952;
      const tag = txt(this, d, L ? 960 : 540, ty, 'Prepare for launch', L ? 46 : 40, { italic: true });
      const lineW = L ? 150 : 90, gap = tag.width / 2 + 16;
      d.add(this.add.image(tag.x - gap - lineW / 2, ty, 'boot_ui_line_cyan').setDisplaySize(lineW, lineW * 0.2));
      d.add(this.add.image(tag.x + gap + lineW / 2, ty, 'boot_ui_line_magenta').setDisplaySize(lineW, lineW * 0.2));
      // Track and fill share one frame size; the fill is cropped to the progress.
      const bar = L ? { x: 960, y: 778, w: 1096 } : { x: 540, y: 1321, w: 796 };
      const track = this.add.image(bar.x, bar.y, 'boot_loading_bar_track');
      const s = bar.w / track.width;
      track.setScale(s);
      fill = this.add.image(bar.x - bar.w / 2, bar.y, 'boot_loading_bar_fill').setOrigin(0, 0.5).setScale(s);
      d.add([track, fill]);
      if (L) txt(this, d, 960, bar.y, 'Loading...', 44);
      else txt(this, d, 540, 1414, 'Loading...', 40, { italic: true });
      paint();
    };
    const paint = () => {
      if (!fill) return;
      const p = Math.max(0.04, this.progress);
      fill.setCrop(0, 0, fill.width * p, fill.height);
    };
    draw();
    const relayout = () => draw();
    this.game.events.on('relayout', relayout);
    const t0 = this.time.now;
    this.load.multiatlas(ATLAS, 'assets/atlas.json', 'assets/');
    // 1.0.5: our own space background for the playfield (tools/draw_own_art.py): a static far
    // layer per orientation and three seamless tiles that scroll at different speeds.
    for (const o of ['L', 'P']) this.load.image(`space_far_${o}`, `assets/bg/space_far_${o}.jpg`);
    for (const k of ['stars', 'nebula', 'dust']) this.load.image(`space_${k}`, `assets/bg/space_${k}.png`);
    this.load.on('progress', (p: number) => { this.progress = p; paint(); platform.loading(p * 0.95); });
    this.load.once('complete', () => {
      this.progress = 1; paint();
      createAnims(this);
      platform.loading(1);
      this.time.delayedCall(Math.max(250, 700 - (this.time.now - t0)), () => {
        this.game.events.off('relayout', relayout);
        // 1.2 test switch ?level=N: straight into Classic level N.
        const n = test.level;
        if (n) this.scene.start('play', { mode: 'classic', level: n });
        else this.scene.start('menu', { view: 'home' });
      });
    });
    this.load.start();
  }
}
