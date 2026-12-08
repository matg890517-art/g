// A player's corner panel (requirements doc: "Game" row of the screens table, and "States the
// designs need"): colour, name, Human/Computer icon, tokens still to bring home, dice, turn glow,
// "Thinking..." bubble for computer seats, and the place badge once finished.

import Phaser from 'phaser';
import { COLOUR_KEYS, type Seat } from '../rules/board';
import { SEAT_BTN, placeName, text } from '../ui/theme';
import { buttonBg, frame, pressable } from '../ui/widgets';

export type DiceState = 'idle' | 'rolling' | 'value' | 'disabled' | 'nomove';

/** The dice button in a panel (design 12_states: idle, rolling, disabled, no move). */
export class DiceView extends Phaser.GameObjects.Container {
  private glow: Phaser.GameObjects.Image;
  private btn: Phaser.GameObjects.Image;
  private face: Phaser.GameObjects.Image;
  private hand: Phaser.GameObjects.Image;
  private noMove: Phaser.GameObjects.Container;
  private again: Phaser.GameObjects.Container;
  private tweensOn: Phaser.Tweens.Tween[] = [];
  mode: DiceState = 'disabled';
  value = 5;
  onTap: (() => void) | null = null;

  constructor(scene: Phaser.Scene, readonly dw: number, readonly dh: number) {
    super(scene, 0, 0);
    const w = dw;
    const h = dh;
    this.glow = scene.add.image(0, 0, 'dice_button_idle_glow').setDisplaySize(w * 1.15, h * 1.18).setVisible(false);
    this.btn = scene.add.image(0, 0, 'dice_button_green').setDisplaySize(w, h);
    this.face = scene.add.image(0, -h * 0.02, 'dice_5');
    this.face.setScale((h * 0.66) / this.face.height);
    this.hand = scene.add.image(w * 0.2, h * 0.28, 'icon_tap_hand').setVisible(false);
    this.hand.setScale((h * 0.5) / this.hand.height);
    this.noMove = scene.add.container(0, h * 0.5).setVisible(false);
    const nm = buttonBg(scene, 'red', w * 0.95, h * 0.34);
    this.noMove.add([nm, text(scene, 0, -2, 'No move', Math.round(h * 0.2), { color: '#ffffff', stroke: '#8f1310' })]);
    this.again = scene.add.container(0, -h * 0.62).setVisible(false);
    const ag = buttonBg(scene, 'yellow', w * 1.1, h * 0.36);
    this.again.add([ag, text(scene, 0, -2, 'Roll again!', Math.round(h * 0.21), { color: '#ffffff', stroke: '#946000' })]);
    this.add([this.glow, this.btn, this.face, this.hand, this.noMove, this.again]);
    pressable(scene, this, w, h, () => { if (this.mode === 'idle') this.onTap?.(); });
    this.setData('disabled', true);
  }

  private stopFx() {
    this.tweensOn.forEach((t) => t.stop());
    this.tweensOn = [];
    this.face.setAngle(0);
    this.hand.setAlpha(1);
  }

