/** Console helper window.__brawl (not available to real players on DareHop). */
import type Phaser from "phaser";
import { platform } from "./platform";
import { SW } from "./switches";
import { sfx } from "./audio";
import { STAGES, PROPS, TALENTS, WEAPONS, talentMax, type WeaponType } from "../core/data";
import { GEAR, gearDef, itemStats } from "../core/gear";
import type { PlayScene } from "./scenes/PlayScene";

export function installDebug(game: Phaser.Game) {
  if (platform.live) return;
  const play = () => game.scene.getScene("play") as PlayScene;
  const playing = () => game.scene.isActive("play");
  const startStage = (n: number) => {
    const i = Math.max(1, Math.min(STAGES.length, Math.floor(n))) - 1;
    for (const k of ["menu", "play", "hud"]) if (game.scene.isActive(k)) game.scene.stop(k);
    game.scene.start("play", { stage: i });
    return `stage ${i + 1}: ${STAGES[i].name}`;
  };
  const api = {
    get app() { return game; },
    get save() { return platform.save; },
    get sim() { return playing() ? play().sim : null; },
    help() {
      return "stage(n) / goto(n) · win() · lose() / die() · xp(n) · give('sword'|'axe'|'bow'|'crate'|'bench'…) · coins / setCoins(n) · talent('health'|'power'|'healing'|'block'|'recovery'|'stash'|'stuff'|'stature', n) · talents · gear · giveGear('strawhat'|'knuckles'…, rarity 0–4, level) · unlockAll() · god(on) · shop() · host() · state() · resetSave()";
    },
    stage: startStage,
    goto: startStage,
    win() {
      if (!playing()) return "not in a stage";
      const s = play().sim;
      s.clearAll();
      for (let i = 0; i < 10 && s.status === "cards"; i++) s.chooseCard(0);
      s.hero.body.setTransform({ x: s.portalX, y: s.groundAt(s.portalX) + 1 }, 0);
      return "cleared; walking into the portal";
    },
    lose() {
      if (!playing()) return "not in a stage";
      const s = play().sim;
      s.damage(s.hero, 1e9, { x: 0, dir: 1, push: [2, 4], knockdown: true, guardBreak: true, team: "enemy", kind: "debug" });
      return "hero down";
    },
    die() { return api.lose(); },
    xp(n = 100) { if (!playing()) return "not in a stage"; play().sim.gainXp(n); return `xp ${play().sim.xp}`; },
    give(item = "sword") {
      if (!playing()) return "not in a stage";
      const s = play().sim;
      if (!PROPS[item]) return `unknown item; try ${Object.keys(PROPS).join(", ")}`;
      if ((WEAPONS as string[]).includes(item)) { s.hero.held = null; s.hero.weapon = item as WeaponType; return `holding a ${item}`; }
      const p = (s as any).makeProp(item, s.feet(s.hero).x + s.hero.facing * 0.9, s.feet(s.hero).y + 1.5);
      void p;
      return `${item} dropped next to the hero (press E)`;
    },
    get coins() { return platform.coins(); },
    setCoins(n: number) {
      const cur = platform.coins();
      platform.addCoins(Math.floor(n) - cur);
      platform.persist();
      return platform.coins();
    },
    get talents() { return { ...platform.save.talents }; },
    /** Sets a Dojo talent level in the save (0–8), no Coins spent. Applies from the next run. */
    talent(id: string, n: number) {
      if (!TALENTS.some((t) => t.id === id)) return `unknown talent; try ${TALENTS.map((t) => t.id).join(", ")}`;
      (platform.save.talents as Record<string, number>)[id] = Math.max(0, Math.min(talentMax(id), Math.floor(n)));
      platform.persist();
      if (game.scene.isActive("menu")) game.scene.getScene("menu").scene.restart();
      return { ...platform.save.talents };
    },
    get gear() { return platform.save.gear.items.map((it) => ({ ...it, name: gearDef(it.id)?.name, worn: it.u === platform.save.gear.head || it.u === platform.save.gear.hands, ...itemStats(it) })); },
    /** Puts a gear piece in the bag (rarity 0 Plain … 4 Legendary), no stage needed. Applies from the next run. */
    giveGear(id = "strawhat", rarity = 0, level = 1) {
      if (!gearDef(id)) return `unknown gear; try ${GEAR.items.map((g) => g.id).join(", ")}`;
      const r = Math.max(0, Math.min(GEAR.rarities.length - 1, Math.floor(rarity)));
      const { item, scrap } = platform.findGear({ id, r, lv: Math.max(1, Math.min(GEAR.rarities[r].max, Math.floor(level))) });
      platform.persist();
      if (game.scene.isActive("menu")) game.scene.getScene("menu").scene.restart();
      return item ? { ...item, ...itemStats(item) } : `bag full: broken down for ${scrap} Coins`;
    },
    unlockAll() { SW.unlock = true; if (game.scene.isActive("menu")) game.scene.getScene("menu").scene.restart(); return "all stages open (this session; save not changed)"; },
    god(on = true) { SW.god = on; if (playing()) (play().sim as any).god = on; return `god ${on}`; },
    /** Opens the Coins popup (menu, or a stage waiting for a get-up). */
    shop() {
      const scene = game.scene.getScene(playing() ? "hud" : "menu") as any;
      if (playing()) scene.openPopup("shop"); else scene.openShop();
      return "Coins popup open";
    },
    /** What DareHop asked for, and what the game and its sound do. */
    host() {
      return {
        paused: platform.paused, hostMuted: platform.hostMuted, signedIn: platform.signedIn, canLogin: platform.canLogin, loginOpen: platform.loginOpen,
        stage: playing() ? { hostPaused: play().hostPaused, paused: play().paused, time: play().sim.time } : null, sound: sfx.state(),
      };
    },
    state() {
      if (!playing()) return { screen: "menu", save: platform.save, coins: platform.coins() };
      const s = play().sim;
      return {
        stage: s.stageIndex + 1, status: s.status, time: +s.time.toFixed(1), hp: Math.round(s.hero.hp), hpMax: s.hero.hpMax, x: +s.feet(s.hero).x.toFixed(2),
        level: s.level, xp: s.xp, abilities: s.abilities, talents: s.talents, gear: s.gear, weapon: s.hero.weapon, atk: +s.hero.atk.toFixed(1), kills: s.kills, runCoins: s.runCoins, enemies: s.enemiesAlive(), portal: s.portalOpen, revives: s.revivesUsed,
      };
    },
    async resetSave() { await platform.resetSave(); return "save reset"; },
  };
  (window as any).__brawl = api;
}
