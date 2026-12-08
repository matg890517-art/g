import Phaser from "phaser";
import { THEME_LAYERS } from "../art";

const FACTORS = [0.1, 0.3, 0.6];
const BOTTOM_HIDDEN = 0.07; // part of each layer below the ground line (the terrain covers it)

/**
 * The stage's 3 painted layers, drawn in screen pixels behind the play camera, moving at 10 / 30 / 60% of its scroll.
 * Each layer is 3 plain images laid edge to edge (cheaper on phones than a tiling shader).
 */
export class BgScene extends Phaser.Scene {
  private layers: { imgs: Phaser.GameObjects.Image[]; w: number }[] = [];
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private groundFrac!: () => number;
  private keys: string[] = [];

  constructor() {
    super("bg");
  }

  init(data: { theme: string; camera: Phaser.Cameras.Scene2D.Camera; groundFrac: () => number }) {
    this.cam = data.camera;
    this.groundFrac = data.groundFrac;
    this.keys = THEME_LAYERS[data.theme];
  }

  create() {
    this.layers = this.keys.map((k) => ({ imgs: [0, 1, 2].map(() => this.add.image(0, 0, k).setOrigin(0, 0)), w: 1 }));
    this.scale.on("resize", this.layout, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
    this.layout();
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const ground = H * this.groundFrac();
    const full = ground / (1 - BOTTOM_HIDDEN);
    this.layers.forEach((l, i) => {
      // far layer fills the sky; mid and near stay in proportion to the screen width (portrait would blow them up)
      const lh = i === 0 ? full : Math.min(full, W * 0.75);
      const src = l.imgs[0];
      const s = lh / src.height;
      l.w = Math.floor(src.width * s);
      for (const img of l.imgs) img.setScale(s).setY(ground + lh * BOTTOM_HIDDEN - lh);
    });
    this.update();
  }

  update() {
    if (!this.cam) return;
    const x = this.cam.worldView.x * this.cam.zoom;
    this.layers.forEach((l, i) => {
      const off = ((x * FACTORS[i]) % l.w + l.w) % l.w;
      l.imgs.forEach((img, k) => img.setX(Math.round(k * l.w - off) - k)); // 1px overlap hides seams
    });
  }
}
