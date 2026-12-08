import Phaser from "phaser";
import "@fontsource/fredoka/latin-500.css";
import "@fontsource/fredoka/latin-600.css";
import "@fontsource/fredoka/latin-700.css";
import { platform } from "./shell/platform";
import { app } from "./game/app";
import { audio } from "./game/audio";
import { TitleScene, SelectScene } from "./scenes/MenuScenes";
import { PlayScene } from "./scenes/PlayScene";
import { EditorScene } from "./scenes/EditorScene";
import { BootScene } from "./scenes/BootScene";
import { AnimScene } from "./scenes/AnimScene";
import { installConsole } from "./shell/console";

async function main() {
  platform.loading(0.1);
  await platform.init();
  platform.loading(0.4);
  await app.boot();
  const st = app.progress.data.settings;
  audio.sfxOn = st.sfx; audio.musicOn = st.music; audio.platformMuted = platform.muted;
  platform.onMute((m) => { audio.platformMuted = m; audio.apply(); });
  platform.onResume(() => audio.setPaused(false));
  platform.onPlayer(() => { if (confirm("You signed in or out of DareHop. Reload the game to use your account's save?")) location.reload(); });
  try { await Promise.all([document.fonts.load("600 20px Fredoka"), document.fonts.load("700 20px Fredoka"), document.fonts.load("500 20px Fredoka")]); } catch { /* fonts optional */ }
  platform.loading(0.8);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#0b0f22",
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    render: { antialias: true, roundPixels: false },
    banner: false,
    scene: [],
  });
  game.scene.add("boot", BootScene, false);
  game.scene.add("title", TitleScene, false);
  game.scene.add("select", SelectScene, false);
  game.scene.add("play", PlayScene, false);
  game.scene.add("editor", EditorScene, false);
  game.scene.add("anim", AnimScene, false);
  platform.onPause(() => {
    audio.setPaused(true);
    const ps = game.scene.getScene("play") as PlayScene | null;
    if (ps && game.scene.isActive("play")) ps.onPlatformPause();
  });
  document.getElementById("boot")?.remove();

  game.scene.start("boot");
  installConsole(game);
  // test link: changing the #switches reloads with them
  if (!platform.isPortal) window.addEventListener("hashchange", () => location.reload());
}

void main();
