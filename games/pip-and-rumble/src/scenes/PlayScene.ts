// One level: fixed-step simulation, input (keys, touch), HUD, popups, help (hint, rewind, skip).
import Phaser from "phaser";
import { World } from "../sim/world";
import { DT, type CharInput, type LevelDef, type Who, type WorldState } from "../sim/types";
import { Player, Recorder, emptyInput } from "../sim/tape";
import { WorldView, COLORS } from "../render/view";
import { app } from "../game/app";
import { audio } from "../game/audio";
import { PRICE } from "../game/progress";
import { platform } from "../shell/platform";
import { button, chunk, iconButton, popup, panelOf, star, text, toast, INK, UI } from "../ui/ui";
import { openCoins } from "./coins";

/** Paper confetti raining over a popup (more with more stars). */
function confetti(scene: Phaser.Scene, root: Phaser.GameObjects.Container, stars: number) {
  const W = scene.scale.width, H = scene.scale.height;
  const cols = [0xffd23f, 0x5fe0d8, 0xff8a3d, 0x8f6cf0, 0x3ccf6e, 0xff6fb5];
  for (let i = 0; i < 26 + stars * 14; i++) {
    const r = scene.add.rectangle(Phaser.Math.Between(0, W), -20 - Math.random() * H * 0.4, Phaser.Math.Between(6, 11), Phaser.Math.Between(9, 15), cols[i % cols.length]);
    r.setStrokeStyle(1.5, INK).setAngle(Math.random() * 360);
    root.addAt(r, 1);
    scene.tweens.add({ targets: r, y: H + 30, x: r.x + Phaser.Math.Between(-80, 80), angle: r.angle + Phaser.Math.Between(-540, 540), duration: Phaser.Math.Between(1800, 3200), delay: 200 + Math.random() * 700, ease: "Quad.In", onComplete: () => r.destroy() });
  }
}

export interface PlayData { index: number; demo?: boolean; test?: LevelDef; onTestWin?: (solve: LevelDef["solve"]) => void }

type Mode = "play" | "demo" | "caught" | "won" | "popup";
type Ctl = "L" | "R" | "J" | "K" | "S";

export class PlayScene extends Phaser.Scene {
  private lv!: LevelDef;
  private index = 0;
  private world!: World;
  private view!: WorldView;
  private mode: Mode = "play";
  private acc = 0;
  private selected: Who = 0;
  private player: Player | null = null; // demo / autoplay tape
  private autoplay = false;
  private rec = new Recorder();
  private snaps: WorldState[] = [];
  private endT = 0;
  private data0!: PlayData;
  // help state for this level visit
  private solutionPrice = PRICE.solution;
  private rewindFree = true;
  private rewindPrice = PRICE.rewind;
  private hintSeen = false;
  // ui
  private hud!: Phaser.GameObjects.Container;
  private starPanel!: Phaser.GameObjects.Container;
  private starSlots: Phaser.GameObjects.Graphics[] = [];
  private starShown = [false, false, false];
  private banner: Phaser.GameObjects.Text | null = null;
  private switchBtn!: Phaser.GameObjects.Container;
  private switchLabel!: Phaser.GameObjects.Text;
  private touch = false;
  private touchG!: Phaser.GameObjects.Graphics;
  private touchZones: { id: Ctl; x: number; y: number; r: number }[] = [];
  private touchDown = new Set<Ctl>();
  private touchPrev = new Set<Ctl>();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private follow = false;
  private camX = 0;
  private openPopup: Phaser.GameObjects.Container | null = null;
  private gameplayOn = false;

  constructor() { super("play"); }

  init(d: PlayData) {
    d = d ?? { index: 0 };
    this.data0 = d;
    this.index = d.index;
    this.lv = d.test ?? app.levels[d.index];
    this.autoplay = !d.test && app.sw.autoplay;
    this.solutionPrice = PRICE.solution; this.rewindFree = true; this.rewindPrice = PRICE.rewind; this.hintSeen = false;
    this.selected = 0;
    this.touch = this.sys.game.device.input.touch && matchMedia("(pointer: coarse)").matches;
  }

