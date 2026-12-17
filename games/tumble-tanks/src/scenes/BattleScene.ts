/**
 * The fight: runs the Battle simulation at a fixed step, draws it, takes keyboard input, and hands
 * popups and touch controls to the HudScene on top.
 */
import Phaser from "phaser";
import { Battle } from "../core/battle";
import { Bot } from "../core/bot";
import { LEVELS, worldOf } from "../data/levels";
import { PPM, STEP, MAX_STEPS } from "../shared/physics/world";
import { drawWorld } from "../shared/physics/phaserDraw";
import { SW } from "../debug/switches";
import { platform } from "../platform/platform";
import { app, store } from "../game/app";
import { sfx } from "../audio/sfx";
import { BattleView, Fx } from "../render/painter";
import { buildBackdrop, buildGround, type Backdrop } from "../render/world";
import { ensureTheme, makeAnims } from "../art/art";
import { randomSeed } from "../shared/rng";
import type { PlayerTankId } from "../data/tanks";

export class BattleScene extends Phaser.Scene {
  battle!: Battle;
  levelN = 1;
  /** Paused by the player (pause popup) — the HUD sets it. */
  userPaused = false;
  /** Touch/HUD input, merged with keys. */
  touch = { left: false, right: false, fire: false, aimUp: false, aimDown: false };
  private bot: Bot | null = null;
  private acc = 0;
  private view!: BattleView;
  private dbg: Phaser.GameObjects.Graphics | null = null;
  private fx!: Fx;
  private backdrop!: Backdrop;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private camX = 0;
  private camY = 0;
  private endHandled = false;
  private pauseHook = (p: boolean) => this.onPlatformPause(p);
  seed = 0;

  constructor() {
    super("battle");
  }

  init(data: { level?: number }): void {
    this.levelN = Math.max(1, Math.min(LEVELS.length, data.level ?? 1));
    this.userPaused = false;
    this.endHandled = false;
    this.acc = 0;
    this.touch = { left: false, right: false, fire: false, aimUp: false, aimDown: false };
  }

