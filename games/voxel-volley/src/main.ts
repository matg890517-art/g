import "./ui/styles.css";
import { App } from "./app";
import { defaultSave, fixSave, mergeSaves, type GameSave } from "./core/economy";
import { Platform } from "./platform/darehop";
import { SaveStore } from "./platform/saveStore";
import { Sfx } from "./platform/sfx";
import { Engine, hasWebGL } from "./render/engine";
import { NO_SWITCHES, readSwitches } from "./test-tools/switches";

const GAME_KEY = "voxel-volley";

function setBoot(p: number) {
  const f = document.getElementById("boot-fill");
  if (f) f.style.width = Math.round(p * 100) + "%";
}

async function boot() {
  const platform = new Platform(GAME_KEY);
  platform.loading(0.1);
  setBoot(0.1);
  if (!hasWebGL()) {
    const d = document.createElement("div");
    d.className = "nogl";
    d.textContent = "Voxel Volley needs WebGL. Please turn on hardware acceleration or try another browser.";
    document.body.append(d);
    platform.loading(1);
    return;
  }
  await platform.init();
  platform.loading(0.4);
  setBoot(0.4);

  // Test switches are ignored for real players on DareHop.
  const sw = platform.isLive ? NO_SWITCHES : readSwitches();
  const save = new SaveStore<GameSave>(platform, defaultSave, mergeSaves);
  await save.load();
  // Older saves may miss missions added later (and players who beat the old last mission move on).
  fixSave(save.data);
  save.takeGuestCoins();
  platform.loading(0.7);
  setBoot(0.7);

  const engine = new Engine(document.getElementById("game")!, { flat: sw.flat });
  const sfx = new Sfx();
  const app = new App(engine, platform, save, sfx, sw);
  engine.start((dt) => app.tick(dt));
  // A pause that came while the game was loading.
  if (platform.paused) app.onHostPause();
  if (sw.level !== null) app.goto(sw.level);
  else app.showHome();

  if (!platform.isLive) {
    // Console helper: __tank.goto(5), __tank.win(), __tank.setCoins(5000) ...
    (window as unknown as Record<string, unknown>).__tank = {
      app,
      save,
      engine,
      get battle() {
        return app.battle;
      },
      unlockAll: () => app.unlockAll(),
      goto: (n: number) => app.goto(n),
      win: () => app.win(),
      lose: () => app.lose(),
      setCoins: (n: number) => save.setCoins(n),
      resetSave: () => app.resetSave(),
      chestNextDay: () => app.chestNextDay(),
      /** What pause and mute do now: the loop, the sound, gameplay as DareHop was told, and the login. */
      get status() {
        return { loop: engine.isRunning, sound: sfx.status, playing: platform.isPlaying, paused: platform.paused, muted: platform.muted, signedIn: platform.signedIn, loginOpen: platform.loginOpen };
      },
      memory: () => engine.renderer.info.memory,
    };
  }

  platform.loading(1);
  setBoot(1);
  const b = document.getElementById("boot");
  if (b) {
    b.style.opacity = "0";
    setTimeout(() => b.remove(), 450);
  }
}

void boot();