  create() {
    this.input.addPointer(3);
    this.cameras.main.fadeIn(260, 10, 6, 24);
    this.world = new World(this.lv);
    this.view = new WorldView(this, this.world, app.sw.flat);
    this.buildHud();
    this.buildKeys();
    this.touchG = this.add.graphics().setDepth(500);
    this.scale.on("resize", this.layout, this);
    this.events.once("shutdown", () => { this.scale.off("resize", this.layout, this); platform.gameplayStop(); });
    this.start(this.data0.demo ? "demo" : this.autoplay ? "demo" : "play");
    this.layout();
    if (!this.autoplay) this.intro();
    if (this.index === 0 && !this.data0.test && !this.autoplay) {
      toast(this, this.touch ? "◀ ▶ move · ▲ jump · ⇄ switch toy · Rumble kicks" : "Pip: W A D · Rumble: ← → ↑, ↓ kicks · Tab: one-player keys", 4200);
    }
  }

  // ---------- level start / restart ----------
  private start(mode: "play" | "demo") {
    this.world = new World(this.lv);
    this.view.world = this.world;
    this.view.resetFx();
    this.acc = 0; this.snaps = []; this.rec = new Recorder();
    this.mode = mode;
    this.player = mode === "demo" ? new Player(this.lv.solve) : null;
    this.banner?.destroy(); this.banner = null;
    this.starShown = [false, false, false]; this.drawStarSlots();
    if (mode === "demo" && !this.autoplay) {
      this.banner = text(this, this.scale.width / 2, this.scale.height - 40, "Watching the solution · tap to stop", 18).setDepth(600).setBackgroundColor("#000000aa").setPadding(12, 6, 12, 6);
      this.banner.setInteractive().on("pointerup", () => this.start("play"));
    }
    if (mode === "play" && !this.data0.test) void platform.roundStart();
    this.layout();
  }

  // ---------- main loop ----------
  update(_t: number, deltaMs: number) {
    const dt = Math.min(0.1, deltaMs / 1000);
    this.readTouch();
    const active = (this.mode === "play" || this.mode === "demo") && !this.openPopup;
    if (active !== this.gameplayOn) { this.gameplayOn = active; if (active && this.mode === "play") platform.gameplayStart(); else platform.gameplayStop(); }
    if (active) {
      const speed = this.data0.test ? 1 : app.sw.speed;
      this.acc += dt * speed;
      let n = 0;
      while (this.acc >= DT && n < 8 * speed) {
        const s = this.world.s;
        const inp = this.player ? this.player.at(s.frame) : this.readInput();
        if (s.frame % 30 === 0 && this.mode === "play") { this.snaps.push(this.world.snapshot()); if (this.snaps.length > 12) this.snaps.shift(); }
        if (this.mode === "play") this.rec.record(s.frame, inp);
        this.world.step(inp);
        for (const e of this.world.s.events) audio.play(e);
        this.view.cue(this.world.s.events);
        if (this.world.s.events.includes("star")) this.flyStars();
        this.acc -= DT; n++;
        if (this.world.s.status !== "play") { this.onEnd(); break; }
      }
      if (this.acc > DT * 8) this.acc = 0;
    } else if (this.mode === "caught" || this.mode === "won") {
      this.endT += dt;
      if (this.endT > (this.mode === "won" ? 1.45 : 0.9) && !this.openPopup) this.mode === "won" ? this.showWon() : this.showCaught();
    }
    this.view.selected = this.selected;
    this.view.showSelect = this.mode === "play" && (app.progress.data.settings.keys === "one" || this.touch);
    this.view.draw(dt);
    this.drawHud();
    this.followCam(dt);
  }

