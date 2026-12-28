/**
 * Loads the art (progress bar + DareHop loading progress), then picks the first screen:
 * ?level=N → that level; first launch → straight into level 1; else the map.
 */
import Phaser from "phaser";
import { dpr } from "../ui/dpr";
import { onlineBlocked } from "../game/online";
import { platform } from "../platform/platform";
import { SW } from "../debug/switches";
import { store } from "../game/app";
import { loadArt, makeAnims, makeRuntimeArt } from "../art/art";
import { FONT } from "../ui/kit";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const D = dpr();
    const bw = Math.min(420 * D, W * 0.7);
    this.add.text(W / 2, H / 2 - 52 * D, "Tumble Tanks", { fontFamily: FONT, fontSize: `${44 * D}px`, fontStyle: "800", color: "#ffd84a" }).setOrigin(0.5).setStroke("#1a2240", 8 * D);
    const g = this.add.graphics();
    const draw = (p: number) => {
      g.clear();
      g.fillStyle(0x1a2240, 1).fillRoundedRect(W / 2 - bw / 2 - 4 * D, H / 2 - 4 * D, bw + 8 * D, 30 * D, 15 * D);
      g.fillStyle(0x2a3460, 1).fillRoundedRect(W / 2 - bw / 2, H / 2, bw, 22 * D, 11 * D);
      if (p > 0) g.fillStyle(0x58b04a, 1).fillRoundedRect(W / 2 - bw / 2, H / 2, Math.max(22 * D, bw * p), 22 * D, 11 * D);
    };
    draw(0);
    this.load.on("progress", (p: number) => {
      draw(p);
      platform.loading(0.5 + 0.48 * p);
    });
    loadArt(this);
  }

  create(): void {
    makeAnims(this);
    makeRuntimeArt(this);
    platform.loading(1);
    // an invite link opens the room it names
    if ((window as any).DareHop?.rooms?.invite && !onlineBlocked()) this.scene.start("online");
    else if (SW.level !== null) this.scene.start("battle", { level: SW.level });
    else if (!store.data.played && !SW.unlock) this.scene.start("battle", { level: 1 });
    else this.scene.start("map");
  }
}
