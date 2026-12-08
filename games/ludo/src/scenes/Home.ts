// Home (design 02_home): logo, board illustration (pawns and dice), Continue (only with a saved
// match), Play vs Computer, Local, How to Play, and the Settings icon.

import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { button, roundButton } from '../ui/widgets';
import { BaseScene } from './BaseScene';
import { overlay } from './Overlay';

export class Home extends BaseScene {
  private logo!: Phaser.GameObjects.Image;
  private art!: Phaser.GameObjects.Container;
  private buttons: Phaser.GameObjects.Container[] = [];
  private gear!: Phaser.GameObjects.Container;

  constructor() { super('Home'); }

  create() {
    this.setup();
    this.art = this.add.container(0, 0);
    const rays = this.add.image(0, -170, 'glow_burst_rays').setScale(3.4).setAlpha(0.55);
    this.tweens.add({ targets: rays, angle: 360, duration: 30000, repeat: -1 });
    const ground = this.add.ellipse(0, 0, 820, 150, 0xd9b27a, 0.75);
    const keys: [string, number, number, number][] = [['token_green', -150, -40, 1.55], ['token_yellow', 160, -45, 1.6], ['token_red', -290, 10, 1.75], ['token_blue', 300, 0, 1.6]];
    const pawns = keys.map(([k, x, y, s]) => this.add.image(x, y, k).setOrigin(0.5, 0.95).setScale(s));
    const dice = this.add.image(-10, 30, 'dice_3d_rest').setOrigin(0.5, 0.92).setScale(1.25);
    this.art.add([rays, ground, ...pawns, dice]);
    pawns.forEach((p, i) => this.tweens.add({ targets: p, y: p.y - 14, duration: 900 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.InOut', delay: i * 200 }));
    this.tweens.add({ targets: dice, angle: { from: -4, to: 4 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.logo = this.add.image(0, 0, 'logo_ludo_crown');
    this.tweens.add({ targets: this.logo, scale: '*=1.03', duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.buttons = [];
    const add = (label: string, colour: 'green' | 'yellow' | 'red' | 'blue', icon: string, fn: () => void) => {
      const b = button(this, 0, 0, { w: 640, h: 160, colour, label, icon, iconSize: 96, fontSize: 64, onClick: fn });
      this.buttons.push(b);
      return b;
    };
    if (app.saved) add('Continue', 'green', 'icon_play', () => this.go('Game', { state: app.saved, resumed: true }));
    add('Play vs Computer', 'yellow', 'icon_robot', () => this.go('Setup', { mode: 'vs' }));
    const local = add('Local', 'red', 'token_blue', () => this.go('Setup', { mode: 'local' }));
    const blue = local.getData('icon') as Phaser.GameObjects.Image;
    blue.setScale(80 / blue.height).x -= 16;
    const red = this.add.image(blue.x + 34, blue.y + 6, 'token_red').setScale(72 / 167);
    local.addAt(red, local.getIndex(blue) + 1);
    add('How to Play', 'blue', 'icon_book', () => void overlay().openHowTo());
    this.gear = roundButton(this, 0, 0, 118, 'blue', 'icon_gear', () => overlay().openSettings(), 0.56);
    // While a popup is open this scene is paused: hide the gear so it can't touch the popup's close button.
    const hide = () => this.gear.setVisible(false);
    const show = () => this.gear.setVisible(true);
    this.events.on(Phaser.Scenes.Events.PAUSE, hide);
    this.events.on(Phaser.Scenes.Events.RESUME, show);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.PAUSE, hide);
      this.events.off(Phaser.Scenes.Events.RESUME, show);
    });
    this.ready();
    audio.music('home');
  }

  layout() {
    const { land, W } = this;
    const n = this.buttons.length;
    if (land) {
      this.logo.setPosition(630, 300).setScale(0.92);
      this.art.setPosition(630, 900).setScale(0.95);
      const h = 165; const gap = 200;
      const top = 540 - ((n - 1) * gap) / 2;
      this.buttons.forEach((b, i) => { b.setPosition(1470, top + i * gap); b.setData('baseScale', h / 160).setScale(h / 160); });
      this.gear.setPosition(W - 80, 80);
    } else {
      this.logo.setPosition(540, 360).setScale(0.95);
      this.art.setPosition(540, 1010).setScale(0.95);
      const gap = 188;
      const top = 1240 + (4 - n) * 60;
      this.buttons.forEach((b, i) => { b.setPosition(540, top + i * gap); b.setData('baseScale', 1.15).setScale(1.15); });
      this.gear.setPosition(W - 80, 84);
    }
  }
}
