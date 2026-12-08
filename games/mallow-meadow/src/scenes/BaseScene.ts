import Phaser from "phaser";

/**
 * Scenes build their whole display from state in build(), so turning the device just rebuilds the
 * other orientation's layout (portrait is composed separately, not cropped).
 */
export abstract class BaseScene extends Phaser.Scene {
  get W() { return this.scale.width; }
  get H() { return this.scale.height; }
  get portrait() { return this.scale.height > this.scale.width; }
  /** Pick a value for the current orientation. */
  lp<T>(landscape: T, portrait: T): T { return this.portrait ? portrait : landscape; }

  abstract build(): void;

  relayout() {
    if (!this.cameras?.main) return;
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.children.removeAll(true);
    this.cameras.main.setSize(this.W, this.H);
    this.build();
  }

  /** Full-screen background for the orientation. */
  bg(key: string) {
    const img = this.add.image(0, 0, `${key}-${this.portrait ? "portrait" : "landscape"}`).setOrigin(0, 0);
    img.setDisplaySize(this.W, this.H);
    return img;
  }
}
