import Phaser from "phaser";
import fontUrl from "@fontsource/baloo-2/files/baloo-2-latin-700-normal.woff2?url";
import font800Url from "@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2?url";
import { platform } from "./platform/platform";
import { readSwitches, switches } from "./platform/switches";
import { store } from "./game/save";
import { ads } from "./game/ads";
import { sfx } from "./game/audio";
import { hostState, Pausable, wireHost } from "./game/host";
import { openCoinsPopup } from "./game/popup";
import { BootScene, HomeScene, LevelsScene } from "./game/menus";
import { PlayScene } from "./game/play";
import { EditScene } from "./game/editor";
import { LEVELS } from "./levels/levels";
import { VERSION } from "./version";

async function loadFonts(): Promise<void> {
  // The claude.ai test page loads Baloo 2 from Google Fonts instead of the bundled files.
  if (import.meta.env.VITE_ARTIFACT) { try { await document.fonts.ready; } catch { /* ignore */ } return; }
  try {
    const faces = [new FontFace("Baloo 2", `url(${fontUrl})`, { weight: "700" }), new FontFace("Baloo 2", `url(${font800Url})`, { weight: "800" })];
    await Promise.all(faces.map(async (f) => { await f.load(); (document.fonts as unknown as { add(f: FontFace): void }).add(f); }));
  } catch { /* fall back to system font */ }
}

function size(): { w: number; h: number; dpr: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return { w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr), dpr };
}

async function main(): Promise<void> {
  platform.loading(0.05);
  await platform.init();
  readSwitches(platform.info.environment);
  platform.loading(0.3);
  await Promise.all([loadFonts(), store.load()]);
  sfx.enabled = store.p.sound;
  platform.loading(0.7);

  const { w, h, dpr } = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#8fd3f4",
    scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / dpr },
    banner: false,
    scene: [BootScene, HomeScene, LevelsScene, PlayScene, EditScene],
    input: { activePointers: 2 },
    fps: { target: 60 },
  });

  // While an ad is asked for or plays, the game takes no taps (it comes back with the answer).
  ads.lockInput = (on) => { game.input.enabled = !on; };

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const s = size();
      game.scale.setZoom(1 / s.dpr);
      game.scale.resize(s.w, s.h);
      // Phaser skips the CSS size when zoom is 1; set it always.
      game.canvas.style.width = `${window.innerWidth}px`;
      game.canvas.style.height = `${window.innerHeight}px`;
    }, 80);
  });

  const play = () => game.scene.getScene("play") as PlayScene;
  const playActive = () => game.scene.isActive("play");

  wireHost(() => game.scene.getScenes(true) as Pausable[]);
  platform.on("player", () => {
    // Small banner over the game (no browser dialogs inside DareHop's frame).
    if (document.getElementById("reload-banner")) return;
    const bar = document.createElement("div");
    bar.id = "reload-banner";
    bar.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:10;background:#fff6e4;border:3px solid #3a8ee6;border-radius:14px;padding:8px 12px;font:700 15px 'Baloo 2',sans-serif;color:#24324a;display:flex;gap:10px;align-items:center";
    bar.textContent = "You signed in or out. Reload to use your DareHop save.";
    const btn = document.createElement("button");
    btn.textContent = "Reload";
    btn.style.cssText = "font:800 15px 'Baloo 2',sans-serif;background:#3fb950;color:#fff;border:0;border-radius:10px;padding:4px 12px;cursor:pointer";
    btn.onclick = () => location.reload();
    const x = document.createElement("button");
    x.textContent = "Later";
    x.style.cssText = "font:700 14px 'Baloo 2',sans-serif;background:none;border:0;color:#5b6475;cursor:pointer";
    x.onclick = () => bar.remove();
    bar.append(btn, x);
    document.body.append(bar);
  });

  // Console helper (README: "Testing levels and rounds").
  if (platform.info.environment !== "portal") {
    const helper = {
      version: VERSION,
      game,
      store,
      switches,
      levels: LEVELS,
      get run() { return playActive() ? play().run : null; },
      unlockAll() { switches.unlock = true; if (game.scene.isActive("levels")) game.scene.getScene("levels").scene.restart(); return "all levels open for this session (save unchanged)"; },
      goto(n: number) {
        const lv = Math.max(1, Math.min(LEVELS.length, Math.floor(n)));
        for (const k of ["home", "levels", "play", "edit"]) if (game.scene.isActive(k)) game.scene.stop(k);
        game.scene.start("play", { level: lv });
        return `level ${lv}`;
      },
      win() { if (playActive()) play().forceWin(); },
      lose() { if (playActive()) play().forceLose(); },
      setCoins(n: number) { store.addCoins(Math.max(0, Math.floor(n)) - store.coins); store.save(); return store.coins; },
      resetSave() { store.reset(); return "save reset; reload to start fresh"; },
      next(colour: number | string) {
        const names = ["red", "green", "blue", "yellow", "purple", "rainbow"];
        const c = typeof colour === "string" ? names.indexOf(colour) : colour;
        if (playActive() && c >= 0 && c <= 5) play().setNext(c);
      },
      /** Opens the Coins popup on the screen that is open. */
      coins() {
        if (playActive()) play().openCoins();
        else openCoinsPopup(game.scene.getScene(game.scene.isActive("levels") ? "levels" : "home"));
      },
      /** What DareHop asked for, and what the game and its sound do. */
      host() { return { ...hostState(), play: playActive() ? play().pauseState : null }; },
      shots(n: number) { if (playActive()) play().setShots(n); },
      state() {
        if (!playActive()) return null;
        const r = play().run;
        return {
          level: r.def.id, seed: play().seedUsed, state: r.state, shotsLeft: r.shotsLeft, score: r.score, stars: r.stars(),
          pufflingsLeft: r.creaturesLeft, current: r.current, next: r.next,
          rainbowLeft: r.boostLeft("rainbow"), longAimLeft: r.boostLeft("aim"), longAimShots: r.aimShots, fishShots: r.bonusTaken,
        };
      },
      edit() {
        for (const k of ["home", "levels", "play"]) if (game.scene.isActive(k)) game.scene.stop(k);
        game.scene.start("edit");
        return "level editor (also ?edit)";
      },
    };
    (window as unknown as { __bubble: typeof helper }).__bubble = helper;
    console.log(`[puffling] Puffling Pop ${VERSION}. Console helper: __bubble (goto, win, lose, setCoins, unlockAll, resetSave, next, shots, coins, host, state, edit)`);
  }
}

void main();
