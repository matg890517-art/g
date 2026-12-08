// Loading screen (design 01_loading): logo, pawns and dice, progress bar. Loads every sprite,
// renders the sounds, starts the DareHop SDK and reads the saves, then goes Home.

import Phaser from 'phaser';
import { ASSETS, FIRST } from '../assets';
import { audio } from '../audio';
import { app } from '../app';
import { platform } from '../platform/darehop';
import { text } from '../ui/theme';
import { BaseScene } from './BaseScene';
import { hooks } from '../main-hooks';
import { applyTestTools } from '../testtools';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    for (const k of FIRST) this.load.image(k, ASSETS[k]);
  }
  create() { this.scene.start('Loading'); }
}

export class Loading extends BaseScene {
  private bar!: Phaser.GameObjects.Graphics;
  private group!: Phaser.GameObjects.Container;
  private label!: Phaser.GameObjects.Container;
  private progress = 0;

  constructor() { super('Loading'); }

  create() {
    this.setup();
    this.group = this.add.container(0, 0);
    const rays = this.add.image(0, -40, 'glow_burst_rays').setScale(3.2).setAlpha(0.45);
    this.tweens.add({ targets: rays, angle: 360, duration: 24000, repeat: -1 });
    const logo = this.add.image(0, -330, 'logo_ludo_crown').setScale(0.95);
    const pieces: Phaser.GameObjects.Image[] = [];
    const xs = [-300, -150, 150, 300];
    ['token_red', 'token_green', 'token_yellow', 'token_blue'].forEach((k, i) => {
      pieces.push(this.add.image(xs[i], 110, k).setOrigin(0.5, 1).setScale(1.35));
    });
    const dice = this.add.image(0, 110, 'dice_3d_rest').setOrigin(0.5, 1).setScale(1.05);
    this.group.add([rays, logo, ...pieces, dice]);
    pieces.forEach((p, i) => this.tweens.add({ targets: p, y: 96, duration: 500, yoyo: true, repeat: -1, delay: i * 120, ease: 'Sine.InOut' }));

    this.bar = this.add.graphics();
    this.label = this.add.container(0, 0);
    const pill = this.add.graphics();
    pill.fillStyle(0x8a5a2b, 1).fillRoundedRect(-120, -36, 240, 72, 26);
    pill.fillStyle(0xfff3dc, 1).fillRoundedRect(-114, -30, 228, 60, 22);
    this.label.add([pill, text(this, 0, -2, 'Loading...', 36)]);
    this.ready();
    this.run();
  }

  layout() {
    const { W, H, land } = this;
    this.group.setPosition(W / 2, land ? 480 : 820).setScale(land ? 0.95 : 1.05);
    this.label.setPosition(W / 2, land ? 1010 : 1640);
    this.drawBar();
  }

  private drawBar() {
    const { W, land } = this;
    const w = land ? 1040 : 860;
    const y = land ? 930 : 1540;
    const x = (W - w) / 2;
    const g = this.bar.clear();
    g.fillStyle(0x8a5a2b, 1).fillRoundedRect(x - 8, y - 38, w + 16, 76, 38);
    g.fillStyle(0xf6e7cc, 1).fillRoundedRect(x, y - 30, w, 60, 30);
    const fw = Math.max(60, (w - 16) * this.progress);
    g.fillStyle(0x3fae2a, 1).fillRoundedRect(x + 8, y - 22, fw, 44, 22);
    g.fillStyle(0x7fdc4f, 0.9).fillRoundedRect(x + 16, y - 18, Math.max(20, fw - 16), 14, 7);
  }

  private set(p: number) {
    this.progress = Math.max(this.progress, Math.min(1, p));
    this.drawBar();
    platform.loading(this.progress);
  }

  private async run() {
    // 1. Sprites (0 -> 60 %)
    await new Promise<void>((resolve) => {
      for (const [k, url] of Object.entries(ASSETS)) if (!this.textures.exists(k)) this.load.image(k, url);
      this.load.on('progress', (p: number) => this.set(p * 0.6));
      this.load.once('complete', () => resolve());
      this.load.start();
    });
    // 2. Sounds (60 -> 85 %)
    await audio.init((p) => this.set(0.6 + p * 0.25));
    // 3. DareHop + saves (85 -> 100 %)
    await platform.init(hooks);
    applyTestTools(this.game);
    this.set(0.92);
    await app.load();
    this.set(1);
    this.time.delayedCall(250, () => this.go('Home'));
  }
}