  // ---------- input ----------
  private buildKeys() {
    const K = Phaser.Input.Keyboard.KeyCodes;
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({ A: K.A, D: K.D, W: K.W, S: K.S, L: K.LEFT, R: K.RIGHT, U: K.UP, Dn: K.DOWN, Sp: K.SPACE, X: K.X }, false) as Record<string, Phaser.Input.Keyboard.Key>;
    kb.addCapture([K.TAB, K.SPACE, K.UP, K.DOWN, K.LEFT, K.RIGHT]);
    kb.on("keydown-TAB", () => this.switchToy(true));
    kb.on("keydown-ESC", () => this.togglePause());
    kb.on("keydown-P", () => this.togglePause());
    kb.on("keydown-R", () => { if (this.mode === "play" && !this.openPopup) this.restart(); });
    kb.on("keydown", () => audio.unlock());
  }

  private readInput(): [CharInput, CharInput] {
    const k = this.keys;
    const one = app.progress.data.settings.keys === "one";
    const pip = emptyInput(), rum = emptyInput();
    if (one) {
      const sel = this.selected === 0 ? pip : rum;
      sel.L = k.A.isDown || k.L.isDown; sel.R = k.D.isDown || k.R.isDown; sel.J = k.W.isDown || k.U.isDown || k.Sp.isDown;
      sel.K = this.selected === 1 && (k.S.isDown || k.Dn.isDown || k.X.isDown);
    } else {
      pip.L = k.A.isDown; pip.R = k.D.isDown; pip.J = k.W.isDown;
      rum.L = k.L.isDown; rum.R = k.R.isDown; rum.J = k.U.isDown; rum.K = k.Dn.isDown;
    }
    // touch drives the selected toy
    const t = this.selected === 0 ? pip : rum;
    if (this.touchDown.has("L")) t.L = true;
    if (this.touchDown.has("R")) t.R = true;
    if (this.touchDown.has("J")) t.J = true;
    if (this.touchDown.has("K") && this.selected === 1) t.K = true;
    return [pip, rum];
  }

  private switchToy(fromKey: boolean) {
    if (this.mode !== "play") return;
    if (fromKey && app.progress.data.settings.keys === "two") {
      app.progress.data.settings.keys = "one"; void app.save();
      toast(this, "One-player keys: arrows or WASD move the marked toy, Tab switches. Change it in Pause.");
    }
    this.selected = this.selected === 0 ? 1 : 0;
    audio.play("click");
    this.updateSwitchLabel();
  }

  private readTouch() {
    this.touchPrev = new Set(this.touchDown);
    this.touchDown.clear();
    if (!this.touch || this.openPopup) return;
    for (const p of this.input.manager.pointers) {
      if (!p || !p.isDown) continue;
      for (const z of this.touchZones) if (Math.hypot(p.x - z.x, p.y - z.y) <= z.r * 1.25) this.touchDown.add(z.id);
    }
    if (this.touchDown.has("S") && !this.touchPrev.has("S")) this.switchToy(false);
    if (this.touchDown.size) audio.unlock();
  }

  // ---------- end of attempt ----------
  private onEnd() {
    const st = this.world.s.status;
    this.endT = 0;
    if (this.mode === "demo") {
      if (this.autoplay && st === "won") { this.mode = "won"; return; }
      // a watched solution ends back at the start of the level
      this.time.delayedCall(700, () => this.start("play"));
      this.mode = "popup";
      return;
    }
    if (st === "won") { this.mode = "won"; }
    else { this.mode = "caught"; this.cameras.main.shake(260, 0.006); }
  }

