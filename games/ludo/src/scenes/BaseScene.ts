// Base for every screen: the landscape/portrait background and re-layout when the orientation or
// window size changes. Each screen builds its objects once and positions them in `layout()`.

import Phaser from 'phaser';

export abstract class BaseScene extends Phaser.Scene {
  protected bg!: Phaser.GameObjects.Image;

  get land() { return this.scale.width >= this.scale.height; }
  get W() { return this.scale.width; }
  get H() { return this.scale.height; }

  /** Adds the background and hooks layout(); call first in create(). */
  protected setup() {
    this.bg = this.add.image(0, 0, 'bg_landscape_1920x1080').setOrigin(0).setDepth(-100);
    // Only a change of game size (landscape <-> portrait) needs a new layout; the FIT scale mode
    // handles plain window resizes (and the phone keyboard opening) by itself.
    let size = `${this.W}x${this.H}`;
    const onResize = () => {
      const now = `${this.W}x${this.H}`;
      if (now === size) return;
      size = now;
      this.placeBg();
      this.layout();
    };
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off('resize', onResize));
    this.cameras.main.fadeIn(180, 20, 40, 80);
  }

  protected placeBg() {
    this.bg.setTexture(this.land ? 'bg_landscape_1920x1080' : 'bg_portrait_1080x1920');
    const s = Math.max(this.W / this.bg.width, this.H / this.bg.height);
    this.bg.setScale(s).setPosition((this.W - this.bg.width * s) / 2, (this.H - this.bg.height * s) / 2);
  }

  /** Positions everything for the current orientation. */
  abstract layout(): void;

  /** Builds the screen; call after setup(). */
  protected ready() {
    this.placeBg();
    this.layout();
  }

  /** Fades out, then starts another screen. */
  go(key: string, data?: object) {
    if (this.input) this.input.enabled = false;
    this.cameras.main.fadeOut(160, 20, 40, 80);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(key, data));
  }
}

/** Promise helpers on a scene's own clock and tweens (both stop while the scene is paused). */
export function wait(scene: Phaser.Scene, ms: number) {
  return new Promise<void>((resolve) => scene.time.delayedCall(ms, resolve));
}

export function tweenP(scene: Phaser.Scene, cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
  return new Promise<void>((resolve) => {
    scene.tweens.add({ ...cfg, onComplete: () => resolve() });
  });
}