  create(): void {
    const level = LEVELS[this.levelN - 1];
    this.seed = SW.seed ?? randomSeed();
    const tank = (store.data.tanks.includes(store.data.tank) || SW.unlock ? store.data.tank : "rookie") as PlayerTankId;
    this.battle = new Battle({ level, tank, seed: this.seed, god: SW.god, pick: SW.pick });
    this.bot = SW.autoplay ? new Bot() : null;
    makeAnims(this);
    const theme = worldOf(level.n).theme;
    ensureTheme(this, theme);
    this.backdrop = buildBackdrop(this, !!level.night, SW.flat, theme);
    buildGround(this, this.battle.terrain, !!level.night, String(level.n), level.n * 7919, theme);
    this.view = new BattleView(this, this.battle, !!level.night);
    if (SW.debug) this.dbg = this.add.graphics().setDepth(70);
    this.fx = new Fx(this);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({
      left: Phaser.Input.Keyboard.KeyCodes.LEFT,
      right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      a: Phaser.Input.Keyboard.KeyCodes.A,
      d: Phaser.Input.Keyboard.KeyCodes.D,
      w: Phaser.Input.Keyboard.KeyCodes.W,
      s: Phaser.Input.Keyboard.KeyCodes.S,
      up: Phaser.Input.Keyboard.KeyCodes.UP,
      down: Phaser.Input.Keyboard.KeyCodes.DOWN,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
    }) as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on("keydown-B", () => this.booster());
    kb.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
    ]);

    this.camX = this.battle.player.x * PPM;
    this.camY = this.battle.player.y * PPM;
    this.layoutCamera();
    this.scale.on("resize", this.layoutCamera, this);
    app.pauseListeners.push(this.pauseHook);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.layoutCamera, this);
      app.pauseListeners = app.pauseListeners.filter((f) => f !== this.pauseHook);
      platform.gameplayStop();
      void platform.roundEnd(0); // left or restarted; a finished level has ended its round already
      this.view.destroy();
      this.battle.dispose();
      // baked ground of this level
      for (const k of this.textures.getTextureKeys()) if (k.startsWith("ground-")) this.textures.remove(k);
    });

    // Saved with the first result, not now: an empty save in an account would keep guest progress from moving there.
    store.data.played = true;
    void platform.roundStart();
    platform.event("level_start", { level: this.levelN, tank, seed: this.seed });
    this.scene.launch("hud", { battle: this });
    this.scene.bringToTop("hud");
  }

  /** Zoom so ~42 m (landscape) or ~27 m (portrait) of the level is visible, at most ~22 m tall. */
  private layoutCamera(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = H > W;
    // wide enough to see the next enemy coming (the original shows ~10 tank lengths across)
    const widthM = portrait ? 27 : 42;
    const z = Math.min(W / (widthM * PPM), H / (22 * PPM));
    this.cameras.main.setZoom(z);
    // screen-fixed layers are zoomed around the camera centre too: undo that
    this.backdrop.layout();
    const o = this.backdrop.root;
    o.setScale(1 / z);
    o.setPosition((W / 2) * (1 - 1 / z), (H / 2) * (1 - 1 / z));
  }

  booster(): void {
    if (this.battle.state === "play" && !this.isPaused()) this.battle.input.booster = true;
  }

  isPaused(): boolean {
    return this.userPaused || app.platformPaused;
  }

  private onPlatformPause(p: boolean): void {
    const hud = this.scene.get("hud") as any;
    if (p) hud?.platformPause?.();
    else hud?.platformResume?.();
  }

  update(_t: number, deltaMs: number): void {
    const b = this.battle;
    const dt = deltaMs / 1000;
    const paused = this.isPaused();
    if (!paused && b.state === "play") {
      // input
      const k = this.keys;
      const left = k.left.isDown || k.a.isDown || this.touch.left;
      const right = k.right.isDown || k.d.isDown || this.touch.right;
      b.input.move = (right ? 1 : 0) - (left ? 1 : 0);
      b.input.fire = k.space.isDown || this.touch.fire;
      b.input.aim = (k.w.isDown || k.up.isDown || this.touch.aimUp ? 1 : 0) - (k.s.isDown || k.down.isDown || this.touch.aimDown ? 1 : 0);
    }
    let steps = 0;
    if (!paused && (b.state === "play" || b.state === "won")) {
      this.acc += Math.min(dt, 0.1) * SW.speed;
      while (this.acc >= STEP && steps < MAX_STEPS) {
        if (this.bot && b.state === "play") this.bot.update(b, STEP);
        if (!b.step()) break;
        this.acc -= STEP;
        steps++;
      }
      if (steps === MAX_STEPS) this.acc = 0;
    }
    if (b.state === "play" && !paused) platform.gameplayStart();
    else platform.gameplayStop();

    this.handleEvents();
    this.render(paused ? 0 : dt * SW.speed);
  }

  private handleEvents(): void {
    const b = this.battle;
    const hud = this.scene.get("hud") as any;
    for (const e of b.events) {
      switch (e.t) {
        case "shot":
          this.fx.muzzle(e.x, e.y, e.dx, e.dy);
          sfx.play(e.team === "player" ? "shot" : "eshot", e.big ? 1.3 : 1);
          break;
        case "hit":
          this.fx.sparks(e.x, e.y);
          this.fx.float(e.x, e.y - 0.5, "-" + e.dmg, e.team === "player" ? "#ff7a5a" : "#ffffff", e.team === "player" ? 30 : 26);
          sfx.play(e.team === "player" ? "phit" : "hit");
          if (e.team === "player") this.fx.shake = Math.max(this.fx.shake, 0.12);
          break;
        case "blocked":
          this.fx.sparks(e.x, e.y, 0xbff0ff);
          sfx.play("blocked");
          break;
        case "boom":
          this.fx.boom(e.x, e.y, e.size);
          sfx.play(e.size >= 0.6 ? "bigboom" : "boom", e.size >= 0.6 ? 1 : 0.5);
          break;
        case "kill":
          if (e.boss) {
            this.fx.shake = 0.6;
            hud?.banner?.("Boss defeated!");
          }
          break;
        case "mine":
          this.fx.shake = Math.max(this.fx.shake, 0.3);
          break;
        case "skip":
          this.fx.sparks(e.x, e.y, 0xffe066);
          sfx.play("blocked", 0.5);
          break;
        case "rebound":
          this.fx.sparks(e.x, e.y, 0xd8b8ff);
          break;
        case "heal":
          this.fx.float(e.x, e.y, "+" + e.n, "#7dff8a", 26);
          break;
        case "secondwind":
          sfx.play("levelup");
          hud?.banner?.("Second Wind!");
          this.fx.float(b.player.x, b.player.y - 1.5, "+" + Math.round(b.player.hp), "#7dff8a", 32);
          break;
        case "crate":
          this.fx.float(e.x, e.y - 0.5, "+20", "#7dff8a");
          sfx.play("crate");
          break;
        case "booster":
          sfx.play(e.id === "repair" ? "repair" : e.id === "mine" ? "pick" : "shield");
          if (e.id === "airstrike") hud?.toast?.("Airstrike!");
          if (e.id === "repair") this.fx.float(b.player.x, b.player.y - 1.5, "+35", "#7dff8a", 30);
          break;
        case "flip":
          if (e.team === "player") sfx.play("flip");
          break;
        case "levelup":
          sfx.play("levelup");
          break;
        case "pick":
          platform.event("ability_pick", { level: this.levelN, id: e.id });
          break;
        case "down":
          sfx.play("down");
          break;
        case "summon":
          hud?.toast?.("Reinforcements!");
          break;
        case "wardenshield":
          sfx.play("shield");
          hud?.toast?.("The Warden raises a shield!");
          break;
        case "won":
          sfx.play("win");
          break;
        case "lost":
          sfx.play("lose");
          break;
      }
      hud?.onEvent?.(e);
    }
    b.events.length = 0;
  }

  private render(dt: number): void {
    const b = this.battle;
    this.view.update();
    this.fx.update(dt);
    // Hot Shell: burning enemies give off flames
    if (dt > 0) for (const en of b.enemies) if (en.tank.alive && en.tank.burn > 0 && Math.random() < dt * 14) this.fx.flame(en.tank.x, en.tank.y - en.tank.spec.h * 0.4, en.tank.spec.w);
    if (this.dbg) drawWorld(this.dbg, b.pw, { alpha: 0, line: 0xff00ff, lineWidth: 1 });

    // camera: player at ~35% from the left, looking ahead; smooth follow
    const cam = this.cameras.main;
    const z = cam.zoom;
    const W = this.scale.width / z;
    const H = this.scale.height / z;
    const p = b.player;
    const tx = p.x * PPM + W * 0.15;
    const ty = p.y * PPM - H * 0.15; // ground in the lower third, sky above for shell arcs
    const k = 1 - Math.pow(0.002, Math.min(0.05, dt || 0.016));
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    const minX = -1 * PPM + W / 2;
    const maxX = (b.level.length + 1) * PPM - W / 2;
    const cx = maxX > minX ? Math.max(minX, Math.min(maxX, this.camX)) : (minX + maxX) / 2;
    let sx = 0;
    let sy = 0;
    if (this.fx.shake > 0) {
      sx = (Math.random() - 0.5) * 18 * this.fx.shake;
      sy = (Math.random() - 0.5) * 18 * this.fx.shake;
    }
    cam.centerOn(cx + sx, this.camY + sy);
    this.backdrop.update(cam.scrollX * z);
  }

  /** Restarts the level (pause popup, Retry). */
  restartLevel(n = this.levelN): void {
    this.scene.stop("hud");
    this.scene.start("battle", { level: n });
  }

  toMap(): void {
    this.scene.stop("hud");
    this.scene.start("map");
  }
}
