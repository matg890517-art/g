import Phaser from "phaser";
import { Sim, DT, type SimEvent } from "../../core/sim";
import { Bot } from "../../core/bot";
import { HERO, STAGES } from "../../core/data";
import { PX, X, Y, COL, THEMES, drawArrow, drawBackLayer, drawFighter, drawLocks, drawPickup, drawPortal, drawProp, drawTerrain, swordGrip, drawTossMarker, drawGuideArrow, enemyLook, penOf } from "../draw";
import { Fx, fighterJoints } from "../fx";
import { disc, INK } from "../stickman";
import { art, loadTheme, THEME_LAYERS } from "../art";
import type { Fighter } from "../../core/sim";
import { readInput } from "../controls";
import { platform } from "../platform";
import { SW, runGear, runTalents } from "../switches";
import { rollGear, type GearItem } from "../../core/gear";
import { AXE_GRIP, AXE_SIZE } from "../drawn";
import { sfx } from "../audio";
import { AD_REVIVES, adsOn } from "../ads";
import { FONT } from "../ui";

const WORLD = { ox: 0, oy: 0, k: PX };

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number; g: number }
interface FloatText { t: Phaser.GameObjects.Text; vy: number; life: number }

/** gear: the piece found on a clear (kept, or broken down into gearScrap Coins when the bag was full). */
export type RunEnd = {
  won: boolean; coins: number; bonus: number; kills: number; level: number; firstClear: boolean; note: string | null; canSkip: boolean;
  gear?: Omit<GearItem, "u"> | null; gearScrap?: number;
};

export class PlayScene extends Phaser.Scene {
  sim!: Sim;
  bot: Bot | null = null;
  stageIndex = 0;
  paused = false;
  hostPaused = false;
  paidRevives = 0;
  adRevives = 0; // get-ups from a watched ad (they never raise the Coin price)
  ended: RunEnd | null = null;
  private acc = 0;
  private dyn!: Phaser.GameObjects.Graphics;
  private backG!: Phaser.GameObjects.Graphics;
  private propImgs = new Map<number, Phaser.GameObjects.Image>();
  private handImgs = new Map<string, Phaser.GameObjects.Image>();
  private pickImgs: Phaser.GameObjects.Image[] = [];
  private fxG!: Phaser.GameObjects.Graphics;
  private trailG!: Phaser.GameObjects.Graphics;
  private fx = new Fx();
  /** per fighter: which half of the run cycle the feet were in (dust on each step), and the attack whose hit already kicked up dust */
  private stepHalf = new Map<number, number>();
  private hitSeen = new Map<number, unknown>();
  private layers: Phaser.GameObjects.Graphics[] = [];
  private particles: Particle[] = [];
  private floats: FloatText[] = [];
  private lastStatus = "play";
  private botWait = 0;
  private camX = 0;
  private hitStop = 0;
  private stopGap = 1; // real seconds since the last hit stop ran out
  private slowT = 0; // real seconds of slow motion left (toss finisher)
  private seed = 1;
  private weatherT = 0;

  constructor() {
    super("play");
  }

  init(data: { stage: number }) {
    this.stageIndex = Math.max(0, Math.min(STAGES.length - 1, data.stage ?? 0));
  }

  preload() {
    loadTheme(this, STAGES[this.stageIndex].theme);
    this.load.on("loaderror", (f: Phaser.Loader.File) => console.warn("background missing, using drawn layers:", f.key));
  }

  /** Where the ground line sits on screen (fraction of the height). */
  groundFrac(): number {
    return this.scale.height > this.scale.width ? 0.62 : 0.8;
  }

