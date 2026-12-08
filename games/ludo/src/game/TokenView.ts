// One token: the pawn sprite, the pulsing ring shown when it is a legal move, and the stack count
// badge (3+ tokens of one colour on a square). Positioned in board space at its square's centre.

import Phaser from 'phaser';
import { COLOUR_KEYS, type Seat } from '../rules/board';
import { text } from '../ui/theme';
import { CELL } from './BoardView';

/** Pawn height in board px on a square, in base and in the finish triangle. */
export const TOKEN_H = { board: CELL * 1.12, base: CELL * 1.45, finish: CELL * 0.62 };

export class TokenView extends Phaser.GameObjects.Container {
  readonly pawn: Phaser.GameObjects.Image;
  readonly ring: Phaser.GameObjects.Image;
  /** Legal-move highlight under the token: a soft gold glow and a bright white/gold ring. */
  private glow: Phaser.GameObjects.Image;
  private halo: Phaser.GameObjects.Graphics;
  readonly badge: Phaser.GameObjects.Container;
  /** Tap area (a bit larger than the pawn so it is easy to hit on a phone). */
  readonly hit: Phaser.GameObjects.Zone;
  private pulse: Phaser.Tweens.Tween | null = null;
  private badgeText: Phaser.GameObjects.Text;
  /** Display height the token should have where it stands. */
  size = TOKEN_H.base;

  constructor(scene: Phaser.Scene, readonly seat: Seat, readonly index: number) {
    super(scene, 0, 0);
    this.glow = scene.add.image(0, CELL * 0.22, 'glow_soft').setTint(0xfff2b0).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.halo = scene.add.graphics().setVisible(false);
    this.ring = scene.add.image(0, CELL * 0.2, 'legal_glow_ring').setVisible(false);
    this.pawn = scene.add.image(0, CELL * 0.3, `token_${COLOUR_KEYS[seat]}`).setOrigin(0.5, 0.93);
    this.badge = scene.add.container(CELL * 0.32, -CELL * 0.55).setVisible(false);
    const b = scene.add.image(0, 0, 'stack_badge_blank').setDisplaySize(CELL * 0.5, CELL * 0.5);
    this.badgeText = text(scene, 0, -1, '3', 22, { color: '#3a2a20' });
    this.badge.add([b, this.badgeText]);
    this.hit = scene.add.zone(0, 0, CELL * 1.2, CELL * 1.5).setInteractive({ useHandCursor: true });
    this.add([this.glow, this.halo, this.ring, this.pawn, this.badge, this.hit]);
    this.setSizeTo(TOKEN_H.base);
  }

  setSizeTo(h: number) {
    this.size = h;
    this.pawn.setScale(h / this.pawn.height);
    this.ring.setDisplaySize(h * 1.05, h * 0.55);
    // Glow behind the whole pawn, and a bright ring at its foot with a dark rim so it reads on every colour.
    this.glow.setDisplaySize(h * 1.9, h * 1.9).setPosition(0, CELL * 0.3 - h * 0.42);
    const rx = Math.max(h * 0.62, CELL * 0.55);
    const ry = rx * 0.42;
    const y = CELL * 0.26;
    const t = Math.max(5, h * 0.09);
    this.halo.clear()
      .fillStyle(0xffffff, 0.9).fillEllipse(0, y, rx * 2, ry * 2)
      .lineStyle(t + 6, 0x5a3200, 0.55).strokeEllipse(0, y, rx * 2 + 4, ry * 2 + 4)
      .lineStyle(t, 0xffc21a, 1).strokeEllipse(0, y, rx * 2, ry * 2)
      .lineStyle(Math.max(2, t * 0.4), 0xffffff, 1).strokeEllipse(0, y, rx * 2 - t, ry * 2 - t * 0.6);
    this.hit?.setSize(Math.max(CELL * 1.1, h * 0.95), Math.max(CELL * 1.3, h * 1.2)).setPosition(0, CELL * 0.3 - h * 0.5);
    if (this.hit?.input) (this.hit.input.hitArea as Phaser.Geom.Rectangle).setSize(this.hit.width, this.hit.height);
  }

  setBadge(n: number) {
    this.badge.setVisible(n >= 3);
    if (n >= 3) this.badgeText.setText(String(n));
  }

  setLegal(on: boolean) {
    this.ring.setVisible(on);
    this.glow.setVisible(on);
    this.halo.setVisible(on);
    this.pulse?.stop();
    this.pulse = null;
    this.scene.tweens.killTweensOf([this.ring, this.glow, this.halo]);
    this.pawn.setScale(this.size / this.pawn.height);
    this.ring.setAlpha(1);
    this.glow.setAlpha(1);
    this.halo.setAlpha(1);
    if (on) {
      const s = this.size / this.pawn.height;
      this.pulse = this.scene.tweens.add({ targets: this.pawn, scale: s * 1.12, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.scene.tweens.add({ targets: [this.ring, this.glow], alpha: 0.65, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.scene.tweens.add({ targets: this.halo, alpha: 0.85, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
  }
}
