import Phaser from "phaser";
import fontUrl from "@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2?url";
import fontUrl6 from "@fontsource/baloo-2/files/baloo-2-latin-600-normal.woff2?url";
import { platform } from "./game/platform";
import { readSwitches } from "./game/switches";
import { installKeyboard } from "./game/controls";
import { BootScene } from "./game/scenes/BootScene";
import { BgScene } from "./game/scenes/BgScene";
import { MenuScene } from "./game/scenes/MenuScene";
import { PlayScene } from "./game/scenes/PlayScene";
import { HudScene } from "./game/scenes/HudScene";
import { LookScene } from "./game/scenes/LookScene";
import { AnimScene } from "./game/scenes/AnimScene";
import { installDebug } from "./game/debug";
import { sfx } from "./game/audio";

async function loadFonts() {
  try {
    const faces = [new FontFace("Baloo 2", `url(${fontUrl})`, { weight: "700 800" }), new FontFace("Baloo 2", `url(${fontUrl6})`, { weight: "400 600" })];
    await Promise.all(faces.map(async (f) => { await f.load(); (document as any).fonts.add(f); }));
  } catch { /* system font fallback */ }
}

async function boot() {
  platform.loading(0.1);
  await Promise.all([platform.init(), loadFonts()]);
  platform.loading(0.6);
  readSwitches();
  installKeyboard();
  // sound follows DareHop on every screen; the scenes only add what they draw
  const applySound = () => { sfx.muted = platform.hostMuted || platform.save.muted; };
  applySound();
  sfx.setPaused(platform.paused);
  platform.onMute.push(applySound);
  platform.onPause.push(() => sfx.setPaused(true));
  platform.onResume.push(() => sfx.setPaused(false));

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#efe6d2",
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    banner: false,
    fps: { target: 60 },
    render: { antialias: true },
    input: { activePointers: 4 },
    scene: [BootScene, MenuScene, BgScene, PlayScene, HudScene, LookScene, AnimScene],
  });
  installDebug(game);
  // keep sound and play in step with the tab
  document.addEventListener("visibilitychange", () => {
    if (!platform.sdk) sfx.setPaused(document.hidden);
  });
}

boot();
