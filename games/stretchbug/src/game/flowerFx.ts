import Phaser from 'phaser';

/** Flower sprites from tools/make-fx.py (72x72) and a loose petal (40x26, tinted in code). */
const FLOWERS = ['fx_flower_pink', 'fx_flower_lilac', 'fx_flower_white', 'fx_flower_yellow', 'fx_flower_sky'];
const PETAL_TINTS = [0xff96be, 0xd6b2ff, 0xfff6ea, 0xffe25c, 0x9edeff];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/**
 * The flower effects shown when the bug moves (Play and the Home demo board):
 *  - bloom: a flower pops up on each block the bug fills, then floats up and fades
 *  - petals: petals flick off behind the head as it moves
 *  - burst: a ring of small flowers bursts out where a slide stops
 *  - shower: flowers and petals rain over the board when a level is cleared
 *  - puff: petals pop out of the head toward a blocked direction
 *  - ambient (static): flowers and petals drift down behind the screen's buttons (Home, Level Select, Play)
 * Sizes follow the board's cell size. Every sprite removes itself when its tween ends.
 */
export class FlowerFx {
  /** Settings > Flowers off: about half the flowers and petals, no drifting ones (set from the saved setting). */
  static light = false;
  constructor(private scene: Phaser.Scene, private depth = 20) {}
  private n(full: number) { return FlowerFx.light ? Math.max(1, Math.round(full / 2)) : full; }

  private flower(x: number, y: number, px: number) {
    const img = this.scene.add.image(x, y, pick(FLOWERS)).setDepth(this.depth);
    img.setScale(px / 72).setAngle(rnd(-40, 40));
    return img;
  }

  bloom(x: number, y: number, cell: number, twin = !FlowerFx.light && Math.random() < 0.6) {
    if (twin) this.scene.time.delayedCall(70, () => this.bloom(x + rnd(-0.22, 0.22) * cell, y + rnd(-0.22, 0.22) * cell, cell * 0.75, false));
    const img = this.flower(x + rnd(-0.14, 0.14) * cell, y + rnd(-0.14, 0.14) * cell, cell * rnd(0.44, 0.58));
    const s = img.scale;
    img.setScale(0);
    this.scene.tweens.add({
      targets: img, scale: s * 1.12, duration: 170, ease: 'Back.easeOut',
      onComplete: () => this.scene.tweens.add({
        targets: img, y: img.y - cell * 0.38, scale: s * 0.7, angle: img.angle + rnd(-50, 50), alpha: 0,
        delay: 220, duration: 640, ease: 'Sine.easeIn', onComplete: () => img.destroy(),
      }),
    });
  }

  /** (dx, dy) is the move direction; petals fly out behind the head. */
  petals(x: number, y: number, cell: number, dx: number, dy: number, n = 2, spread = 0.9) {
    const back = Math.atan2(-dy, -dx);
    n = this.n(n);
    for (let i = 0; i < n; i++) {
      const a = back + rnd(-spread, spread);
      const d = cell * rnd(0.45, 0.85);
      const img = this.scene.add.image(x - dx * cell * 0.25, y - dy * cell * 0.25, 'fx_petal')
        .setDepth(this.depth).setTint(pick(PETAL_TINTS)).setScale((cell * rnd(0.28, 0.38)) / 40).setAngle(rnd(0, 360));
      this.scene.tweens.add({
        targets: img, x: img.x + Math.cos(a) * d, y: img.y + Math.sin(a) * d + cell * 0.15,
        angle: img.angle + rnd(-260, 260), alpha: 0, scale: img.scale * 0.6,
        duration: rnd(420, 620), ease: 'Cubic.easeOut', onComplete: () => img.destroy(),
      });
    }
  }

