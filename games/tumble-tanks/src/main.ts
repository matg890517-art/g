import "@fontsource/baloo-2/latin-600.css";
import "@fontsource/baloo-2/latin-800.css";
import Phaser from "phaser";
import { platform } from "./platform/platform";
import { readSwitches, SW } from "./debug/switches";
import { app, applyMute, freezeScenes, store, wirePlatform } from "./game/app";
import { sfx } from "./audio/sfx";
import { BootScene } from "./scenes/BootScene";
import { MapScene } from "./scenes/MapScene";
import { GarageScene } from "./scenes/GarageScene";
import { BattleScene } from "./scenes/BattleScene";
import { HudScene } from "./scenes/HudScene";
import { OnlineScene } from "./scenes/OnlineScene";
import { installConsole } from "./debug/console";
import { initDpr, textResolution } from "./ui/dpr";

async function start(): Promise<void> {
  platform.loading(0.1);
  await platform.init();
  platform.loading(0.3);
  readSwitches(platform.isLivePortal);
  await store.load();
  store.readOnly = SW.active;
  store.takeGuestCoins();
  applyMute();
  wirePlatform();
  platform.loading(0.5);
  try {
    await Promise.race([
      Promise.all([document.fonts.load("800 24px 'Baloo 2'"), document.fonts.load("600 24px 'Baloo 2'")]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* fallback font */
  }
  platform.loading(0.5);
  document.getElementById("boot")?.remove();
  const ratio = initDpr(SW.flat);
  // every text is drawn finely enough for the sharp canvas and the scaled-up popups it sits in
  const res = textResolution();
  const factory = Phaser.GameObjects.GameObjectFactory.prototype as unknown as { text: (...a: unknown[]) => Phaser.GameObjects.Text };
  const makeText = factory.text;
  factory.text = function (this: unknown, ...a: unknown[]) {
    return makeText.apply(this, a).setResolution(res);
  };
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#8fd0f0",
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth * ratio, height: window.innerHeight * ratio },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 4 },
    banner: false,
    scene: [BootScene, MapScene, GarageScene, OnlineScene, BattleScene, HudScene],
  });
  const hold = () => {
    game.input.enabled = !app.platformPaused;
    freezeScenes(game.scene.scenes, app.platformPaused);
  };
  app.pauseListeners.push(hold);
  // Before every frame too: a scene can start during a pause (loading ends, an ad's answer comes before its resume).
  game.events.on("prestep", () => app.platformPaused && hold());
  // browsers need a gesture before sound
  const unlock = () => sfx.unlock();
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  installConsole(game);
  platform.onPlayer((reloadRecommended) => {
    // Not for a login from the game: DareHop starts the game again by itself.
    if (reloadRecommended && !platform.loginOpen) offerReload();
  });
}

/** DareHop says the player signed in or out: their account's progress loads after a reload. */
function offerReload(): void {
  if (document.getElementById("reload-offer")) return;
  const box = document.createElement("div");
  box.id = "reload-offer";
  box.style.cssText =
    "position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:10;background:#fdf8ec;border:4px solid #1a2240;border-radius:18px;padding:10px 14px;font:700 18px 'Baloo 2',sans-serif;color:#1a2240;display:flex;gap:10px;align-items:center;box-shadow:0 6px 0 rgba(0,0,0,.25)";
  box.innerHTML = "<span>Your DareHop account changed. Reload to load its progress.</span>";
  const mk = (label: string, bg: string, fn: () => void) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.style.cssText = `font:800 18px 'Baloo 2',sans-serif;color:#fff;background:${bg};border:3px solid #1a2240;border-radius:12px;padding:6px 14px;cursor:pointer`;
    b.onclick = fn;
    box.appendChild(b);
  };
  mk("Reload", "#58b04a", () => location.reload());
  mk("Later", "#9aa0ad", () => box.remove());
  document.body.appendChild(box);
}

void start();
