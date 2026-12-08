/**
 * DareHop "player" event: the player signed in or out while playing. Saves and coins stay where they
 * were until the game reloads, so a banner at the top offers a reload (tap it to reload).
 */
import Phaser from "phaser";
import { platform } from "../platform/darehop";
import { FONT } from "./widgets";

export function showReloadNotice(game: Phaser.Game) {
  const scene = [...game.scene.getScenes(true)].pop();
  if (!scene) return;
  void platform.flush();
  const W = game.scale.width;
  const msg = "Your DareHop account changed. Tap here to reload and use it.";
  const t = scene.add.text(0, 0, msg, { fontFamily: FONT, fontSize: "34px", fontStyle: "600", color: "#ffffff", align: "center", wordWrap: { width: Math.min(W - 120, 900) } }).setOrigin(0.5);
  const bg = scene.add.rectangle(0, 0, t.width + 80, t.height + 44, 0x6b2140, 0.95).setStrokeStyle(4, 0xffd84d);
  const c = scene.add.container(W / 2, -120, [bg, t]).setDepth(200);
  bg.setInteractive({ useHandCursor: true }).on("pointerdown", () => { void platform.flush().then(() => location.reload()); });
  scene.tweens.add({ targets: c, y: 40 + bg.height / 2, duration: 300, ease: "Back.easeOut" });
}
