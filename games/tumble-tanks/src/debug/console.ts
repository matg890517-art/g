/**
 * Console helper window.__tanks (not installed for real players on DareHop).
 *   __tanks.state()        level, health, XP, abilities, enemies left
 *   __tanks.status()       sound, pause, mute, gameplay, login
 *   __tanks.goto(n)        start level n          (alias level(n))
 *   __tanks.win() / lose() end the current level now
 *   __tanks.pick("multishot")  give an ability now
 *   __tanks.spawn("brute") add an enemy ahead of you
 *   __tanks.setCoins(n) / give(n)  set / add coins
 *   __tanks.unlockAll()    open every level (writes the save, unless test switches are on)
 *   __tanks.resetSave()    delete the save and reload
 *   __tanks.app, __tanks.save   the Phaser game and the save data
 */
import type Phaser from "phaser";
import { sfx } from "../audio/sfx";
import { platform } from "../platform/platform";
import { store } from "../game/app";
import { SAVE_KEY } from "../core/store";
import { LEVEL_COUNT } from "../data/levels";
import { ABILITY_IDS } from "../data/abilities";
import { ENEMIES, type EnemyKind } from "../data/tanks";
import type { BattleScene } from "../scenes/BattleScene";

export function installConsole(game: Phaser.Game): void {
  if (platform.isLivePortal) return;
  const battle = (): BattleScene | null => {
    const s = game.scene.getScene("battle") as BattleScene | null;
    return s && game.scene.isActive("battle") ? s : null;
  };
  const goto = (n: number) => {
    const s = game.scene.getScenes(true)[0];
    game.scene.getScenes(true).forEach((x) => x.scene.key === "hud" && x.scene.stop());
    s.scene.start("battle", { level: Math.max(1, Math.min(LEVEL_COUNT, n)) });
    return `level ${n}`;
  };
  (window as any).__tanks = {
    get app() {
      return game;
    },
    get save() {
      return store.data;
    },
    state() {
      const b = battle()?.battle;
      if (!b) return { screen: game.scene.getScenes(true).map((s) => s.scene.key), coins: store.coins, save: store.data };
      return {
        level: b.level.n,
        state: b.state,
        hp: Math.round(b.player.hp),
        maxHp: b.player.maxHp,
        runLevel: b.runLevel,
        xp: `${b.xp}/${b.xpNeed}`,
        abilities: b.taken,
        enemiesLeft: b.enemiesLeft,
        revives: b.revivesUsed,
        time: +b.time.toFixed(1),
        seed: battle()!.seed,
        coins: store.coins,
      };
    },
    /** What pause and mute do now: the sound, gameplay as DareHop was told, DareHop's pause and mute, the login. */
    status() {
      const scenes = game.scene.getScenes(true);
      return { sound: sfx.status, playing: platform.isPlaying, paused: platform.paused, frozen: scenes.map((s) => `${s.scene.key}: ${s.time.paused}`), battleTime: battle()?.battle.time ?? null, muted: platform.muted, signedIn: platform.signedIn, loginOpen: platform.loginOpen };
    },
    goto,
    level: goto,
    win() {
      const b = battle()?.battle;
      if (!b) return "not in a level";
      if (b.state === "pick") b.choose(0);
      b.killAll();
      return "win";
    },
    lose() {
      const b = battle()?.battle;
      if (!b) return "not in a level";
      if (b.state === "pick") b.choose(0);
      b.killPlayer();
      if (b.state === "down") b.giveUp();
      return "lose";
    },
    pick(name: string) {
      const b = battle()?.battle;
      if (!b) return "not in a level";
      if (!(ABILITY_IDS as string[]).includes(name)) return "abilities: " + ABILITY_IDS.join(", ");
      b.applyCard(name);
      return b.taken;
    },
    spawn(kind: string) {
      const b = battle()?.battle;
      if (!b) return "not in a level";
      if (!(kind in ENEMIES)) return "kinds: " + Object.keys(ENEMIES).join(", ");
      b.spawn(kind as EnemyKind);
      return kind;
    },
    setCoins(n: number) {
      store.addCoins(Math.max(0, Math.floor(n)) - store.coins);
      void store.save();
      return store.coins;
    },
    give(n: number) {
      store.addCoins(Math.floor(n));
      void store.save();
      return store.coins;
    },
    unlockAll() {
      store.data.unlocked = LEVEL_COUNT;
      void store.save();
      return "all levels open (reopen the map)";
    },
    async resetSave() {
      await platform.remove(SAVE_KEY);
      try {
        (window as any).DareHop?.test?.clearStorage?.();
      } catch {
        /* ignore */
      }
      location.reload();
    },
  };
  console.log("%cTumble Tanks test helper: __tanks.state(), goto(n), win(), lose(), pick(id), spawn(kind), setCoins(n), unlockAll(), resetSave()", "color:#2f7a2a;font-weight:bold");
}
