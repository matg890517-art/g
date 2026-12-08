// Console helper: window.__pr (test tool; also on DareHop, but it never changes anything unless called).
import type Phaser from "phaser";
import { app } from "../game/app";
import type { PlayScene } from "../scenes/PlayScene";

export function installConsole(game: Phaser.Game) {
  const play = () => (game.scene.isActive("play") ? (game.scene.getScene("play") as PlayScene) : null);
  const api = {
    app, game,
    get save() { return app.progress.data; },
    /** Opens every level for this session (the save is not changed). */
    unlockAll() { app.sw.unlock = true; if (game.scene.isActive("select")) game.scene.getScene("select").scene.restart(); return "all levels open (this session)"; },
    /** Starts level n (1-based). */
    goto(n: number) { const i = Math.max(1, Math.min(app.levels.length, n)) - 1; game.scene.getScenes(true).forEach((s) => s.scene.stop()); game.scene.start("play", { index: i }); return app.levels[i].name; },
    level(n: number) { return api.goto(n); },
    /** Wins the current level with the stars collected so far. */
    win() { play()?.forceWin(); },
    /** Fails the current level (as if caught). */
    lose() { play()?.forceLose(); },
    fail() { play()?.forceLose(); },
    select(who: "pip" | "rumble" | 0 | 1) { play()?.select(who === "rumble" || who === 1 ? 1 : 0); },
    setCoins(n: number) { app.setCoins(n); void app.save(); return app.coins; },
    /** Gives 3 stars on every main level so the bonus level opens (changes the save, no Coins). */
    allStars() {
      for (const id of app.mainIds) { app.progress.data.stars[id] = 3; app.progress.data.done[id] = 1; delete app.progress.data.skipped[id]; }
      void app.save();
      if (game.scene.isActive("select")) game.scene.getScene("select").scene.restart();
      return `★ ${app.bonusNeed} / ${app.bonusNeed}: bonus level open`;
    },
    async resetSave() { await app.resetSave(); game.scene.getScenes(true).forEach((s) => s.scene.stop()); game.scene.start("title"); return "save cleared"; },
    levels() { return app.levels.map((l, i) => `${i + 1}. ${l.name}`).join("\n"); },
  };
  (window as unknown as { __pr: typeof api }).__pr = api;
}
