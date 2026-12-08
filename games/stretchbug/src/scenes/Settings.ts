import Phaser from 'phaser';
import { getProgress, resetProgress, saveProgress } from '../save';
import { app } from '../app';
import { FlowerFx } from '../game/flowerFx';
import { setMusic, setSound, startMusic } from '../audio';
import { tester } from '../tester';
import { VERSION } from '../version';
import { FONT, NAVY } from '../ui/theme';
import { addBg, button, dim, label, slice } from '../ui/widgets';

export class Settings extends Phaser.Scene {
  constructor() { super('Settings'); }
  create(data: { from?: string }) {
    tester.applySpeed(this);
    const from = data?.from ?? 'Home';
    const land = this.scale.width >= this.scale.height;
    addBg(this, land);
    dim(this);
    const W = this.scale.width / 2; const H = this.scale.height / 2;
    slice(this, W, H + 30, 'popup_frame', 740, 880);
    slice(this, W, H - 400, 'hud_panel_wide', 400, 116);
    label(this, W, H - 404, 'Settings', 56);

    const p = getProgress();
    const row = (y: number, title: string, iconOn: string, iconOff: string, on: boolean, toggle: (v: boolean) => void) => {
      const ic = this.add.image(W - 250, y, on ? iconOn : iconOff);
      const fitIc = () => ic.setScale(84 / Math.max(ic.width, ic.height)).setAlpha(on || iconOn !== iconOff ? 1 : 0.35);  // one icon for both: faded when off
      fitIc();
      this.add.text(W - 180, y, title, { fontFamily: FONT, fontSize: '48px', color: NAVY, fontStyle: '800' }).setOrigin(0, 0.5);
      const img = this.add.image(W + 200, y, on ? 'toggle_on' : 'toggle_off').setDisplaySize(166, 102);
      img.setInteractive({ useHandCursor: true }).on('pointerup', async () => {
        on = !on;
        img.setTexture(on ? 'toggle_on' : 'toggle_off').setDisplaySize(166, 102);
        ic.setTexture(on ? iconOn : iconOff); fitIc();
        toggle(on);
        await saveProgress(p);
      });
    };
    row(H - 250, 'Sound', 'icon_sound_on', 'icon_sound_off', p.sound, (v) => { p.sound = v; setSound(v); });
    row(H - 115, 'Music', 'icon_music_on', 'icon_music_off', p.music, (v) => { p.music = v; setMusic(v); if (v) startMusic('menu'); });

    // Flowers: on = every flower effect; off = about half, none drifting behind the buttons (for slow phones)
    row(H + 20, 'Flowers', 'fx_flower_pink', 'fx_flower_pink', p.effects !== 'light', (v) => { p.effects = v ? 'full' : 'light'; FlowerFx.light = !v; });

    // Reset progress (asks first). Coins and settings are kept.
    button(this, {
      x: W, y: H + 165, w: 500, h: 104, texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed',
      icon: 'icon_restart', text: 'Reset progress', textSize: 40, onClick: () => this.confirmReset(from),
    });

    button(this, {
      x: W, y: H + 330, w: 170, h: 150, texture: 'btn_lime_normal', pressed: 'btn_lime_pressed', icon: 'icon_close',
      onClick: () => this.scene.start(from),
    });

    // version; on the test link (not on DareHop) 5 quick taps turn tester mode on/off (src/tester.ts)
    const vtxt = () => `v${VERSION}${tester.on ? ' · TEST MODE' : ''}`;
    const ver = label(this, W, this.scale.height - 34, vtxt(), 26).setAlpha(0.75);
    if (tester.allowed) {
      let taps = 0; let last = 0;
      ver.setInteractive().on('pointerup', () => {
        const now = Date.now();
        taps = now - last < 900 ? taps + 1 : 1; last = now;
        if (taps < 5) return;
        taps = 0;
        tester.set(!tester.on);
        ver.setText(vtxt());
        const t = label(this, W, this.scale.height - 82, tester.on ? 'Tester mode ON: all levels open, free Undo/Hint, Solve' : 'Tester mode OFF', 30)
          .setColor(tester.on ? '#c0392b' : '#3a2a57').setStroke('#fff8e6', 8).setDepth(60);
        this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 500, onComplete: () => t.destroy() });
      });
    }
  }

  private confirmReset(from: string) {
    const W = this.scale.width / 2; const H = this.scale.height / 2;
    const c = this.add.container(0, 0).setDepth(50);
    c.add(dim(this).setInteractive());
    c.add(slice(this, W, H + 20, 'popup_frame', 700, 520));
    c.add(slice(this, W, H - 220, 'hud_panel_wide', 440, 112));
    c.add(label(this, W, H - 224, 'Start over?', 54));
    c.add(this.add.text(W, H - 60, 'All levels and stars are cleared.\nYour Coins and settings stay.', {
      fontFamily: FONT, fontSize: '38px', color: NAVY, fontStyle: '700', align: 'center',
    }).setOrigin(0.5));
    c.add(button(this, {
      x: W - 150, y: H + 130, w: 260, h: 104, texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed',
      text: 'Cancel', textSize: 42, onClick: () => c.destroy(true),
    }));
    c.add(button(this, {
      x: W + 150, y: H + 130, w: 260, h: 104, texture: 'btn_pill_lime_normal', pressed: 'btn_pill_lime_pressed',
      icon: 'icon_restart', text: 'Reset', textSize: 42, onClick: async () => {
        await resetProgress();
        app.levelId = 1;
        this.scene.start(from === 'Play' ? 'Home' : from);
      },
    }));
  }
}