  burst(x: number, y: number, cell: number, n = 10) {
    this.petals(x, y, cell, 0, 0, 6, Math.PI);
    n = this.n(n);
    const glow = this.scene.add.image(x, y, 'glow_soft').setDepth(this.depth - 1).setAlpha(0.7)
      .setScale((cell * 0.6) / 128).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: glow, scale: (cell * 1.8) / 128, alpha: 0, duration: 420, onComplete: () => glow.destroy() });
    const turn = rnd(0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2 + rnd(-0.25, 0.25);
      const d = cell * rnd(0.6, 1.0);
      const img = this.flower(x, y, cell * rnd(0.3, 0.4));
      const s = img.scale;
      img.setScale(s * 0.2);
      this.scene.tweens.add({
        targets: img, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, scale: s, angle: img.angle + rnd(-120, 120),
        duration: 360, ease: 'Cubic.easeOut',
        onComplete: () => this.scene.tweens.add({
          targets: img, alpha: 0, scale: s * 0.5, y: img.y + cell * 0.2, duration: 380, ease: 'Sine.easeIn', onComplete: () => img.destroy(),
        }),
      });
    }
  }

  /** Petals pop out of the head toward a blocked direction (dx, dy), as if it bonked a wall. */
  puff(x: number, y: number, cell: number, dx: number, dy: number) {
    this.petals(x + dx * cell * 0.45, y + dy * cell * 0.45, cell, -dx, -dy, 5, 1.2);
  }

  /** Flowers and petals fall over the area (x, y, w, h = the board) for about a second. */
  shower(x: number, y: number, w: number, h: number, cell: number, n = 40) {
    n = this.n(n);
    for (let i = 0; i < n; i++) {
      this.scene.time.delayedCall(rnd(0, 1100), () => {
        const p = this.scene.add.image(x + rnd(0, 1) * w, y - cell * rnd(0.1, 0.6), 'fx_petal').setDepth(this.depth)
          .setTint(pick(PETAL_TINTS)).setScale((cell * rnd(0.26, 0.36)) / 40).setAngle(rnd(0, 360));
        this.scene.tweens.add({
          targets: p, y: y + h * rnd(0.4, 1.0), x: p.x + rnd(-0.8, 0.8) * cell, angle: p.angle + rnd(-360, 360), alpha: 0,
          duration: rnd(1200, 1800), ease: 'Sine.easeIn', onComplete: () => p.destroy(),
        });
      });
    }
    for (let i = 0; i < n; i++) {
      this.scene.time.delayedCall(rnd(0, 900), () => {
        const img = this.flower(x + rnd(0.05, 0.95) * w, y - cell * rnd(0.2, 0.8), cell * rnd(0.3, 0.5));
        this.scene.tweens.add({
          targets: img, y: y + h * rnd(0.55, 1.0), x: img.x + rnd(-0.6, 0.6) * cell, angle: img.angle + rnd(-220, 220),
          duration: rnd(1100, 1600), ease: 'Sine.easeIn',
          onComplete: () => this.scene.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.6, duration: 260, onComplete: () => img.destroy() }),
        });
      });
    }
  }

  /**
   * Flowers and petals drifting down behind the buttons, for the whole life of a scene. `every` ms between new
   * ones. Needs the background below depth -5 (addBg puts it at -10). Stops with the scene (scene timers end).
   */
  static ambient(scene: Phaser.Scene, every = 420, depth = -5) {
    if (FlowerFx.light) return;
    const W = scene.scale.width, H = scene.scale.height;
    const spawn = (warm = false) => {
      const flower = Math.random() < 0.45;
      const img = flower
        ? scene.add.image(rnd(0, W), -60, pick(FLOWERS)).setScale(rnd(0.7, 1.15))
        : scene.add.image(rnd(0, W), -40, 'fx_petal').setTint(pick(PETAL_TINTS)).setScale(rnd(1.1, 1.7));
      img.setDepth(depth).setAngle(rnd(0, 360)).setAlpha(rnd(0.75, 0.95));
      if (warm) img.y = rnd(0, H);   // the first few start already on screen
      const dur = rnd(7000, 11000) * (warm ? (H - img.y) / H : 1);
      scene.tweens.add({ targets: img, y: H + 60, angle: img.angle + rnd(-300, 300), duration: dur, onComplete: () => img.destroy() });
      scene.tweens.add({ targets: img, x: img.x + rnd(-120, 120), duration: rnd(1600, 2600), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    };
    for (let i = 0; i < Math.round(9000 / every / 2); i++) spawn(true);
    scene.time.addEvent({ delay: every, loop: true, callback: () => spawn() });
  }
}