  create() {
    this.seed = SW.seed ?? Math.floor(Math.random() * 1e9);
    this.sim = new Sim(this.stageIndex, { seed: this.seed, god: SW.god, talents: runTalents(), gear: runGear() });
    this.bot = SW.autoplay ? new Bot() : null;
    this.paused = false;
    this.paidRevives = 0;
    this.adRevives = 0;
    this.hostPaused = platform.paused; // a resume sent while the stage loads is not missed
    this.ended = null;
    this.acc = 0;
    this.lastStatus = "play";
    this.particles = [];
    this.fx = new Fx();
    this.hitStop = 0;
    this.stopGap = 1;
    this.stepHalf.clear();
    this.hitSeen.clear();
    this.floats = [];
    this.layers = [];
    this.propImgs.clear();
    this.handImgs.clear();
    this.pickImgs = [];
    const theme = this.sim.stage.theme;
    const look = this.sim.stage.look;
    const hex = (s: string) => parseInt(s.replace("#", ""), 16);
    const painted = !SW.flat && THEME_LAYERS[theme].every((k) => this.textures.exists(k));
    this.cameras.main.setBackgroundColor(SW.flat ? COL.paper : look?.sky ? hex(look.sky) : THEMES[theme]?.sky ?? COL.paper);
    if (painted) {
      this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
      this.scene.launch("bg", { theme, camera: this.cameras.main, groundFrac: () => this.groundFrac(), tint: look?.tint?.map(hex) });
      this.scene.moveBelow("play", "bg");
    } else this.cameras.main.transparent = false;

    const L = this.sim.stage.length;
    if (!SW.flat && !painted) {
      const factors = [0.15, 0.35, 0.65];
      factors.forEach((f, depth) => {
        const g = this.add.graphics().setScrollFactor(f, 1);
        drawBackLayer(g, theme, depth, -20 / 1, (L + 30) * f + 30);
        this.layers.push(g);
      });
    }
    const terrain = this.add.graphics();
    drawTerrain(terrain, this.sim);
    // stage sign at the start
    const sign = this.add.text(X(0.6), Y(4.6), `${this.sim.stage.id}. ${this.sim.stage.name}`, { fontFamily: FONT, fontSize: "26px", color: "#1d1b22", fontStyle: "800", stroke: "#efe6d2", strokeThickness: 5 });
    sign.setAlpha(0.8);
    this.backG = this.add.graphics().setDepth(2);
    this.trailG = this.add.graphics().setDepth(10.5); // swoosh trails: over the fighters, under the sword picture
    this.dyn = this.add.graphics().setDepth(10);
    this.fxG = this.add.graphics().setDepth(20);

    this.scale.on("resize", this.layout, this);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.layout, this);
      this.floats.forEach((f) => f.t.destroy());
    });
    this.layout();
    const hp = this.sim.feet(this.sim.hero);
    this.camX = X(hp.x);

    platform.roundStart();
    if (!this.hostPaused) platform.gameplayStart();
    platform.event("stage_start", { stage: this.stageIndex + 1 });
    this.scene.launch("hud", { play: this });
    this.scene.bringToTop("hud");
  }

  layout() {
    const w = this.scale.width, h = this.scale.height;
    const portrait = h > w;
    const zoom = portrait ? Math.min(h / (9.5 * PX), w / (8.5 * PX)) : Math.min(h / (8.4 * PX), w / (13 * PX));
    this.cameras.main.setZoom(zoom);
  }

  // ---------------------------------------------------------------- loop

  update(_time: number, delta: number) {
    const dt = Math.min(0.1, delta / 1000);
    if (!this.paused && !this.hostPaused && !this.ended) {
      if (this.hitStop > 0) { this.hitStop -= dt; this.stopGap = 0; }
      else {
        this.stopGap += dt;
        let k = 1;
        if (this.slowT > 0) { this.slowT -= dt; k = 0.35; }
        this.acc += dt * SW.speed * k;
        let steps = 0;
        while (this.acc >= DT && steps < 8 * SW.speed) {
          this.acc -= DT;
          steps++;
          this.tickSim();
          if (this.sim.status !== "play" && this.sim.status !== "dying") { this.acc = 0; break; }
        }
      }
      this.handleStatus(dt);
    }
    this.updateCamera(dt);
    this.render(dt);
  }

  private tickSim() {
    const inp = this.bot ? this.bot.input(this.sim) : readInput();
    this.sim.step(inp);
    for (const e of this.sim.events) this.onSimEvent(e);
    this.sim.events.length = 0;
    this.footDust();
  }

  /** Dust from running feet and from kicks that scrape the floor (look only). */
  private footDust() {
    for (const f of this.sim.fighters) {
      if (!f.alive || f.ragdoll || f.heldBy) continue;
      const fp = this.sim.feet(f);
      const vx = f.body.getLinearVelocity().x;
      if (f.grounded && Math.abs(vx) > 4.5) {
        const half = Math.floor(f.runPhase * 2);
        if (this.stepHalf.get(f.id) !== half) this.fx.dust(fp.x, fp.y, 2, 0.2, -Math.sign(vx));
        this.stepHalf.set(f.id, half);
      } else this.stepHalf.delete(f.id);
      const a = f.attack;
      if (a && a.hitDone && this.hitSeen.get(f.id) !== a) {
        this.hitSeen.set(f.id, a);
        const id = a.def.id;
        if (!f.grounded) continue;
        if (id === "sweep") this.fx.dust(fp.x + f.facing * 0.7 * f.scale, fp.y, 6, 0.9, f.facing);
        else if (id === "spin" || id === "slash3" || id === "e_smash") this.fx.dust(fp.x + f.facing * 0.3 * f.scale, fp.y, id === "e_smash" ? 8 : 4, 0.6);
      }
    }
  }

  /** The colour a fighter's ink splashes and swoosh trails are drawn in. */
  private inkOf(id: number, trail = false): number {
    const f = this.sim.fighters.find((x) => x.id === id);
    if (!f || !f.def) return trail ? INK : COL.red;
    return f.def.boss && trail ? 0x8a1f17 : enemyLook(f.def).line;
  }

  private handleStatus(dt: number) {
    const st = this.sim.status;
    if (st !== this.lastStatus) {
      if (st === "cards" || st === "dead") platform.gameplayStop();
      if (st === "play" && (this.lastStatus === "cards" || this.lastStatus === "dead")) platform.gameplayStart();
      if (st === "dead") platform.event("hero_down", { stage: this.stageIndex + 1 });
      this.lastStatus = st;
      this.botWait = 0.7;
      this.events.emit("status", st);
    }
    if (st === "won") this.finish(true);
    else if (st === "lost") this.finish(false);
    // autoplay answers its own popups
    if (this.bot && (st === "cards" || st === "dead")) {
      this.botWait -= dt * SW.speed;
      if (this.botWait <= 0) {
        if (st === "cards") this.pickCard(this.bot.pickCard(this.sim));
        else if (this.reviveCost() === 0) this.revive();
        else this.giveUp();
      }
    }
  }

  // ---------------------------------------------------------------- actions (called by the HUD)

  pickCard(i: number) {
    this.sim.chooseCard(i);
    sfx.click();
  }

  /** 0 = free revive; otherwise the Coin price. Doubles within a run. */
  reviveCost(): number {
    if (this.sim.revivesUsed === 0) return 0;
    return HERO.reviveCostCoins * Math.pow(2, this.paidRevives);
  }

  revive(): boolean {
    const cost = this.reviveCost();
    if (cost > 0) {
      if (platform.coins() < cost) return false;
      platform.addCoins(-cost);
      this.paidRevives++;
      platform.persist();
      platform.event("revive_paid", { cost });
    }
    this.sim.revive();
    return true;
  }

  /** "Watch ad" stands next to the Coin get-up: only after the free one, once per stage. */
  reviveAdOffered(): boolean {
    return adsOn() && this.sim.status === "dead" && this.reviveCost() > 0 && this.adRevives < AD_REVIVES;
  }

  /** The get-up for an ad watched to the end. */
  reviveByAd() {
    this.adRevives++;
    this.sim.revive();
  }

  giveUp() {
    this.sim.giveUp();
  }

  private finish(won: boolean) {
    if (this.ended) return;
    platform.gameplayStop();
    const s = platform.save;
    const n = this.stageIndex + 1;
    const firstClear = won && !s.cleared.includes(n);
    const bonus = won ? (firstClear ? HERO.stageClearCoins.first : HERO.stageClearCoins.repeat) : 0;
    const coins = this.sim.runCoins + bonus;
    let canSkip = false;
    let gear: Omit<GearItem, "u"> | null = null, gearScrap = 0;
    if (won) {
      // gear: always on a first clear or the boss, sometimes on a repeat
      gear = rollGear(this.sim.rng, this.stageIndex, firstClear, !!STAGES[this.stageIndex].boss);
      if (gear) gearScrap = platform.findGear(gear).scrap;
      if (!s.cleared.includes(n)) s.cleared.push(n);
      s.best = Math.max(s.best, n);
      delete s.fails[String(n)];
    } else {
      s.fails[String(n)] = (s.fails[String(n)] ?? 0) + 1;
      canSkip = s.fails[String(n)] >= HERO.failsBeforeSkip && !s.cleared.includes(n) && !s.skipped.includes(n) && n < STAGES.length;
    }
    platform.addCoins(coins);
    platform.persist();
    platform.event(won ? "stage_clear" : "stage_fail", { stage: n, kills: this.sim.kills, level: this.sim.level, time: Math.round(this.sim.time) });
    this.ended = { won, coins: this.sim.runCoins, bonus, kills: this.sim.kills, level: this.sim.level, firstClear, note: null, canSkip, gear, gearScrap };
    if (won) sfx.win(); else sfx.lose();
    platform.roundEnd(this.sim.score()).then((note) => {
      if (this.ended) this.ended.note = note;
      this.events.emit("ended", this.ended);
    });
    this.events.emit("ended", this.ended);
    if (this.bot) {
      // autoplay goes on to the next stage (or loops the last)
      this.time.delayedCall(2500 / SW.speed, () => {
        if (!this.scene.isActive()) return;
        this.restartAt(won && n < STAGES.length ? n : this.stageIndex);
      });
    }
  }

  skipStage() {
    const n = this.stageIndex + 1;
    const s = platform.save;
    if (!s.skipped.includes(n)) s.skipped.push(n);
    platform.persist();
    platform.event("stage_skip", { stage: n });
    this.restartAt(Math.min(STAGES.length - 1, n));
  }

  restartAt(stageIndex: number) {
    this.scene.stop("hud");
    this.scene.stop("bg");
    this.scene.restart({ stage: stageIndex });
  }

  /** Restart from the pause menu: the round ends, Coins picked up so far are kept. */
  restartMidRun() {
    this.leaveRun();
    this.restartAt(this.stageIndex);
  }

  private leaveRun() {
    if (this.ended) return;
    this.ended = { won: false, coins: this.sim.runCoins, bonus: 0, kills: this.sim.kills, level: this.sim.level, firstClear: false, note: null, canSkip: false };
    platform.gameplayStop();
    platform.addCoins(this.sim.runCoins);
    platform.persist();
    platform.roundEnd(this.sim.score());
  }

  /** Before a login (the page starts again after it): the Coins found so far go into the save. Returns the undo. */
  bankRun(): () => void {
    const sim = this.sim, n = sim.runCoins;
    if (this.ended || n <= 0) return () => {};
    platform.addCoins(n);
    sim.runCoins = 0;
    void platform.persist();
    return () => {
      platform.addCoins(-n);
      sim.runCoins += n;
      void platform.persist();
    };
  }

  toMenu() {
    if (!this.ended) {
      // leaving mid-run counts as ending the round; Coins picked up so far are kept
      this.leaveRun();
    }
    this.scene.stop("hud");
    this.scene.stop("bg");
    this.scene.start("menu");
  }

  setPaused(p: boolean) {
    if (this.paused === p) return;
    this.paused = p;
    if (this.sim.status === "play") p ? platform.gameplayStop() : platform.gameplayStart();
  }

  // ---------------------------------------------------------------- events → sound and effects

  private onSimEvent(e: SimEvent) {
    switch (e.t) {
      case "hit":
        // every hit freezes the fight for a blink (longer on finishers); never stacks, the longest wins
        if (e.blocked && e.amount === 0) { sfx.block(); this.fx.spark(e.sx, e.sy, e.dir); this.stop(0.025); this.floatText(e.x, e.y + 0.3, "Block", "#3a6ea5", 22); break; }
        if (e.blocked) { sfx.block(); this.fx.spark(e.sx, e.sy, e.dir); this.stop(0.03); }
        else {
          sfx.hit(e.big);
          this.fx.splash(e.sx, e.sy, e.dir, this.inkOf(e.id), e.big ? 1.6 : 1);
          this.stop(e.team === "hero" ? 0.05 : e.big ? 0.08 : 0.045);
        }
        if (e.team === "hero") { sfx.heroHurt(); this.cameras.main.shake(120, 0.006); }
        if (e.big) this.cameras.main.shake(140, 0.008);
        this.floatText(e.x, e.y + 0.4, String(e.amount), e.team === "hero" ? "#d6402f" : e.blocked ? "#8a8a8a" : "#1d1b22", e.big ? 30 : 24);
        break;
      case "swing": sfx.swing(); break;
      case "break":
        sfx.smash();
        for (let i = 0; i < 12; i++) this.particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 8, vy: Math.random() * 7, life: 0, max: 0.9, color: e.type === "vase" ? COL.blue : 0x9c6a3a, size: 5, g: 18 });
        break;
      case "coin": sfx.coin(); break;
      case "kit": sfx.kit(); this.floatText(e.x, e.y + 0.6, `+${e.amount}`, "#5aa469", 26); break;
      case "levelup": sfx.levelUp(); break;
      case "death":
        sfx.death();
        this.fx.burst(e.x, e.y, this.inkOf(e.id), e.boss ? 1.5 : 1);
        if (e.team === "enemy") this.stop(e.boss ? 0.16 : 0.09);
        if (e.boss) this.cameras.main.shake(400, 0.012);
        break;
      case "shoot": sfx.shoot(); break;
      case "throw": sfx.throw(); break;
      case "grab": sfx.click(); break;
      case "slam":
        sfx.slam();
        this.cameras.main.shake(260, 0.014);
        this.fx.dust(e.x, e.y, 14, 3.2);
        this.stop(0.07);
        for (let i = 0; i < 18; i++) this.particles.push({ x: e.x + (Math.random() - 0.5) * 5, y: e.y, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 5, life: 0, max: 0.7, color: COL.ground, size: 6, g: 14 });
        break;
      case "summon": this.cameras.main.flash(200, 30, 27, 34); break;
      case "portal": sfx.portal(); break;
      case "revive":
        sfx.levelUp();
        for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; this.particles.push({ x: e.x, y: e.y + 1, vx: Math.cos(a) * 7, vy: Math.sin(a) * 7, life: 0, max: 0.6, color: COL.gold, size: 6, g: 0 }); }
        break;
      case "jump": sfx.jump(); this.fx.dust(e.x, e.y, 3, 0.35); break;
      case "lift": sfx.lift(); break;
      case "toss": {
        sfx.toss();
        this.slowT = 0.32;
        this.cameras.main.shake(180, 0.01);
        const cam = this.cameras.main, z = cam.zoom;
        this.tweens.add({ targets: cam, zoom: z * 1.14, duration: 140, yoyo: true, hold: 220, ease: "Sine.easeOut", onComplete: () => this.layout() });
        this.floatText(e.x, e.y + 0.6, "Toss!", "#d6402f", 34);
        break;
      }
      case "land": if (e.big) { sfx.land(); } this.fx.dust(e.x, e.y, e.big ? 8 : 4, e.big ? 0.9 : 0.5); break;
      case "wave": if (e.lock) this.floatText(this.sim.feet(this.sim.hero).x, 3.2, "Fight!", "#d6402f", 40); break;
      case "unlock": this.floatText(this.sim.feet(this.sim.hero).x, 3.2, "Go!", "#3a6ea5", 36); break;
    }
  }

  /**
   * Hit stop: the sim waits this many real seconds (the longest asked for wins, so hits never stack it).
   * Right after one ends, small ones are skipped for a moment, so a flurry of hits does not stutter.
   */
  private stop(s: number) {
    if (this.hitStop <= 0 && this.stopGap < 0.15 && s < 0.07) return;
    this.hitStop = Math.max(this.hitStop, s);
  }

  private floatText(x: number, y: number, s: string, color: string, size: number) {
    const t = this.add.text(X(x), Y(y), s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: "800", stroke: "#efe6d2", strokeThickness: 5 }).setOrigin(0.5).setDepth(50);
    t.setResolution(Math.min(2, window.devicePixelRatio || 1));
    this.floats.push({ t, vy: -60, life: 0 });
  }

  // ---------------------------------------------------------------- camera and drawing

  private updateCamera(dt: number) {
    const cam = this.cameras.main;
    const h = this.sim.hero;
    const hp = this.sim.feet(h);
    const portrait = this.scale.height > this.scale.width;
    const viewW = this.scale.width / cam.zoom, viewH = this.scale.height / cam.zoom;
    const tx = X(hp.x + h.facing * (portrait ? 0.8 : 1.8));
    // keep the ground low on the screen: 78% (landscape) or 64% (portrait, room for thumbs)
    const groundFrac = this.groundFrac();
    const k = 1 - Math.exp(-dt * 6);
    this.camX += (tx - this.camX) * k;
    const L = X(this.sim.stage.length);
    let cx = Math.max(viewW / 2 - X(0.5), Math.min(L + X(0.5) - viewW / 2, this.camX));
    if (L + X(1) < viewW) cx = L / 2;
    const cy = viewH * (0.5 - groundFrac);
    cam.centerOn(cx, cy);
  }

  private render(dt: number) {
    const g = this.dyn;
    const sim = this.sim;
    const t = this.time.now / 1000;
    g.clear();
    this.backG.clear();
    drawPortal(this.backG, sim.portalX, sim.groundAt(sim.portalX), sim.portalOpen, t);
    drawLocks(this.backG, sim, t);
    if (art.props) this.syncPropImages();
    else for (const p of sim.props) if (!p.held) drawProp(g, p);
    for (const f of sim.fighters) if (f !== sim.hero) drawFighter(g, f, sim, t);
    drawFighter(g, sim.hero, sim, t);
    for (const f of sim.fighters) if (f.attack && !f.ragdoll) this.fx.track(f, fighterJoints(f, sim.feet(f)), this.inkOf(f.id, true));
    if (art.props) this.syncHandImages(t);
    for (const a of sim.arrows) drawArrow(g, a);
    // hand over the nearest enemy the hero can toss
    if (sim.status === "play" && sim.hero.alive) {
      const near = sim.fighters.filter((f) => sim.tossable(f, 2.6)).sort((a, b) => Math.abs(sim.feet(a).x - sim.feet(sim.hero).x) - Math.abs(sim.feet(b).x - sim.feet(sim.hero).x))[0];
      if (near) { const fp = sim.feet(near); drawTossMarker(g, fp.x, fp.y + 2.35 * near.scale, t); }
      // guide arrow when the way on is clear
      const hp = sim.feet(sim.hero);
      const anyNear = sim.fighters.some((f) => f.team === "enemy" && f.alive && Math.abs(sim.feet(f).x - hp.x) < 12);
      if (!anyNear && sim.locks.length === 0 && !sim.hero.ragdoll && Math.abs(hp.x - sim.portalX) > 2.5) {
        drawGuideArrow(g, hp.x, hp.y + 2.45, sim.portalX >= hp.x ? 1 : -1, t);
      }
    }
    if (art.pickups) this.syncPickupImages(t);
    else for (const p of sim.pickups) drawPickup(g, p, t);
    // boss telegraph: shadow where the slam lands
    const boss = sim.boss();
    if (boss && boss.alive && boss.state === "slam" && boss.slamPhase < 2) {
      const bp = sim.feet(boss);
      g.fillStyle(COL.red, 0.18 + 0.1 * Math.sin(t * 20));
      g.fillEllipse(X(bp.x), Y(sim.groundAt(bp.x)), 5.2 * PX, 0.5 * PX);
    }
    // particles
    const fx = this.fxG;
    fx.clear();
    const pdt = this.paused || this.hostPaused || this.ended ? 0 : dt;
    const pen = penOf(fx);
    this.trailG.clear();
    this.fx.update(pdt, (x) => sim.groundAt(x));
    this.fx.draw(pen, WORLD, penOf(this.trailG));
    for (const p of this.particles) {
      p.life += pdt;
      p.vy -= p.g * pdt;
      p.x += p.vx * pdt;
      p.y += p.vy * pdt;
      const a = 1 - p.life / p.max;
      if (a <= 0) continue;
      disc(pen, { x: X(p.x), y: Y(p.y) }, p.size * a + 1, p.color, a);
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    this.weatherT += pdt;
    this.drawWeather(fx);
    for (const f of this.floats) {
      f.life += pdt;
      f.t.y += f.vy * pdt;
      f.vy *= 0.96;
      f.t.setAlpha(Math.max(0, 1 - Math.max(0, f.life - 0.5) / 0.4));
    }
    this.floats = this.floats.filter((f) => { if (f.life > 0.9) { f.t.destroy(); return false; } return true; });
  }

  /** Rain, snow or fireflies over the visible part of the stage (skipped with ?bg=flat). Freezes while paused. */
  private drawWeather(fx: Phaser.GameObjects.Graphics) {
    const kind = this.sim.stage.look?.weather;
    if (!kind || SW.flat) return;
    const v = this.cameras.main.worldView;
    const t = this.weatherT;
    const rnd = (i: number) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
    const wrap = (a: number, m: number) => ((a % m) + m) % m;
    const H = v.height, W = v.width;
    if (kind === "rain") {
      const len = H * 0.04, sp = H * 1.4;
      fx.lineStyle(Math.max(1.5, H * 0.0028), 0x4f5f6c, 0.32);
      for (let i = 0; i < 70; i++) {
        const y = v.y + wrap(rnd(i + 7) * (H + len) + t * sp * (0.85 + 0.3 * rnd(i + 3)), H + len) - len;
        const x = v.x + wrap(rnd(i) * W - (y - v.y) * 0.18, W);
        fx.lineBetween(x, y, x - len * 0.18, y - len);
      }
    } else if (kind === "snow") {
      for (let i = 0; i < 60; i++) {
        const r = H * (0.0035 + 0.004 * rnd(i + 11));
        const y = v.y + wrap(rnd(i + 5) * H + t * H * (0.08 + 0.06 * rnd(i + 2)), H + 10) - 5;
        const x = v.x + wrap(rnd(i) * W + Math.sin(t * 0.9 + i) * H * 0.03 - t * H * 0.02, W);
        fx.fillStyle(0xffffff, 0.85);
        fx.fillCircle(x, y, r);
      }
    } else if (kind === "fireflies") {
      for (let i = 0; i < 24; i++) {
        const x = v.x + wrap(rnd(i) * W + Math.sin(t * 0.35 + i * 1.7) * H * 0.08 + t * H * 0.01, W);
        const y = v.y + H * (0.25 + 0.55 * rnd(i + 9)) + Math.cos(t * 0.5 + i) * H * 0.04;
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * (1.5 + rnd(i + 4)) + i * 2.3));
        const r = H * 0.004;
        fx.fillStyle(0xffe28a, 0.16 * a);
        fx.fillCircle(x, y, r * 4);
        fx.fillStyle(0xfff3c4, 0.9 * a);
        fx.fillCircle(x, y, r);
      }
    }
  }

  // ---------------------------------------------------------------- painted props, held items, pickups

  private syncPropImages() {
    const seen = new Set<number>();
    for (const p of this.sim.props) {
      if (p.held || p.broken) continue;
      seen.add(p.id);
      let img = this.propImgs.get(p.id);
      if (!img) { img = this.add.image(0, 0, p.type).setDepth(5); this.propImgs.set(p.id, img); }
      const pos = p.body.getPosition();
      img.setPosition(X(pos.x), Y(pos.y)).setRotation(-p.body.getAngle()).setDisplaySize(p.def.w * PX, p.def.h * PX);
      const worn = p.hitsLeft / p.def.hits;
      if (worn < 0.55 && !p.def.weapon) img.setTint(0xb8aa98); else img.clearTint();
    }
    for (const [id, img] of this.propImgs) if (!seen.has(id)) { img.destroy(); this.propImgs.delete(id); }
  }

  /** Held props over the head, and swords in the hand (hero with a sword, the Warlord). */
  private syncHandImages(t: number) {
    const seen = new Set<string>();
    const sim = this.sim;
    const show = (key: string, tex: string, f: Fighter) => {
      seen.add(key);
      let img = this.handImgs.get(key);
      if (!img) { img = this.add.image(0, 0, tex).setDepth(11); this.handImgs.set(key, img); }
      if (img.texture.key !== tex) img.setTexture(tex);
      let alpha = 1;
      if (f.state === "dead") alpha = Math.max(0, 1 - Math.max(0, f.deadT - 2.8) / 1.2);
      if (f.team === "hero" && f.invuln > 0 && Math.floor(t * 20) % 2 === 0 && f.alive) alpha = 0.45;
      img.setAlpha(alpha);
      return img;
    };
    for (const f of sim.fighters) {
      if (f.ragdoll) continue;
      if (f.held) {
        const g = swordGrip(f, sim);
        const d = f.held.def;
        const img = show(`h${f.id}`, f.held.type, f);
        const k = g.hold!;
        img.setDisplaySize(d.w * PX, d.h * PX).setPosition(X(k.x), Y(k.y)).setRotation(Math.PI / 2 - k.a);
      }
      if (f.weapon === "sword" || f.def?.boss) {
        const g = swordGrip(f, sim);
        const len = (f.def?.boss ? 1.6 : 1.05) * 1.0;
        const img = show(`s${f.id}`, "sword", f);
        // the art's blade points left with the grip on the right: grip sits in the hand
        img.setOrigin(0.88, 0.5).setDisplaySize(len * PX, len * PX * (67 / 320)).setPosition(X(g.hand.x), Y(g.hand.y)).setRotation(-g.angle + Math.PI);
      }
      if (f.weapon === "axe" && this.textures.exists("axe")) {
        const g = swordGrip(f, sim);
        const d = AXE_SIZE;
        const img = show(`a${f.id}`, "axe", f);
        // the drawn axe lies with its head on the left, edge up, the grip on the right: grip in the hand, head beyond it
        img.setOrigin(AXE_GRIP.x, AXE_GRIP.y).setDisplaySize(d.w * PX, d.h * PX).setPosition(X(g.hand.x), Y(g.hand.y))
          .setRotation(-g.angle + Math.PI).setFlipY(f.facing < 0);
      }
    }
    for (const [k, img] of this.handImgs) if (!seen.has(k)) { img.destroy(); this.handImgs.delete(k); }
  }

  private syncPickupImages(t: number) {
    const list = this.sim.pickups;
    while (this.pickImgs.length < list.length) this.pickImgs.push(this.add.image(0, 0, "coin").setDepth(12));
    this.pickImgs.forEach((img, i) => {
      const p = list[i];
      if (!p) { img.setVisible(false); return; }
      img.setVisible(true);
      if (p.kind === "coin") {
        const squash = 0.35 + 0.65 * Math.abs(Math.cos(t * 6 + p.x * 3));
        if (img.texture.key !== "coin") img.setTexture("coin");
        img.setDisplaySize(0.26 * PX * squash, 0.26 * PX).setPosition(X(p.x), Y(p.y));
      } else {
        if (img.texture.key !== "kit") img.setTexture("kit");
        const bob = p.rest ? Math.sin(t * 4) * 0.05 : 0;
        img.setDisplaySize(0.5 * PX, 0.44 * PX).setPosition(X(p.x), Y(p.y + 0.12 + bob));
      }
    });
  }
}
