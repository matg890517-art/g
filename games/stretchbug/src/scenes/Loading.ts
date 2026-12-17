import Phaser from 'phaser';
import { ASSETS, FIRST, loadAsset } from '../assets';
import { platform } from '../platform/darehop';
import { hasSave, loadProgress, saveProgress } from '../save';
import { hooks } from '../main-hooks';
import { loadMusic, setMusic, setSound } from '../audio';
import { wallet } from '../coins';
import { FONT, NAVY } from '../ui/theme';
import { addBg } from '../ui/widgets';
import { app } from '../app';
import { FlowerFx } from '../game/flowerFx';
import { tester } from '../tester';
import { LEVEL_COUNT } from '../rules/levels';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    for (const k of FIRST) {
      if (ASSETS[k] && !this.textures.exists(k)) loadAsset(this.load, k);
    }
  }
  create() { this.scene.start('Loading'); }
}

export class Loading extends Phaser.Scene {
  constructor() { super('Loading'); }
  preload() {
    const land = this.scale.width >= this.scale.height;
    app.land = land;
    addBg(this, land);
    const W = this.scale.width;
    const wm = this.add.image(W / 2, this.scale.height * (land ? 0.3 : 0.3), 'wordmark_stretchbug');
    wm.setScale((land ? 900 : 940) / wm.width);
    const tw = land ? 760 : 820;
    const track = this.add.image(W / 2, this.scale.height * (land ? 0.66 : 0.6), 'loading_track').setDisplaySize(tw, 86);
    const fill = this.add.image(W / 2, track.y, 'loading_fill').setDisplaySize(tw - 8, 80);
    const fw = fill.width;
    fill.setCrop(0, 0, 1, fill.height);
    this.add.text(W / 2, track.y + 100, 'Loading…', {
      fontFamily: FONT, fontSize: '44px', color: NAVY, fontStyle: '800',
    }).setOrigin(0.5).setStroke('#fff8e6', 8);

    for (const key of Object.keys(ASSETS)) {
      if (!this.textures.exists(key)) loadAsset(this.load, key);
    }
    this.load.on('progress', (p: number) => {
      fill.setCrop(0, 0, Math.max(1, fw * p), fill.height);
      platform.loading(0.1 + p * 0.85);
    });
  }
  async create() {
    platform.loading(0.95);
    const prog = await loadProgress();
    setSound(prog.sound);
    void loadMusic();
    setMusic(prog.music);
    if (await wallet.setup(prog) && hasSave()) void saveProgress(prog);   // Coins in the save move to DareHop once
    FlowerFx.light = prog.effects === 'light' || tester.flat;
    platform.loading(1);
    hooks.loaded();
    // test switch ?level=N (and ?autoplay alone): straight into a level (src/tester.ts)
    const lv = tester.startLevel || (tester.autoplay ? Math.max(1, Math.min(app.levelId || 1, LEVEL_COUNT)) : 0);
    if (lv) {
      app.levelId = Math.min(LEVEL_COUNT, lv);
      this.scene.start('Play');
      return;
    }
    this.scene.start('Home');
  }
}
