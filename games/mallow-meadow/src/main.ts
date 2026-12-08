import { wallet } from "./state/wallet";
import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { GameScene } from "./scenes/GameScene";
import { HomeScene } from "./scenes/HomeScene";
import { LoadingScene } from "./scenes/LoadingScene";
import { MapScene } from "./scenes/MapScene";
import { PopupScene } from "./scenes/PopupScene";
import { isPortraitWindow, sizeFor } from "./ui/layout";
import { VERSION } from "./version";
import { store } from "./state/store";
import { platform } from "./platform/darehop";
import { sound } from "./audio/sound";
import "./style.css";

const size = sizeFor(isPortraitWindow());

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: size.w,
  height: size.h,
  backgroundColor: "#cfe7b8",
  banner: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, powerPreference: "high-performance" },
  fps: { target: 60 },
  input: { activePointers: 2 },
  scene: [BootScene, LoadingScene, HomeScene, MapScene, GameScene, PopupScene],
});

/** Landscape and portrait are separate layouts: switch the design size when the window turns. */
let portrait = isPortraitWindow();
function onResize() {
  const p = isPortraitWindow();
  if (p === portrait) return;
  portrait = p;
  const s = sizeFor(p);
  game.scale.setGameSize(s.w, s.h);
  for (const sc of game.scene.getScenes(false)) {
    const r = sc as unknown as { relayout?: () => void };
    // Only scenes on screen (running, or paused under a popup); the popup is rebuilt last.
    if (sc.scene.isActive() || sc.scene.isPaused()) r.relayout?.();
  }
}
window.addEventListener("resize", onResize);
window.addEventListener("orientationchange", () => setTimeout(onResize, 120));

// Test and debug hooks (no network, no portal access): used by the automated browser tests.
(window as unknown as { __mm: unknown }).__mm = { game, version: VERSION, store, platform, sound, wallet };
