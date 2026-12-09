import Phaser from "phaser";
import { loadCommon, markLoaded } from "../art";
import { platform } from "../platform";
import { SW } from "../switches";
import { STAGES } from "../../core/data";
import { COL } from "../draw";
import { makeDrawnTextures } from "../drawn";

/** Loads the shared art (props, pickups, icons, menu sky), reports progress to DareHop, then opens the menu or ?level. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload() {
    const W = this.scale.width, H = this.scale.height;
    const g = this.add.graphics();
    this.load.on("progress", (p: number) => {
      platform.loading(0.6 + 0.4 * p * 0.99);
      g.clear();
      g.fillStyle(COL.ink, 0.15);
      g.fillRoundedRect(W / 2 - 120, H / 2 - 6, 240, 12, 6);
      g.fillStyle(COL.red, 1);
      g.fillRoundedRect(W / 2 - 120, H / 2 - 6, Math.max(12, 240 * p), 12, 6);
    });
    this.load.on("loaderror", (f: Phaser.Loader.File) => console.warn("art missing, using drawn shapes:", f.key));
    loadCommon(this);
  }

  create() {
    makeDrawnTextures(this);
    markLoaded(this);
    platform.loading(1);
    if (SW.anim) this.scene.start("anim");
    else if (SW.look) this.scene.start("look");
    else if (SW.level) this.scene.start("play", { stage: Math.min(STAGES.length, SW.level) - 1 });
    else this.scene.start("menu");
  }
}