  private showWon() {
    const stars = this.world.starCount();
    if (this.data0.test) { this.data0.onTestWin?.(this.rec.events); return; }
    let coins = 0;
    const saveIt = !this.autoplay;
    const prevBest = app.progress.stars(this.lv.id);
    if (saveIt) {
      const r = app.progress.complete(this.lv.id, stars, false);
      coins = r.coins; app.earn(coins); void app.save();
      void platform.roundEnd(stars);
      platform.event("level_complete", { level: this.lv.id, stars });
    }
    // no open level after this one: the end of the main game (bonus still locked) or of the bonus level
    const last = !app.nextOpen(this.index, this.autoplay);
    const toBonus = !last && !!app.levels[this.index + 1].bonus;
    const p = popup(this, 520, 420, this.lv.bonus ? "Bonus cleared!" : last || toBonus ? "You escaped!" : "Level complete!", UI.green);
    const P = panelOf(p);
    if (stars > 0) confetti(this, p, stars);
    // stars pop in one by one (empty sockets first), each with a chime and sparkles
    for (let i = 0; i < 3; i++) {
      const sx = -90 + i * 90, sy = -60 - (i === 1 ? 14 : 0);
      const sock = this.add.graphics(); star(sock, 0, 0, 38, 0x4a4380); sock.setPosition(sx, sy); P.add(sock);
      if (i >= stars) continue;
      const st = this.add.graphics(); star(st, 0, 0, 38, COLORS.star); st.setPosition(sx, sy).setScale(0).setAngle(-40); P.add(st);
      this.tweens.add({ targets: st, scale: 1, angle: 0, duration: 380, delay: 250 + i * 320, ease: "Back.Out",
        onStart: () => audio.play("star"),
        onComplete: () => {
          const sp = this.add.graphics(); P.add(sp);
          for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; sp.fillStyle(0xfff3b0, 1); sp.fillCircle(sx + Math.cos(a) * 44, sy + Math.sin(a) * 44, 3); }
          this.tweens.add({ targets: sp, alpha: 0, scale: 1.3, duration: 400, onComplete: () => sp.destroy() });
          this.tweens.add({ targets: st, scale: 1.12, duration: 90, yoyo: true });
        } });
    }
    const lines = [`${stars} / 3 stars${stars > prevBest && prevBest > 0 ? " · new best!" : ""}`];
    if (coins) lines.push(`+0 Coins`);
    const mainStars = app.mainIds.reduce((a, id) => a + app.progress.stars(id), 0);
    if (toBonus) lines.push("Every star! The bonus level is open.");
    else if (last && !this.lv.bonus) lines.push(`★ ${mainStars} / ${app.bonusNeed} · every star opens the bonus`);
    if (!saveIt) lines.push("(autoplay: not saved)");
    const info = text(this, 0, 18, lines.join("\n"), 20, UI.dim); P.add(info);
    if (coins) {
      // count the Coins up after the stars
      const c = { v: 0 };
      this.tweens.add({ targets: c, v: coins, duration: 600, delay: 250 + stars * 320 + 200, onStart: () => audio.play("coins"),
        onUpdate: () => info.setText(lines.join("\n").replace("+0 Coins", `+${Math.round(c.v)} Coins`)) });
    }
    const next = () => { this.close(p); last ? this.scene.start("select") : this.scene.restart({ index: this.index + 1 }); };
    P.add(button(this, 0, 98, 240, 56, last ? "Levels" : toBonus ? "Bonus ▶" : "Next ▶", next, UI.green, 24));
    P.add(button(this, -70, 160, 128, 44, "Replay", () => { this.close(p); this.scene.restart({ index: this.index }); }, UI.blue, 17));
    P.add(button(this, 70, 160, 128, 44, "Levels", () => { this.close(p); this.scene.start("select"); }, UI.grey, 17));
    this.openPopup = p;
    if (this.autoplay) this.time.delayedCall(1500 / app.sw.speed, () => { if (this.openPopup === p) next(); });
  }

  private showCaught() {
    const fell = this.world.s.status === "fell";
    if (!this.data0.test) { app.progress.fail(this.lv.id); void app.save(); void platform.roundEnd(0); }
    const canSkip = !this.data0.test && app.progress.canSkip(this.lv.id);
    const p = popup(this, 500, canSkip ? 430 : 370, fell ? "Oops! A fall" : this.world.s.caught?.alarm ? "Alarm!" : "Caught!", UI.red);
    const P = panelOf(p);
    P.add(text(this, 0, -70, fell ? "Both toys must stay in the factory." : this.world.s.caught?.alarm ? "The watchman rang the alarm bell." : this.world.s.caught?.who === 0 ? "The watchman spotted Pip." : "The watchman spotted Rumble.", 19, UI.dim));
    const canRewind = !this.data0.test && this.snaps.length > 0;
    if (canRewind) {
      const label = this.rewindFree ? "⟲ Rewind 3 s · free" : `⟲ Rewind 3 s · ${this.rewindPrice} Coins`;
      P.add(button(this, 0, -10, 320, 54, label, () => {
        if (!this.rewindFree) {
          if (!app.spend(this.rewindPrice)) { this.close(p); openCoins(this, () => this.showCaught(), this.rewindPrice); return; }
          this.rewindPrice *= 2; void app.save();
        }
        this.rewindFree = false;
        this.close(p); this.rewind();
      }, UI.orange, 20));
    }
    P.add(button(this, 0, canRewind ? 60 : 0, 320, 54, "↻ Try again", () => { this.close(p); this.restart(); }, UI.green, 22));
    if (canSkip) P.add(button(this, 0, 130, 320, 50, "Skip this level (free)", () => {
      this.close(p);
      app.progress.complete(this.lv.id, 0, true); void app.save();
      app.nextOpen(this.index) ? this.scene.restart({ index: this.index + 1 }) : this.scene.start("select");
    }, UI.blue, 18));
    P.add(button(this, 0, canSkip ? 185 : 125, 160, 40, this.data0.test ? "Editor" : "Levels", () => { this.close(p); this.scene.start(this.data0.test ? "editor" : "select"); }, UI.grey, 16));
    this.openPopup = p;
  }

  private rewind() {
    const target = this.world.s.frame - 180;
    let snap = this.snaps[0];
    for (const s of this.snaps) if (s.frame <= target) snap = s;
    this.snaps = this.snaps.filter((s) => s.frame <= snap.frame);
    this.world.restore(snap);
    this.world.s.status = "play"; this.world.s.caught = null;
    this.view.resetFx();
    this.mode = "play"; this.acc = 0;
    audio.play("rewind");
    toast(this, "Rewound 3 seconds", 1200);
  }

  private restart() { this.start("play"); }

  // ---------- popups ----------
  private close(p: Phaser.GameObjects.Container) { p.destroy(); if (this.openPopup === p) this.openPopup = null; }

  private togglePause() {
    if (this.openPopup) { if ((this.openPopup as unknown as { pause?: boolean }).pause) this.close(this.openPopup); return; }
    if (this.mode !== "play" && this.mode !== "demo") return;
    this.showPause();
  }

  onPlatformPause() {
    audio.setPaused(true);
    if (this.scene.isActive() && !this.openPopup && (this.mode === "play" || this.mode === "demo")) this.showPause();
  }

  private showPause() {
    const st = app.progress.data.settings;
    const p = popup(this, 480, 470, "Paused");
    (p as unknown as { pause: boolean }).pause = true;
    const P = panelOf(p);
    P.add(text(this, 0, -150, this.data0.test ? "Test play" : this.lv.bonus ? `Bonus · ${this.lv.name}` : `Level ${this.index + 1} · ${this.lv.name}`, 22, UI.text, "600"));
    const coins = text(this, 0, -76, `Coins: ${app.coins}`, 18, UI.gold); P.add(coins);
    P.add(button(this, 0, -26, 300, 52, "▶ Resume", () => { this.close(p); audio.setPaused(false); }, UI.green, 22));
    P.add(button(this, -78, 38, 145, 46, "↻ Restart", () => { this.close(p); audio.setPaused(false); this.restart(); }, UI.blue, 17));
    P.add(button(this, 78, 38, 145, 46, "Levels", () => { this.close(p); audio.setPaused(false); this.scene.start("select"); }, UI.blue, 17));
    const sfx = button(this, -78, 98, 145, 44, `Sound: ${st.sfx ? "on" : "off"}`, () => { st.sfx = !st.sfx; audio.sfxOn = st.sfx; sfx.setLabel(`Sound: ${st.sfx ? "on" : "off"}`); void app.save(); }, UI.grey, 16);
    const mus = button(this, 78, 98, 145, 44, `Music: ${st.music ? "on" : "off"}`, () => { st.music = !st.music; audio.musicOn = st.music; audio.apply(); mus.setLabel(`Music: ${st.music ? "on" : "off"}`); void app.save(); }, UI.grey, 16);
    const keysLabel = () => (st.keys === "two" ? "Keys: two players (WASD + arrows)" : "Keys: one player (Tab switches)");
    const keys = button(this, 0, 156, 380, 44, keysLabel(), () => { st.keys = st.keys === "two" ? "one" : "two"; keys.setLabel(keysLabel()); this.updateSwitchLabel(); void app.save(); }, UI.grey, 15);
    P.add([sfx, mus, keys]);
    if (platform.canBuy) P.add(button(this, 0, 208, 200, 36, "Get Coins", () => { this.close(p); openCoins(this, () => this.showPause()); }, UI.orange, 15));
    this.openPopup = p;
  }

  private showHint() {
    if (this.openPopup || this.mode !== "play") return;
    this.hintSeen = true;
    const p = popup(this, 540, 360, "Hint", UI.purple);
    const P = panelOf(p);
    P.add(text(this, 0, -50, this.lv.hint, 20, UI.text, "500").setWordWrapWidth(470));
    P.add(text(this, 0, 22, "First hint is free. Stuck? Watch how it's done:", 15, UI.dim, "500"));
    const affordable = app.coins >= this.solutionPrice;
    P.add(button(this, 0, 78, 380, 52, `▶ Watch the solution · ${this.solutionPrice} Coins`, () => {
      if (!app.spend(this.solutionPrice)) { this.close(p); openCoins(this, () => this.showHint(), this.solutionPrice); return; }
      this.solutionPrice *= 2; void app.save();
      this.close(p); this.start("demo");
    }, affordable ? UI.orange : UI.grey, 18));
    P.add(text(this, 0, 118, `You have ${app.coins} Coins`, 15, UI.gold));
    P.add(button(this, 0, 152, 160, 40, "Close", () => this.close(p), UI.grey, 16));
    this.openPopup = p;
  }

  // ---------- HUD ----------
  private buildHud() {
    this.hud = this.add.container(0, 0).setDepth(400);
    const pause = iconButton(this, 0, 0, 22, "pause", () => this.togglePause(), UI.purple);
    const hint = iconButton(this, 0, 0, 22, "hint", () => this.showHint(), UI.orange);
    const back = iconButton(this, 0, 0, 22, "back", () => { if (this.data0.test) this.scene.start("editor"); else this.scene.start("select"); }, UI.purple);
    // star panel: three sockets that fill when a star is picked up
    this.starPanel = this.add.container(0, 0);
    const pg = this.add.graphics();
    pg.fillStyle(INK, 1); pg.fillRoundedRect(-4, -24, 112, 48, 22);
    pg.fillStyle(0x3a3474, 1); pg.fillRoundedRect(0, -20, 104, 40, 18);
    pg.fillStyle(0xffffff, 0.08); pg.fillRoundedRect(4, -17, 96, 14, 10);
    this.starPanel.add(pg);
    this.starSlots = [0, 1, 2].map((i) => { const g = this.add.graphics().setPosition(22 + i * 30, 0); this.starPanel.add(g); return g; });
    this.drawStarSlots();
    this.switchBtn = this.add.container(0, 0);
    const sg = this.add.graphics(); this.switchLabel = text(this, 12, -2, "Pip", 17);
    this.switchBtn.add([sg, this.switchLabel]); this.switchBtn.setSize(116, 46).setInteractive({ useHandCursor: true });
    this.switchBtn.on("pointerup", () => { audio.unlock(); if (!this.touch) this.switchToy(false); });
    (this.switchBtn as unknown as { g: Phaser.GameObjects.Graphics }).g = sg;
    this.hud.add([this.starPanel, pause, hint, back, this.switchBtn]);
    (this.hud as unknown as { parts: unknown }).parts = { pause, hint, back };
    this.updateSwitchLabel();
  }

  private drawStarSlots() {
    if (!this.starSlots.length) return;
    this.starSlots.forEach((g, i) => { g.clear(); star(g, 0, 0, 12, this.starShown[i] ? COLORS.star : 0x5a5394, this.starShown[i]); });
  }

  /** Stars just picked up fly from the level into the star panel. */
  private flyStars() {
    const s = this.world.s, sc = this.view.root.scaleX;
    s.stars.forEach((got, i) => {
      if (!got || this.starShown[i]) return;
      this.starShown[i] = true;
      const st = this.world.lv.stars[i];
      const x0 = this.view.root.x + (st.x * 32 + 16) * sc, y0 = this.view.root.y + (st.y * 32 + 16) * sc;
      const slot = this.starSlots[i];
      const tx = this.starPanel.x + slot.x * this.starPanel.scaleX, ty = this.starPanel.y;
      const fly = this.add.graphics().setDepth(450).setPosition(x0, y0);
      star(fly, 0, 0, 14, COLORS.star);
      this.tweens.add({ targets: fly, scale: 1.8, duration: 160, yoyo: true, ease: "Quad.Out" });
      this.tweens.add({
        targets: fly, x: tx, y: ty, angle: 360, duration: 620, delay: 120, ease: "Cubic.In",
        onComplete: () => {
          fly.destroy(); this.drawStarSlots();
          this.tweens.add({ targets: slot, scale: 1.5, duration: 110, yoyo: true, ease: "Quad.Out" });
        },
      });
    });
  }

  /** "Level 3 · Name" drops in at the start and slides away. */
  private intro() {
    if (this.data0.test || this.data0.demo) return;
    const W = this.scale.width, H = this.scale.height;
    const c = this.add.container(W / 2, -80).setDepth(420);
    const head = text(this, 0, -18, this.lv.bonus ? "Bonus level" : `Level ${this.index + 1}`, 44, UI.gold, "700");
    const name = text(this, 0, 26, this.lv.name, 28, UI.text, "600");
    c.add([head, name]);
    const y = Math.min(H * 0.3, 170);
    this.tweens.add({ targets: c, y, duration: 520, ease: "Back.Out" });
    this.tweens.add({ targets: c, alpha: 0, y: y - 30, delay: 2100, duration: 450, onComplete: () => c.destroy() });
  }

  private updateSwitchLabel() {
    const sg = (this.switchBtn as unknown as { g: Phaser.GameObjects.Graphics }).g;
    const show = app.progress.data.settings.keys === "one" || this.touch;
    this.switchBtn.setVisible(show);
    const dy = chunk(sg, 112, 42, this.selected === 0 ? COLORS.pip : COLORS.rumble, false, 20);
    sg.fillStyle(INK, 1); sg.fillCircle(-36, dy - 1, 11);
    sg.fillStyle(0xffffff, 1); sg.fillCircle(-36, dy - 1, 8);
    sg.fillStyle(this.selected === 0 ? COLORS.pip : COLORS.rumble, 1); sg.fillCircle(-36, dy - 1, 4);
    this.switchLabel.setText(this.selected === 0 ? "Pip" : "Rumble").setY(dy - 1);
  }

  private drawHud() {
    // touch controls
    const t = this.touchG; t.clear();
    if (!this.touch) return;
    for (const z of this.touchZones) {
      if (z.id === "K" && this.selected !== 1) continue;
      const on = this.touchDown.has(z.id);
      t.fillStyle(INK, on ? 0.55 : 0.4); t.fillCircle(z.x, z.y, z.r + 3);
      t.fillStyle(0xffffff, on ? 0.35 : 0.16); t.fillCircle(z.x, z.y, z.r - 3);
      t.lineStyle(3, 0xffffff, on ? 0.95 : 0.6); t.strokeCircle(z.x, z.y, z.r - 3);
      t.fillStyle(0xffffff, on ? 1 : 0.9);
      const r = z.r * 0.4;
      if (z.id === "L") t.fillTriangle(z.x - r, z.y, z.x + r * 0.7, z.y - r, z.x + r * 0.7, z.y + r);
      if (z.id === "R") t.fillTriangle(z.x + r, z.y, z.x - r * 0.7, z.y - r, z.x - r * 0.7, z.y + r);
      if (z.id === "J") t.fillTriangle(z.x, z.y - r, z.x - r, z.y + r * 0.7, z.x + r, z.y + r * 0.7);
      if (z.id === "K") { t.fillRoundedRect(z.x - r, z.y - r * 0.2, r * 2, r * 0.7, 4); t.fillRect(z.x - r, z.y - r, r * 0.6, r); }
      if (z.id === "S") { t.fillStyle(this.selected === 0 ? COLORS.rumble : COLORS.pip, 1); t.fillCircle(z.x, z.y, r * 1.2); t.fillStyle(0xffffff); t.fillTriangle(z.x - r * 0.6, z.y, z.x, z.y - r * 0.6, z.x, z.y + r * 0.6); t.fillTriangle(z.x + r * 0.6, z.y, z.x, z.y - r * 0.6, z.x, z.y + r * 0.6); }
    }
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const portrait = H > W;
    // the HUD floats over the level's ceiling; in tall screens it sits above the level
    const parts = (this.hud as unknown as { parts: Record<string, Phaser.GameObjects.Container> }).parts;
    const hy = 34;
    parts.back.setPosition(34, hy);
    this.starPanel.setPosition(72, hy);
    parts.pause.setPosition(W - 34, hy);
    parts.hint.setPosition(W - 90, hy);
    this.switchBtn.setPosition(W < 560 ? W / 2 : W / 2 + 60, W < 560 ? hy + 56 : hy);
    const hudH = portrait ? 64 : 0;
    // touch zones
    this.touchZones = [];
    let ctrlH = 0;
    if (this.touch) {
      const r = Math.max(30, Math.min(48, Math.min(W, H) * 0.075));
      const by = H - r - 18;
      ctrlH = portrait ? r * 2 + 60 : 0;
      this.touchZones.push({ id: "L", x: r + 20, y: by, r }, { id: "R", x: r * 3 + 36, y: by, r });
      this.touchZones.push({ id: "J", x: W - r - 20, y: by, r }, { id: "K", x: W - r * 3 - 36, y: by, r }, { id: "S", x: W - r - 20, y: by - r * 2 - 20, r: r * 0.8 });
    }
    const availW = W, availH = H - hudH - ctrlH;
    let s = Math.min(availW / this.world.W, availH / this.world.H);
    this.follow = false;
    if (portrait && s < (this.touch ? 0.6 : 0.9)) { s = Math.min(availH / this.world.H, availW / (this.world.W * 0.45)); this.follow = true; }
    this.view.root.setScale(s);
    this.view.root.y = hudH + (availH - this.world.H * s) / 2;
    if (!this.follow) this.view.root.x = (W - this.world.W * s) / 2;
    else this.followCam(1);
    this.banner?.setPosition(W / 2, H - (this.touch ? ctrlH + 30 : 40));
  }

  private followCam(dt: number) {
    if (!this.follow) return;
    const W = this.scale.width, s = this.view.root.scaleX;
    const c = this.world.s.chars[this.mode === "demo" ? 1 : this.selected];
    const target = Phaser.Math.Clamp(W / 2 - (c.x + c.w / 2) * s, W - this.world.W * s, 0);
    this.camX += (target - this.camX) * Math.min(1, dt * 6);
    this.view.root.x = this.camX;
  }

  // ---------- test hooks (console helper) ----------
  forceWin() { if (this.mode === "play") { this.world.s.status = "won"; this.onEnd(); } }
  forceLose() { if (this.mode === "play") { this.world.s.status = "caught"; this.world.s.caught = { guard: 0, who: 0 }; this.onEnd(); } }
  select(who: Who) { this.selected = who; this.updateSwitchLabel(); }
  get levelIndex() { return this.index; }
}
