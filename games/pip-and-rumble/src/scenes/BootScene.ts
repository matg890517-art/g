// Loads the art, reports progress to DareHop, then opens the first scene.
import Phaser from "phaser";
import { preloadArt } from "../render/art";
import { platform } from "../shell/platform";
import { app } from "../game/app";

export class BootScene extends Phaser.Scene {
  constructor() { super("boot"); }
  preload() {
    const W = this.scale.width, H = this.scale.height;
    const bar = this.add.graphics();
    this.load.on("progress", (p: number) => {
      platform.loading(0.8 + p * 0.19);
      bar.clear(); bar.fillStyle(0x2a3260); bar.fillRoundedRect(W / 2 - 120, H / 2 - 6, 240, 12, 6);
      bar.fillStyle(0x3ddc84); bar.fillRoundedRect(W / 2 - 120, H / 2 - 6, 240 * p, 12, 6);
    });
    this.load.on("loaderror", (f: { key: string }) => console.warn("[pip-rumble] missing art", f.key));
    preloadArt(this);
  }
  create() {
    const sw = app.sw;
    if (sw.anim) this.scene.start("anim");
    else if (sw.edit) this.scene.start("editor");
    else if (sw.level !== null) this.scene.start("play", { index: Math.max(0, Math.min(app.levels.length - 1, sw.level - 1)) });
    else this.scene.start("title");
    platform.loading(1);
  }
}