  setMode(s: DiceState) {
    this.mode = s;
    this.stopFx();
    this.setData('disabled', s !== 'idle');
    this.glow.setVisible(s === 'idle');
    this.hand.setVisible(s === 'idle');
    this.noMove.setVisible(s === 'nomove');
    this.btn.setTexture(s === 'nomove' ? 'dice_button_disabled' : 'dice_button_green');
    this.btn.setDisplaySize(this.dw, this.dh);
    this.setAlpha(s === 'disabled' ? 0.62 : 1);
    if (s !== 'rolling') this.showValue(this.value);
    if (s === 'idle') {
      this.tweensOn.push(this.scene.tweens.add({ targets: this.glow, alpha: 0.35, duration: 450, yoyo: true, repeat: -1 }));
      this.tweensOn.push(this.scene.tweens.add({ targets: this.hand, y: this.dh * 0.18, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut' }));
    }
  }

  showValue(v: number) {
    this.value = v;
    this.face.setTexture(`dice_${v}`);
    this.face.setScale((this.dh * 0.66) / this.face.height).setAngle(0);
  }

  /** The 0.6 s tumble ending on `v` (requirements doc: Roll). */
  roll(v: number): Promise<void> {
    this.setMode('rolling');
    const frames = ['dice_roll_1', 'dice_roll_2', 'dice_roll_3'];
    let i = 0;
    const timer = this.scene.time.addEvent({
      delay: 70, repeat: 6, callback: () => {
        this.face.setTexture(frames[i++ % 3]);
        this.face.setScale((this.dh * 0.74) / this.face.height);
      },
    });
    const spin = this.scene.tweens.add({ targets: this.face, angle: { from: -25, to: 335 }, duration: 520, ease: 'Cubic.Out' });
    return new Promise((resolve) => {
      this.scene.time.delayedCall(540, () => {
        timer.remove();
        spin.stop();
        this.mode = 'value';
        this.showValue(v);
        this.face.setScale((this.dh * 0.8) / this.face.height);
        this.scene.tweens.add({ targets: this.face, scale: (this.dh * 0.66) / this.face.height, duration: 60, ease: 'Back.Out', onComplete: () => resolve() });
      });
    });
  }

  /** Shake for No move / three 6s (0.8 s with the label). */
  shake(): Promise<void> {
    return new Promise((resolve) => {
      this.scene.tweens.add({ targets: this.face, angle: { from: -14, to: 14 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => { this.face.setAngle(0); resolve(); } });
    });
  }

  /** "Roll again!" for 0.6 s. */
  rollAgain(): Promise<void> {
    this.again.setVisible(true).setScale(0.6).setAlpha(1);
    this.scene.tweens.add({ targets: this.again, scale: 1, duration: 160, ease: 'Back.Out' });
    return new Promise((resolve) => {
      this.scene.time.delayedCall(600, () => {
        this.scene.tweens.add({ targets: this.again, alpha: 0, duration: 120, onComplete: () => { this.again.setVisible(false); resolve(); } });
      });
    });
  }
}

export class PanelView extends Phaser.GameObjects.Container {
  readonly dice: DiceView;
  private card: Phaser.GameObjects.NineSlice;
  private glow: Phaser.GameObjects.Graphics;
  private glowTween: Phaser.Tweens.Tween | null = null;
  private pill: Phaser.GameObjects.Container;
  private minis: Phaser.GameObjects.Image[] = [];
  private bubble: Phaser.GameObjects.Container;
  private badge: Phaser.GameObjects.Container;
  private badgeImg: Phaser.GameObjects.Image;
  private badgeText: Phaser.GameObjects.Text;
  private bw: number;
  private bh: number;

  constructor(scene: Phaser.Scene, readonly seat: Seat, name: string, computer: boolean, w: number, h: number) {
    super(scene, 0, 0);
    this.bw = w; this.bh = h;
    this.glow = scene.add.graphics().setAlpha(0);
    this.card = frame(scene, 0, 0, w, h);
    const col = COLOUR_KEYS[seat];

    // Name ribbon in the seat colour, with a Human / Computer icon.
    const pw = w - 44;
    const ph = 78;
    this.pill = scene.add.container(0, 0);
    const pbg = buttonBg(scene, SEAT_BTN[seat], pw, ph);
    const icon = scene.add.image(-pw / 2 + 46, -3, computer ? 'icon_computer_monitor' : 'icon_human');
    icon.setScale(56 / icon.height);
    const label = text(scene, 26, -5, name, 40, { color: '#ffffff', stroke: ['#8f1310', '#1d6b12', '#946000', '#0d4a9a'][seat], strokeThickness: 6 });
    if (label.width > pw - 120) label.setScale((pw - 120) / label.width);
    this.pill.add([pbg, icon, label]);

    for (let i = 0; i < 4; i++) {
      const m = scene.add.image(0, 0, `token_${col}`);
      m.setScale(52 / m.height);
      this.minis.push(m);
    }

    this.dice = new DiceView(scene, 200, 144);

    this.badgeImg = scene.add.image(0, 0, 'badge_1st_gold');
    this.badgeImg.setScale(150 / this.badgeImg.height);
    this.badgeText = text(scene, 0, -18, '1st', 40, { color: '#ffffff', stroke: '#6b4a00', strokeThickness: 6 });
    this.badge = scene.add.container(0, 0, [this.badgeImg, this.badgeText]).setVisible(false);

    this.bubble = scene.add.container(0, 0).setVisible(false);
    const g = scene.add.graphics();
    g.fillStyle(0x1f6312, 0.25).fillRoundedRect(-118, -30, 236, 64, 30);
    g.fillStyle(0xffffff, 1).fillRoundedRect(-120, -34, 240, 64, 30);
    g.fillTriangle(-14, 28, 14, 28, 0, 50); // tail points down at the name
    this.bubble.add([g, text(scene, 0, -3, 'Thinking...', 32)]);

    this.add([this.glow, this.card, this.pill, ...this.minis, this.dice, this.badge, this.bubble]);
    this.layoutInside();
  }

  setBox(w: number, h: number) {
    this.bw = w; this.bh = h;
    this.card.setSize(w, h);
    this.layoutInside();
  }

  private layoutInside() {
    const { bw: w, bh: h } = this;
    const tall = h >= 330;
    this.pill.setPosition(0, -h / 2 + 58);
    if (tall) {
      // Landscape: name, tokens, dice stacked.
      const ty = -h / 2 + 136;
      this.minis.forEach((m, i) => m.setPosition((i - 1.5) * 48, ty));
      const ds = 1.06;
      this.dice.setScale(ds).setData('baseScale', ds).setPosition(0, h / 2 - (144 * ds) / 2 - 8);
      this.badge.setPosition(0, h / 2 - 82);
      this.bubble.setPosition(0, -h / 2 - 42); // above the name, so the mini tokens stay visible
    } else {
      // Portrait: name on top, tokens left and dice right below it.
      const y = 52;
      this.minis.forEach((m, i) => m.setPosition(-w / 2 + 62 + i * 44, y + 6));
      const ds = 0.86;
      this.dice.setScale(ds).setData('baseScale', ds).setPosition(w / 2 - 20 - (200 * ds) / 2, y);
      this.badge.setPosition(w / 2 - 105, y - 4);
      this.bubble.setPosition(0, -h / 2 - 42);
    }
    this.drawGlow();
  }

  private drawGlow() {
    const { bw: w, bh: h } = this;
    const g = this.glow.clear();
    for (let i = 5; i >= 1; i--) {
      g.lineStyle(i * 7, 0xffd84a, 0.16);
      g.strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 44);
    }
    g.lineStyle(7, 0xffe36b, 1).strokeRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 42);
  }

  /** Turn glow on or off (0.2 s). */
  setTurn(on: boolean) {
    this.glowTween?.stop();
    this.scene.tweens.add({ targets: this.glow, alpha: on ? 1 : 0, duration: 200 });
    if (on) {
      this.glowTween = this.scene.tweens.add({ targets: this.glow, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, delay: 200, ease: 'Sine.InOut' });
    }
  }

  setThinking(on: boolean) {
    if (on === this.bubble.visible) return;
    this.bubble.setVisible(on);
    if (on) { this.bubble.setScale(0.7); this.scene.tweens.add({ targets: this.bubble, scale: 1, duration: 150, ease: 'Back.Out' }); }
  }

  /** Mini tokens: bright for tokens still to bring home, dimmed for tokens already home. */
  setHome(n: number) {
    const col = COLOUR_KEYS[this.seat];
    this.minis.forEach((m, i) => m.setTexture(i < 4 - n ? `token_${col}` : `token_${col}_dimmed`).setAlpha(i < 4 - n ? 1 : 0.55));
  }

  /** Place badge 1st-3rd (and 4th) when the player is done; it pops in 0.5 s. */
  setPlace(place: number | null, animate: boolean) {
    if (!place) { this.badge.setVisible(false); this.dice.setVisible(true); return; }
    const key = ['badge_1st_gold', 'badge_2nd_silver', 'badge_3rd_bronze', 'badge_4th_grey'][place - 1];
    this.badgeImg.setTexture(key);
    this.badgeText.setText(placeName(place)).setStroke(['#7a5200', '#4a5565', '#6b3510', '#4a4a4a'][place - 1], 6);
    this.badge.setVisible(true);
    this.dice.setVisible(false);
    const s = 1;
    if (animate) {
      this.badge.setScale(0);
      this.scene.tweens.add({ targets: this.badge, scale: s, duration: 500, ease: 'Back.Out' });
    } else this.badge.setScale(s);
  }
}
