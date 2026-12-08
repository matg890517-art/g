// Who starts (design 04_deciding): a highlight cycles round the seats in use for about 1.5 s and
// stops on the randomly drawn starter, then the match begins.

import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { COLOUR_KEYS, COLOUR_NAMES, type Seat } from '../rules/board';
import { random } from '../rules/dice';
import { createMatch, drawStarter, seatsInUse, type MatchConfig } from '../rules/engine';
import { INK, text } from '../ui/theme';
import { ribbon, roundRect } from '../ui/widgets';
import { BaseScene } from './BaseScene';

export class Decide extends BaseScene {
  private group!: Phaser.GameObjects.Container;
  private title!: Phaser.GameObjects.Container;
  private label!: Phaser.GameObjects.Container;
  private labelText!: Phaser.GameObjects.Text;
  private pawns: Phaser.GameObjects.Image[] = [];
  private glows: Phaser.GameObjects.Image[] = [];
  private arrow!: Phaser.GameObjects.Image;
  private seats: Seat[] = [];

  constructor() { super('Decide'); }

  create(data: { config: MatchConfig }) {
    this.setup();
    const state = createMatch(data.config);
    this.seats = seatsInUse(state);
    const starter = drawStarter(state, random);
    state.current = starter;

    this.title = ribbon(this, 0, 0, 820, 160, 'Who starts?', 70);
    this.group = this.add.container(0, 0);
    const rays = this.add.image(0, -330, 'glow_burst_rays').setScale(3.2).setAlpha(0.7);
    this.tweens.add({ targets: rays, angle: 360, duration: 12000, repeat: -1 });
    const dice = this.add.image(0, -330, 'dice_3d_rest').setScale(1.4);
    this.tweens.add({ targets: dice, angle: { from: -8, to: 8 }, duration: 300, yoyo: true, repeat: -1 });
    const ground = this.add.ellipse(0, 150, 1100, 200, 0xd9b27a, 0.75);
    this.group.add([rays, dice, ground]);
    this.pawns = [];
    this.glows = [];
    const n = this.seats.length;
    this.seats.forEach((seat, i) => {
      const x = (i - (n - 1) / 2) * 250;
      const glow = this.add.image(x, 40, 'glow_soft').setScale(2.6).setAlpha(0);
      const p = this.add.image(x, 160, `token_${COLOUR_KEYS[seat]}`).setOrigin(0.5, 0.95).setScale(1.6);
      this.glows.push(glow);
      this.pawns.push(p);
      this.group.add([glow, p]);
    });
    this.arrow = this.add.image(0, -170, 'icon_next').setAngle(90).setScale(0.7).setTint(0xffc21a).setVisible(false);
    this.group.add(this.arrow);

    this.label = this.add.container(0, 0);
    this.label.add(roundRect(this, 520, 120, 36, 0xfff3dc, 1, { w: 7, color: 0x8a5a2b }));
    this.labelText = text(this, 0, -4, '...', 60, { color: INK });
    this.label.add(this.labelText);
    this.ready();
    // Started while DareHop has the game paused: hold here until it resumes (main-hooks resumes us).
    this.events.once(Phaser.Scenes.Events.UPDATE, () => { if (app.platformPaused) this.scene.pause(); });

    // Cycle: fast at first, slowing down, ending on the starter (about 1.5 s).
    const startIdx = this.seats.indexOf(starter);
    const steps = n * 2 + startIdx + 1;
    let i = 0;
    let t = 0;
    for (let k = 0; k < steps; k++) {
      const delay = 60 + (k / steps) * 140;
      t += delay;
      this.time.delayedCall(t, () => { this.highlight(i % n); audio.play('tick'); i++; });
    }
    const total = Math.max(t, 1450);
    this.time.delayedCall(total + 50, () => {
      this.highlight(startIdx, true);
      audio.play('pop');
      this.labelText.setText(`${state.mode === 'vs' && starter === 0 ? 'You start!' : `${state.mode === 'vs' ? COLOUR_NAMES[starter] : state.names[starter]} starts!`}`);
      if (this.labelText.width > 480) this.labelText.setScale(480 / this.labelText.width);
      this.tweens.add({ targets: this.label, scale: { from: 0.8, to: 1 }, duration: 200, ease: 'Back.Out' });
    });
    this.time.delayedCall(total + 1000, () => this.go('Game', { state }));
  }

  private highlight(idx: number, final = false) {
    this.glows.forEach((g, i) => g.setAlpha(i === idx ? 1 : 0));
    this.pawns.forEach((p, i) => p.setScale(i === idx ? 1.8 : 1.6));
    const p = this.pawns[idx];
    this.arrow.setVisible(true).setPosition(p.x, p.y - 330);
    if (final) this.tweens.add({ targets: this.arrow, y: this.arrow.y - 20, duration: 300, yoyo: true, repeat: -1 });
  }

  layout() {
    const { land, W } = this;
    this.title.setPosition(W / 2, land ? 105 : 190);
    this.group.setPosition(W / 2, land ? 680 : 1080).setScale(land ? 1 : Math.min(1, 1000 / (this.seats.length * 250 + 120)));
    this.label.setPosition(W / 2, land ? 975 : 1560);
  }
}
