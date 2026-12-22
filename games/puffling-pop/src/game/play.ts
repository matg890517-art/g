import Phaser from "phaser";
import { LEVELS } from "../levels/levels";
import { chapterOf } from "../levels/chapters";
import { LevelRun, ShotOutcome, HELP, BOOSTS } from "../logic/game";
import { Cell, FISH_SHOTS, RAINBOW, SCORE } from "../logic/board";
import type { LevelDef } from "../logic/level";
import { cellX, cellY, BASE_LAUNCH_Y, FIELD_W, LAUNCH_X } from "../logic/hex";
import { angleTo, launchPoint, MIN_ANGLE, MAX_ANGLE, Point, ShotPath } from "../logic/shot";
import { bestMove } from "../logic/bot";
import { randomSeed } from "../logic/rng";
import { clock } from "../logic/coin-ad";
import { switches } from "../platform/switches";
import { platform } from "../platform/platform";
import { store } from "./save";
import { ads, adMiss } from "./ads";
import { sfx } from "./audio";
import { BUBBLE_TEX, FONT, UI } from "./art";
import { drawBackdrop } from "./backdrop";
import { Button, text, fitText } from "./ui";
import { openPopup, openCoinsPopup, popupUnit, Popup } from "./popup";
import { Mama, Puff, Trapped } from "./characters";

/** Local pixels per field unit inside the field container. */
const UNIT = 32;
const BUBBLE_SCALE = (2 * UNIT) / BUBBLE_TEX;
const NEXT_SCALE = BUBBLE_SCALE * 0.8;
/** Field height shown (units): from the ceiling to just under the launcher. */
const VIEW_H = BASE_LAUNCH_Y + 2.8;
const FLIGHT_SPEED = 46; // field units per second

type Sprite = Phaser.GameObjects.Container;

export class PlayScene extends Phaser.Scene {
  run!: LevelRun;
  levelId = 1;
  private seed = 0;
  private field!: Phaser.GameObjects.Container;
  private fieldBg!: Phaser.GameObjects.Graphics;
  private sprites = new Map<string, Sprite>();
  private dots: Phaser.GameObjects.Image[] = [];
  private ghost!: Phaser.GameObjects.Image;
  private launcher!: Phaser.GameObjects.Image;
  private currentS!: Phaser.GameObjects.Image;
  private nextS!: Phaser.GameObjects.Image;
  private mama!: Mama;
  private hud!: Phaser.GameObjects.Container;
  private hudBg!: Phaser.GameObjects.Graphics;
  private levelT!: Phaser.GameObjects.Text;
  private puffT!: Phaser.GameObjects.Text;
  private scoreT!: Phaser.GameObjects.Text;
  private shotsT!: Phaser.GameObjects.Text;
  private starBar!: Phaser.GameObjects.Graphics;
  private hintT!: Phaser.GameObjects.Text;
  private pauseB!: Button;
  private shotsBadge!: Phaser.GameObjects.Container;
  private backdrop?: Phaser.GameObjects.GameObject;

  private s = 10; // screen px per field unit
  private ox = 0;
  private oy = 0;
  private viewTop = 0;
  private busy = false;
  private unscoredShots = 0;
  private aiming = false;
  private swapPress = false;
  private aimAngle = 90;
  private hintPath: ShotPath | null = null;
  private popup: Popup | null = null;
  private autoTimer?: Phaser.Time.TimerEvent;
  /** A try of this level is open (not in editor tests, not after a win or Try again). */
  private roundOpen = false;
  /** The player has played this try (first aim, swap or autoplay shot): DareHop's play time starts only then. */
  private started = false;
  private ended = false;
  /** A level from the ?edit editor: no save, no Coins, no DareHop play time; ends back in the editor. */
  private testDef: LevelDef | null = null;
  /** Why the last "Watch ad" gave no shots, shown in the out-of-shots popup. */
  private loseNote = "";
  /** Fish shots already in run.shotsLeft but not shown until the fish is caught on screen. */
  private pendingBonus = 0;
  private rainbowB!: Phaser.GameObjects.Container;
  private aimB!: Phaser.GameObjects.Container;

  constructor() { super("play"); }

  init(data: { level?: number; def?: LevelDef }): void {
    this.testDef = data.def ?? null;
    this.levelId = this.testDef ? 0 : Math.max(1, Math.min(LEVELS.length, data.level ?? 1));
    this.pendingBonus = 0;
    this.sprites = new Map();
    this.dots = [];
    this.popup = null;
    this.busy = false;
    this.unscoredShots = 0;
    this.aiming = false;
    this.hintPath = null;
    this.ended = false;
    this.roundOpen = false;
    this.started = false;
    this.loseNote = "";
    // Phaser keeps a paused clock paused when a scene starts again (Restart or Levels from the pause popup); the timer
    // that unlocks the next shot would never run.
    this.time.paused = false;
  }

  create(): void {
    const def = this.testDef ?? LEVELS[this.levelId - 1];
    this.seed = switches.seed ?? randomSeed();
    this.run = new LevelRun(def, this.seed);
    this.tweens.timeScale = switches.speed;
    this.time.timeScale = switches.speed;

    this.field = this.add.container(0, 0).setDepth(1);
    this.fieldBg = this.add.graphics();
    this.field.add(this.fieldBg);
    for (const { r, c, cell } of this.run.board.cells()) this.addBubble(r, c, cell);
    for (let i = 0; i < 90; i++) {
      const d = this.add.image(0, 0, "dot").setScale(0.32).setVisible(false);
      this.dots.push(d);
      this.field.add(d);
    }
    this.ghost = this.add.image(0, 0, "ghost").setScale(BUBBLE_SCALE).setVisible(false).setAlpha(0.8);
    this.launcher = this.add.image(0, 0, "launcher").setOrigin(0.5, 0.55);
    this.fitUnits(this.launcher, 5.0);
    this.mama = new Mama(this, 0, 0, 6.3 * UNIT);
    this.currentS = this.add.image(0, 0, "b0").setScale(BUBBLE_SCALE);
    this.nextS = this.add.image(0, 0, "b0").setScale(NEXT_SCALE);
    this.swapIcon = this.add.image(0, 0, "icSwap");
    this.fitUnits(this.swapIcon, 1.15);
    this.field.add([this.ghost, this.mama, this.launcher, this.currentS, this.swapIcon, this.nextS]);
    this.updateQueue();
    this.placeLauncher(false);

    this.buildHud();
    this.layout();
    const onResize = () => this.relayout();
    this.scale.on("resize", onResize);
    this.events.once("shutdown", () => {
      this.scale.off("resize", onResize);
      this.autoTimer?.remove();
      platform.gameplayStop();
    });

    // A press on a HUD button (pause, hint, boosts) never starts an aim.
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (!over.length) this.onDown(p); });
    this.input.on("pointermove", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length && !this.aiming) { if (!p.wasTouch && !this.hintPath) this.hideAim(); return; }
      this.onMove(p);
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.keyboard?.on("keydown-SPACE", () => this.trySwap());

    this.startRound();
    if (!this.testDef) platform.event("level_start", { level: this.levelId });

    const tip = def.tip;
    if (tip && this.testDef) {
      this.showTip(tip);
    } else if (tip && (!store.p.tips.includes(def.id) || switches.autoplay)) {
      store.p.tips.push(def.id); // goes out with the next save: looking at a level is no reason for one
      this.showTip(tip);
    } else {
      this.scheduleAuto();
    }
    // DareHop paused the game while the level was loading (a break ad, a hidden tab).
    if (platform.paused) this.openPause();
  }

  // ---------------------------------------------------------------- layout
  private relayout(): void {
    // Menus and popups are rebuilt; the board, queue and score stay in this.run.
    const reopen = this.popup ? this.popupKind : null;
    this.popup?.root.destroy();
    this.popup = null;
    this.backdrop?.destroy();
    this.hud.destroy();
    this.buildHud();
    this.layout();
    if (reopen) this.reopen(reopen);
  }

  private popupKind: "pause" | "win" | "lose" | "tip" | "test" | "coins" | null = null;
  private tipText = "";
  private winInfo: { stars: number; earned: number } | null = null;

  private reopen(kind: string): void {
    if (kind === "pause") this.openPause();
    else if (kind === "win" && this.winInfo) this.openWin(this.winInfo.stars, this.winInfo.earned);
    else if (kind === "lose") this.openLose();
    else if (kind === "tip") this.showTip(this.tipText);
    else if (kind === "test") this.openTestEnd();
    else if (kind === "coins") this.openCoins();
  }

  private layout(): void {
    const { width: w, height: h } = this.scale;
    this.backdrop = drawBackdrop(this, w, h, "play");
    const portrait = h >= w * 1.05;
    const u = popupUnit(this);
    const hudH = u * 1.75;
    const beam = 1.0; // units of wooden beam above row 0
    if (portrait) {
      this.s = Math.min((w * 0.92) / FIELD_W, (h - hudH - u * 1.2) / (VIEW_H + beam));
      this.ox = (w - FIELD_W * this.s) / 2;
      this.oy = hudH + beam * this.s + Math.max(0, (h - hudH - (VIEW_H + beam) * this.s) * 0.2);
    } else {
      this.s = Math.min((w * 0.5) / FIELD_W, (h - hudH) / (VIEW_H + beam));
      this.ox = (w - FIELD_W * this.s) / 2;
      this.oy = hudH + beam * this.s;
    }
    this.field.setScale(this.s / UNIT);
    this.applyScroll(false);
    this.drawFieldBg();
    this.layoutHud(portrait, u, hudH);
  }

  /** The play area: a deep-blue panel between two wooden posts, a roped beam on top. */
  private drawFieldBg(): void {
    const g = this.fieldBg;
    g.clear();
    const lp = launchPoint(this.run.board);
    const W = FIELD_W * UNIT;
    const top = -1.0 * UNIT;
    const panelBottom = (lp.y - 2.4) * UNIT;
    // Panel: solid deep blue behind the bubbles, fading out above the launcher.
    const solidTo = Math.max(top + UNIT * 4, (lp.y - 7) * UNIT);
    g.fillStyle(0x1f5fae, 0.94).fillRect(0, top, W, solidTo - top);
    g.fillGradientStyle(0x1f5fae, 0x1f5fae, 0x3b86d4, 0x3b86d4, 0.94, 0.94, 0.0, 0.0);
    g.fillRect(0, solidTo - 1, W, panelBottom - solidTo + 1);
    // Posts.
    const postW = 0.5 * UNIT;
    for (const x of [-postW, W]) {
      g.fillStyle(0x8e5d33, 1).fillRect(x, top, postW, solidTo - top);
      g.fillStyle(0xc08a52, 1).fillRect(x + postW * 0.15, top, postW * 0.45, solidTo - top);
      g.fillGradientStyle(0x8e5d33, 0x8e5d33, 0x8e5d33, 0x8e5d33, 1, 1, 0, 0).fillRect(x, solidTo - 1, postW, panelBottom - solidTo + UNIT * 2);
    }
    // Beam with rope knots.
    const bh = 0.62 * UNIT;
    g.fillStyle(0x6e4423, 1).fillRoundedRect(-postW * 1.4, top - bh * 0.2, W + postW * 2.8, bh, bh * 0.35);
    g.fillStyle(0xc08a52, 1).fillRoundedRect(-postW * 1.4, top - bh * 0.25, W + postW * 2.8, bh * 0.8, bh * 0.35);
    g.fillStyle(0xe0b07a, 1).fillRect(-postW, top - bh * 0.1, W + postW * 2, bh * 0.14);
    for (const x of [-postW / 2, W + postW / 2]) {
      g.fillStyle(0xd9b98a, 1).fillCircle(x, top + bh * 0.15, bh * 0.62);
      g.lineStyle(3, 0xa47c4a, 1).strokeCircle(x, top + bh * 0.15, bh * 0.62);
      g.lineBetween(x - bh * 0.5, top - bh * 0.15, x + bh * 0.5, top + bh * 0.45);
      g.lineBetween(x - bh * 0.5, top + bh * 0.45, x + bh * 0.5, top - bh * 0.15);
    }
    // Ring that holds the next bubble.
    g.fillStyle(0x000000, 0.18).fillCircle((lp.x + 3.5) * UNIT, (lp.y + 0.75) * UNIT + 4, 1.15 * UNIT);
    g.fillStyle(0xf4f1ea, 1).fillCircle((lp.x + 3.5) * UNIT, (lp.y + 0.75) * UNIT, 1.15 * UNIT);
    g.fillStyle(0xc9c2b4, 1).fillCircle((lp.x + 3.5) * UNIT, (lp.y + 0.75) * UNIT, 0.98 * UNIT);
    g.fillStyle(0xe9e4da, 1).fillCircle((lp.x + 3.5) * UNIT, (lp.y + 0.75) * UNIT, 0.9 * UNIT);
  }

  private applyScroll(animate: boolean): void {
    this.viewTop = launchPoint(this.run.board).y - BASE_LAUNCH_Y;
    const x = this.ox, y = this.oy - this.viewTop * this.s;
    if (animate && Math.abs(this.field.y - y) > 1) {
      this.tweens.add({ targets: this.field, x, y, duration: 350, ease: "Sine.InOut" });
    } else {
      this.field.setPosition(x, y);
    }
  }

  /** Sizes an image to a height in field units. */
  private fitUnits(o: Phaser.GameObjects.Image, units: number): void {
    o.setScale((units * UNIT) / o.height);
  }

  private setMama(mood: "idle" | "happy" | "sad"): void {
    this.mama.setMood(mood);
  }

  private placeLauncher(animate: boolean): void {
    const lp = launchPoint(this.run.board);
    const set = (o: Phaser.GameObjects.Image | Mama, x: number, y: number) =>
      animate ? this.tweens.add({ targets: o, x, y, duration: 350 }) : o.setPosition(x, y);
    // The bubble sits in the shell's gold ring.
    set(this.launcher, lp.x * UNIT, (lp.y + 0.55) * UNIT);
    set(this.currentS, lp.x * UNIT, lp.y * UNIT);
    set(this.nextS, (lp.x + 3.5) * UNIT, (lp.y + 0.75) * UNIT);
    set(this.swapIcon, (lp.x + 2.05) * UNIT, (lp.y + 0.75) * UNIT);
    set(this.mama, (lp.x - 6.2) * UNIT, (lp.y + 3.0) * UNIT);
  }

  // ---------------------------------------------------------------- HUD
  private buildHud(): void {
    const u = popupUnit(this);
    this.hud = this.add.container(0, 0).setDepth(10);
    this.hudBg = this.add.graphics();
    this.hud.add(this.hudBg);
    this.pauseB = new Button(this, 0, 0, u * 1.25, u * 1.25, "", () => this.openPause(), { round: true, icon: "pause" });
    this.levelSign = this.add.container(0, 0);
    this.levelT = text(this, 0, -u * 0.04, this.testDef ? "Test level" : `Level ${this.levelId}`, u * 0.56, "#ffffff", 800).setStroke("#4a2a12", u * 0.1);
    this.puffPill = this.add.container(0, 0);
    const puffIcon = this.add.image(0, 0, "puffling").setName("puffIcon");
    const puffLbl = text(this, 0, 0, "Pufflings", u * 0.3, "#24324a", 800).setName("puffLbl");
    this.puffT = text(this, 0, 0, "", u * 0.5, "#24324a", 800);
    this.puffPill.add([this.add.graphics().setName("pillBg"), puffIcon, puffLbl, this.puffT]);
    this.scoreT = text(this, 0, 0, "0", u * 0.52, "#ffffff", 800).setStroke("#1f4f8c", u * 0.12);
    this.starBar = this.add.graphics();
    this.starIcons = [this.add.image(0, 0, "starEmpty"), this.add.image(0, 0, "starEmpty"), this.add.image(0, 0, "starEmpty")];
    // Shots badge and hint pill (bottom corners).
    this.shotsBadge = this.add.container(0, 0);
    this.shotsT = text(this, 0, 0, "", u * 0.72, "#ffffff", 800);
    this.shotsBadge.add([this.add.graphics().setName("bg"), text(this, 0, 0, "Shots\nLeft", u * 0.3, "#1f3f7a", 800).setName("lbl").setLineSpacing(-u * 0.12), this.shotsT]);
    this.hintBox = this.add.container(0, 0);
    this.hintT = text(this, 0, 0, "", u * 0.34, "#ffffff", 800);
    const hintZone = this.add.zone(0, 0, 10, 10).setName("zone").setInteractive();
    hintZone.on("pointerup", () => { sfx.unlock(); sfx.play("click"); this.useHint(); });
    this.hintBox.add([this.add.graphics().setName("bg"), text(this, 0, 0, "Hint", u * 0.5, "#1f3f7a", 800).setName("lbl"), this.hintT, hintZone]);
    this.levelSign.add([this.add.graphics().setName("bg"), this.levelT]);
    // Free boosts (rainbow, long aim): round buttons with a count badge.
    this.rainbowB = this.boostButton("b5", u, () => this.useRainbow());
    this.aimB = this.boostButton("icAim", u, () => this.useLongAim());
    this.hud.add([this.levelSign, this.puffPill, this.scoreT, this.starBar, ...this.starIcons, this.pauseB, this.shotsBadge, this.hintBox, this.rainbowB, this.aimB]);
    this.refreshHud();
  }

  private boostButton(icon: string, u: number, onClick: () => void): Phaser.GameObjects.Container {
    const c = this.add.container(0, 0);
    const d = u * 1.3;
    const face = this.add.image(0, 0, "roundBlue").setName("face");
    face.setScale(d / Math.max(face.width, face.height));
    const ic = this.add.image(0, -d * 0.03, icon).setName("icon");
    ic.setScale((d * (icon === "b5" ? 0.62 : 0.58)) / ic.height);
    const badge = this.add.graphics().setName("badge");
    badge.fillStyle(0x1f3f7a, 1).fillCircle(d * 0.36, d * 0.34, d * 0.21);
    badge.fillStyle(0xffffff, 1).fillCircle(d * 0.36, d * 0.34, d * 0.17);
    const n = text(this, d * 0.36, d * 0.33, "", d * 0.26, "#1f3f7a", 800).setName("count");
    c.add([face, ic, badge, n]);
    c.setSize(d, d).setInteractive(new Phaser.Geom.Rectangle(0, 0, d, d), Phaser.Geom.Rectangle.Contains);
    c.on("pointerdown", () => c.setScale(0.92));
    c.on("pointerout", () => c.setScale(1));
    c.on("pointerup", () => { c.setScale(1); sfx.unlock(); onClick(); });
    return c;
  }

  private refreshBoost(c: Phaser.GameObjects.Container, open: boolean, left: number, active: boolean): void {
    c.setVisible(open);
    const face = c.getByName("face") as Phaser.GameObjects.Image;
    const icon = c.getByName("icon") as Phaser.GameObjects.Image;
    const usable = left > 0 && this.run.state === "play";
    face.setTexture(active ? "roundGrey" : "roundBlue");
    if (active) face.setTint(UI.gold); else if (!usable) face.setTint(0xb8bec8); else face.clearTint();
    icon.setAlpha(usable || active ? 1 : 0.45);
    (c.getByName("count") as Phaser.GameObjects.Text).setText(String(Math.max(0, left)));
  }

  private levelSign!: Phaser.GameObjects.Container;
  private puffPill!: Phaser.GameObjects.Container;
  private starIcons: Phaser.GameObjects.Image[] = [];
  private hintBox!: Phaser.GameObjects.Container;
  private swapIcon!: Phaser.GameObjects.Image;

  private layoutHud(portrait: boolean, u: number, hudH: number): void {
    const { width: w, height: h } = this.scale;
    this.hudBg.clear();
    // Top row: pause · level sign · pufflings pill · score and star bar.
    const rowW = portrait ? w : Math.min(w, Math.max(FIELD_W * this.s + u * 6, u * 16));
    const x0 = (w - rowW) / 2;
    const cy = hudH * 0.5;
    const sc = Math.min(1, rowW / (u * 12.5));
    this.pauseB.setPosition(x0 + u * 0.85 * sc, cy).setScale(sc);
    // Level sign (wooden plank).
    const lw = u * 2.9 * sc, lh = u * 0.95 * sc;
    const lx = x0 + u * 1.7 * sc + lw / 2;
    this.levelSign.setPosition(lx, cy);
    const lbg = this.levelSign.getByName("bg") as Phaser.GameObjects.Graphics;
    lbg.clear();
    lbg.fillStyle(0x5a3418, 1).fillRoundedRect(-lw / 2, -lh / 2 + lh * 0.08, lw, lh, lh * 0.35);
    lbg.fillStyle(0xa8693a, 1).fillRoundedRect(-lw / 2, -lh / 2, lw, lh * 0.94, lh * 0.35);
    lbg.fillStyle(0xc4844c, 1).fillRoundedRect(-lw / 2 + lh * 0.12, -lh / 2 + lh * 0.1, lw - lh * 0.24, lh * 0.32, lh * 0.16);
    this.levelT.setFontSize(u * 0.52 * sc);
    fitText(this.levelT, lw * 0.86);
    // Pufflings pill.
    const pw = u * 3.4 * sc, ph = u * 1.2 * sc;
    const px = lx + lw / 2 + u * 0.25 * sc + pw / 2;
    this.puffPill.setPosition(px, cy);
    const pbg = this.puffPill.getByName("pillBg") as Phaser.GameObjects.Graphics;
    pbg.clear();
    pbg.fillStyle(0x1f4f8c, 1).fillRoundedRect(-pw / 2, -ph / 2 + ph * 0.06, pw, ph, ph / 2);
    pbg.fillStyle(0xffffff, 1).fillRoundedRect(-pw / 2, -ph / 2, pw, ph * 0.96, ph / 2);
    pbg.fillStyle(0xdcefff, 1).fillRoundedRect(-pw / 2 + ph * 0.08, -ph / 2 + ph * 0.08, pw - ph * 0.16, ph * 0.8, ph * 0.4);
    const icon = this.puffPill.getByName("puffIcon") as Phaser.GameObjects.Image;
    icon.setPosition(-pw / 2 + ph * 0.62, ph * 0.02).setScale((ph * 1.05) / icon.height);
    (this.puffPill.getByName("puffLbl") as Phaser.GameObjects.Text).setFontSize(u * 0.3 * sc).setPosition(pw * 0.14, -ph * 0.2);
    this.puffT.setFontSize(u * 0.5 * sc).setPosition(pw * 0.14, ph * 0.17);
    // Score and stars.
    const bx = px + pw / 2 + u * 0.35 * sc;
    const bw = Math.max(u * 2.5, x0 + rowW - u * 0.35 - bx);
    this.scoreT.setFontSize(u * 0.5 * sc).setPosition(bx + bw / 2, cy - ph * 0.3);
    this.layoutStarBar(bx, cy + ph * 0.22, bw, u * 0.38 * sc, u);
    // Bottom corners: shots badge (left) and hint pill (right).
    const lp = launchPoint(this.run.board);
    const launchY = this.oy + (lp.y - this.viewTop) * this.s;
    const by = Math.min(h - u * 1.05, Math.max(launchY + u * 1.3, h - u * 1.3));
    const r = u * 1.1;
    this.shotsBadge.setPosition(portrait ? u * 1.15 : this.ox - u * 2.4, portrait ? by : h - u * 1.3);
    const sb = this.shotsBadge.getByName("bg") as Phaser.GameObjects.Graphics;
    sb.clear();
    sb.fillStyle(0x000000, 0.2).fillCircle(0, r * 0.08, r);
    sb.fillStyle(0xc77a14, 1).fillCircle(0, 0, r);
    sb.fillStyle(0xf8c43a, 1).fillCircle(0, 0, r * 0.9);
    sb.fillStyle(0xfff4dc, 1).fillCircle(0, 0, r * 0.76);
    sb.fillStyle(0x1f3f7a, 1).fillRoundedRect(-r * 0.58, r * 0.02, r * 1.16, r * 0.62, r * 0.28);
    (this.shotsBadge.getByName("lbl") as Phaser.GameObjects.Text).setFontSize(u * 0.27).setPosition(0, -r * 0.34);
    this.shotsT.setFontSize(u * 0.52).setPosition(0, r * 0.31);
    const hw = u * 3.3, hh = u * 1.4;
    this.hintBox.setPosition(portrait ? w - u * 0.3 - hw / 2 : this.ox + FIELD_W * this.s + u * 2.9, portrait ? by : h - u * 1.3);
    const hb = this.hintBox.getByName("bg") as Phaser.GameObjects.Graphics;
    hb.clear();
    hb.fillStyle(0x000000, 0.2).fillRoundedRect(-hw / 2, -hh / 2 + hh * 0.1, hw, hh, hh * 0.38);
    hb.fillStyle(0xd98a12, 1).fillRoundedRect(-hw / 2, -hh / 2, hw, hh, hh * 0.38);
    hb.fillStyle(0xffd64a, 1).fillRoundedRect(-hw / 2 + hh * 0.07, -hh / 2 + hh * 0.06, hw - hh * 0.14, hh * 0.86, hh * 0.33);
    hb.fillStyle(0xffffff, 0.35).fillRoundedRect(-hw / 2 + hh * 0.2, -hh / 2 + hh * 0.12, hw - hh * 0.4, hh * 0.22, hh * 0.1);
    // Light bulb.
    const bxl = -hw / 2 + hh * 0.5;
    hb.fillStyle(0xfff3a0, 1).fillCircle(bxl, -hh * 0.08, hh * 0.24);
    hb.lineStyle(hh * 0.05, 0xd98a12, 1).strokeCircle(bxl, -hh * 0.08, hh * 0.24);
    hb.fillStyle(0x8a94a6, 1).fillRoundedRect(bxl - hh * 0.12, hh * 0.14, hh * 0.24, hh * 0.16, hh * 0.04);
    // Price tag.
    hb.fillStyle(0x2f9e3a, 1).fillRoundedRect(-hw * 0.18, hh * 0.04, hw * 0.62, hh * 0.36, hh * 0.18);
    (this.hintBox.getByName("lbl") as Phaser.GameObjects.Text).setFontSize(u * 0.46).setPosition(hw * 0.13, -hh * 0.2);
    this.hintT.setFontSize(u * 0.3).setPosition(hw * 0.13, hh * 0.21);
    (this.hintBox.getByName("zone") as Phaser.GameObjects.Zone).setSize(hw, hh);
    // Boosts sit side by side just above the hint pill (both orientations).
    this.rainbowB.setPosition(this.hintBox.x - u * 0.82, this.hintBox.y - hh / 2 - u * 0.95);
    this.aimB.setPosition(this.hintBox.x + u * 0.82, this.hintBox.y - hh / 2 - u * 0.95);
    this.refreshHud();
  }

  private starBarBox = { x: 0, y: 0, w: 0, h: 0, u: 0 };
  private layoutStarBar(x: number, y: number, w: number, h: number, u: number): void {
    this.starBarBox = { x, y, w, h, u };
    this.drawStarBar();
  }

  /** Score bar: star 1 sits at the end of a win (any score), stars 2 and 3 at the level targets. */
  private drawStarBar(): void {
    const { x, y, w, h } = this.starBarBox;
    const g = this.starBar;
    g.clear();
    // Stars sit at 1/3, 2/3 and the end; the fill reaches 2/3 at the star-2 target and the end at star 3.
    const [s2, s3] = this.run.def.stars;
    const sc = this.run.score - this.unscoredShots * SCORE.shotLeft;
    const f = sc >= s3 ? 1 : sc >= s2 ? 2 / 3 + ((sc - s2) / (s3 - s2)) / 3 : (sc / s2) * (2 / 3);
    g.fillStyle(0x1f4f8c, 1).fillRoundedRect(x - 3, y - h / 2 - 3, w + 6, h + 6, (h + 6) / 2);
    g.fillStyle(0x0f2c55, 1).fillRoundedRect(x, y - h / 2, w, h, h / 2);
    if (f > 0) {
      g.fillStyle(0xf2a516, 1).fillRoundedRect(x, y - h / 2, Math.max(h, w * f), h, h / 2);
      g.fillStyle(0xffd94a, 1).fillRoundedRect(x, y - h / 2, Math.max(h, w * f), h * 0.55, h * 0.27);
    }
    const got = [this.run.state === "won", sc >= s2, sc >= s3];
    [1 / 3, 2 / 3, 1].forEach((at, i) => {
      const st = this.starIcons[i];
      if (!st) return;
      st.setTexture(got[i] ? "star" : "starEmpty");
      st.setPosition(x + w * at - (i === 2 ? h * 0.6 : 0), y).setScale((h * 2.1) / st.height);
    });
  }

  private refreshHud(): void {
    if (!this.hud?.active) return;
    const run = this.run;
    this.puffT.setText(`${run.creaturesStart - run.creaturesLeft} / ${run.creaturesStart}`);
    this.scoreT.setText((run.score - this.unscoredShots * SCORE.shotLeft).toLocaleString());
    const shots = Math.max(0, (run.state === "won" ? this.unscoredShots : run.shotsLeft) - this.pendingBonus);
    this.shotsT.setText(String(shots));
    this.shotsT.setColor(shots <= 3 ? "#ff8a80" : "#ffffff");
    const price = run.hintPrice;
    this.hintT.setText(price === 0 ? "1 free" : `${price} coins`);
    this.refreshBoost(this.rainbowB, run.boostOpen("rainbow"), run.boostLeft("rainbow"), run.current === RAINBOW);
    const aimOn = run.aimShots > 0;
    this.refreshBoost(this.aimB, run.boostOpen("aim"), aimOn ? run.aimShots : run.boostLeft("aim"), aimOn);
    this.drawStarBar();
  }

  // ---------------------------------------------------------------- bubbles
  private key(r: number, c: number): string { return `${r},${c}`; }

  private addBubble(r: number, c: number, cell: Cell): Sprite {
    const s = this.add.container(cellX(r, c) * UNIT, cellY(r) * UNIT);
    if (cell.k === "s") s.add(this.add.image(0, 0, "stone").setScale(BUBBLE_SCALE));
    else if (cell.k === "f") {
      const img = this.add.image(0, 0, "fire").setScale(BUBBLE_SCALE);
      s.add(img);
      this.tweens.add({ targets: img, scale: BUBBLE_SCALE * 1.05, duration: 420 + ((r * 5 + c * 3) % 4) * 60, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (cell.k === "m") {
      const img = this.add.image(0, 0, "fish").setScale(BUBBLE_SCALE);
      s.add(img);
      this.tweens.add({ targets: img, angle: { from: -6, to: 6 }, duration: 700 + ((r * 7 + c * 11) % 5) * 80, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (cell.creature) s.add(new Trapped(this, 0, 0, 2 * UNIT * 1.05).setName("puff"));
    else {
      // An iced bubble hides its colour until the ice cracks.
      s.add(this.add.image(0, 0, `b${cell.color}`).setScale(BUBBLE_SCALE).setName("col").setVisible(!cell.ice));
      if (cell.ice) s.add(this.add.image(0, 0, "ice").setScale(BUBBLE_SCALE).setName("ice"));
    }
    this.field.addAt(s, 1);
    this.sprites.set(this.key(r, c), s);
    return s;
  }

  private updateQueue(): void {
    this.currentS.setTexture(`b${this.run.current}`);
    this.nextS.setTexture(`b${this.run.next}`);
  }

  // ---------------------------------------------------------------- input
  private toField(p: Phaser.Input.Pointer): Point {
    return { x: (p.x - this.field.x) / this.s, y: (p.y - this.field.y) / this.s };
  }

  private canAim(): boolean {
    return !this.busy && !this.popup && this.run.state === "play" && !switches.autoplay;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    sfx.unlock();
    const f = this.toField(p);
    const lp = launchPoint(this.run.board);
    if (f.x < -0.5 || f.x > FIELD_W + 0.5) return;
    // Pressing on the launcher or the next bubble swaps.
    const nearNext = Math.hypot(f.x - (lp.x + 3.1), f.y - (lp.y + 1.3)) < 1.6;
    const nearCur = Math.hypot(f.x - lp.x, f.y - lp.y) < 1.4;
    if (nearNext || nearCur) { this.swapPress = true; return; }
    if (f.y > lp.y - 0.5) return;
    this.firstInput();
    this.aiming = true;
    this.setAim(f);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const f = this.toField(p);
    const lp = launchPoint(this.run.board);
    if (this.aiming || (!p.wasTouch && f.y < lp.y - 0.5 && f.x > -1 && f.x < FIELD_W + 1)) this.setAim(f);
    else if (!p.wasTouch) this.hideAim();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.swapPress) {
      this.swapPress = false;
      this.trySwap();
      return;
    }
    if (!this.aiming || !this.canAim()) { this.aiming = false; return; }
    this.aiming = false;
    const f = this.toField(p);
    const lp = launchPoint(this.run.board);
    if (f.y > lp.y - 0.5) { this.hideAim(); return; } // released below the launcher: cancel
    this.shoot(this.aimAngle);
  }

  private trySwap(): void {
    if (ads.busy) return; // the Space key; taps are off during an ad anyway
    if (!this.canAim() && !(switches.autoplay && !this.busy)) return;
    if (this.run.state !== "play" || this.busy) return;
    this.firstInput();
    if (this.run.current === RAINBOW) {
      // The rainbow stays in the shell until it is shot.
      this.tweens.add({ targets: this.currentS, x: this.currentS.x + 6, duration: 50, yoyo: true, repeat: 2 });
      return;
    }
    this.animateSwap();
    if (this.hintPath) this.hideAim();
  }

  private animateSwap(): void {
    if (this.run.current === RAINBOW) return;
    this.busy = true;
    const outgoing = this.add.image(this.currentS.x, this.currentS.y, this.currentS.texture.key).setScale(BUBBLE_SCALE);
    const incoming = this.add.image(this.nextS.x, this.nextS.y, this.nextS.texture.key).setScale(NEXT_SCALE);
    this.field.add([outgoing, incoming]);
    this.currentS.setVisible(false);
    this.nextS.setVisible(false);
    this.run.swap();
    this.updateQueue();
    sfx.play("swap");

    const lerp = Phaser.Math.Linear;
    const from = this.currentS, to = this.nextS;
    this.tweens.addCounter({
      from: 0, to: 1, duration: 190, ease: "Sine.InOut",
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        const arc = Math.sin(t * Math.PI) * UNIT;
        outgoing.setPosition(lerp(from.x, to.x, t), lerp(from.y, to.y, t) + arc)
          .setScale(lerp(BUBBLE_SCALE, NEXT_SCALE, t));
        incoming.setPosition(lerp(to.x, from.x, t), lerp(to.y, from.y, t) - arc)
          .setScale(lerp(NEXT_SCALE, BUBBLE_SCALE, t));
      },
      onComplete: () => {
        outgoing.destroy();
        incoming.destroy();
        from.setVisible(true);
        to.setVisible(true);
        this.busy = false;
      },
    });
    this.tweens.add({ targets: this.swapIcon, angle: this.swapIcon.angle + 180, duration: 190 });
  }

  private setAim(f: Point): void {
    this.aimAngle = angleTo(this.run.board, f);
    this.mama.look(this.aimAngle);
    this.drawAim(this.run.aim(this.aimAngle), false);
  }

  /** `full` = the hint's gold path; the long-aim boost shows the whole path in white. */
  private drawAim(path: ShotPath, full: boolean): void {
    const pts = path.points;
    const maxLen = full || this.run.aimShots > 0 ? 999 : 26;
    const spacing = 1.25;
    let i = 0;
    let travelled = 0;
    for (let k = 0; k < pts.length - 1 && i < this.dots.length; k++) {
      const a = pts[k], b = pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let t = k === 0 ? 1.6 : (spacing - (travelled % spacing));
      for (; t < len && i < this.dots.length && travelled + t < maxLen; t += spacing) {
        const d = this.dots[i++];
        d.setPosition((a.x + ((b.x - a.x) * t) / len) * UNIT, (a.y + ((b.y - a.y) * t) / len) * UNIT).setVisible(true);
        d.setTint(full ? UI.gold : 0xffffff).setAlpha(maxLen > 100 ? 0.95 : 1 - (travelled + t) / (maxLen * 1.15));
      }
      travelled += len;
    }
    for (; i < this.dots.length; i++) this.dots[i].setVisible(false);
    const showGhost = full || travelled <= maxLen;
    this.ghost.setVisible(showGhost).setPosition(cellX(path.cell.r, path.cell.c) * UNIT, cellY(path.cell.r) * UNIT);
    this.ghost.setTint(full ? UI.gold : 0xffffff);
  }

  private hideAim(): void {
    for (const d of this.dots) d.setVisible(false);
    this.ghost.setVisible(false);
    this.hintPath = null;
  }

  // ---------------------------------------------------------------- shooting
  private shoot(angle: number): void {
    if (this.busy || this.run.state !== "play") return;
    this.firstInput();
    this.busy = true;
    this.hideAim();
    sfx.play(this.run.current === RAINBOW ? "rainbow" : "shoot");
    const out = this.run.shoot(Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angle)));
    this.unscoredShots = out.bonus / SCORE.shotLeft;
    this.pendingBonus = out.result.bonusShots; // shown when the fish is caught on screen
    this.refreshHud();
    const ball = this.add.image(this.currentS.x, this.currentS.y, `b${out.color}`).setScale(BUBBLE_SCALE);
    this.field.add(ball);
    this.currentS.setVisible(false);
    this.updateQueue();
    this.mama.shoot();

    const pts = out.path.points;
    const end = { x: cellX(out.path.cell.r, out.path.cell.c), y: cellY(out.path.cell.r) };
    const legs = [...pts.slice(1, -1), end];
    let prev = pts[0];
    const chain = legs.map((p, i) => {
      const d = Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
      return { x: p.x * UNIT, y: p.y * UNIT, duration: Math.max(30, (d / FLIGHT_SPEED) * 1000), bounce: i < legs.length - 1 };
    });
    const step = (i: number) => {
      if (i >= chain.length) { ball.destroy(); this.land(out); return; }
      const leg = chain[i];
      this.tweens.add({
        targets: ball, x: leg.x, y: leg.y, duration: leg.duration, ease: "Linear",
        onComplete: () => { if (leg.bounce) sfx.play("bounce"); step(i + 1); },
      });
    };
    step(0);
  }

  /** Fade in from inside the shell while keeping the bubble at its normal size. */
  private loadBubble(): void {
    const sprite = this.currentS;
    const offset = 1.55 * UNIT / sprite.displayHeight;
    sprite.setVisible(true).setAlpha(0).setOrigin(0.5, 0.5 - offset);
    this.tweens.addCounter({
      from: 0, to: 1, duration: 145, ease: "Sine.Out",
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        sprite.setOrigin(0.5, 0.5 - offset * (1 - t)).setAlpha(t);
      },
      onComplete: () => sprite.setOrigin(0.5).setAlpha(1),
    });
  }

  private land(out: ShotOutcome): void {
    const { cell } = out.path;
    const placed = this.addBubble(cell.r, cell.c, { k: "c", color: out.color, creature: false, ice: false });
    if (out.state !== "won") this.loadBubble();
    const res = out.result;
    // Trapped pufflings right next to the landing get a fright.
    for (const [, s] of this.sprites) {
      const t = s.getByName("puff") as Trapped | null;
      if (t && Math.hypot(s.x - placed.x, s.y - placed.y) < UNIT * 2.3) t.fright();
    }
    if (!res.popped.length) {
      sfx.play("stick");
      placed.setScale(1.12);
      this.tweens.add({ targets: placed, scale: 1, duration: 120 });
      // Nudge the neighbours a little.
      this.afterResolve(out, 160);
      return;
    }
    // Pops, nearest first.
    const order = [...res.popped].sort((a, b) => Math.hypot(a.r - cell.r, a.c - cell.c) - Math.hypot(b.r - cell.r, b.c - cell.c));
    order.forEach((p, i) => {
      const s = this.sprites.get(this.key(p.r, p.c));
      this.sprites.delete(this.key(p.r, p.c));
      if (!s) return;
      const creature = p.cell.k === "c" && p.cell.creature;
      this.time.delayedCall(i * 40, () => {
        if (p.cell.k === "f") this.blast(s.x, s.y);
        else sfx.play("pop", i);
        this.burst(s.x, s.y, p.cell.k === "c" ? p.cell.color : p.cell.k === "f" ? 6 : -1);
        this.popScore(s.x, s.y, creature ? 110 : 10);
        if (creature) this.freePuff(s.x, s.y);
        if (p.cell.k === "m") this.catchFish(s.x, s.y);
        this.tweens.add({ targets: s, scale: 1.35, alpha: 0, duration: 140, onComplete: () => s.destroy() });
      });
    });
    const popTime = order.length * 40 + 120;
    // Ice breaks.
    this.time.delayedCall(popTime * 0.6, () => {
      for (const p of res.iceBroken) {
        const s = this.sprites.get(this.key(p.r, p.c));
        const ice = s?.getByName("ice") as Phaser.GameObjects.Image | null;
        if (!s || !ice) continue;
        sfx.play("ice");
        for (let k = 0; k < 5; k++) {
          const sh = this.add.image(s.x, s.y, "shard").setScale(0.5).setAngle(k * 70);
          this.field.add(sh);
          this.tweens.add({ targets: sh, x: s.x + (k - 2) * 18, y: s.y + 40 + k * 8, alpha: 0, angle: k * 120, duration: 450, onComplete: () => sh.destroy() });
        }
        ice.destroy();
        (s.getByName("col") as Phaser.GameObjects.Image | null)?.setVisible(true);
      }
    });
    // Falls.
    this.time.delayedCall(popTime, () => {
      if (res.fallen.length) sfx.play("fall");
      res.fallen.forEach((f, i) => {
        const s = this.sprites.get(this.key(f.r, f.c));
        this.sprites.delete(this.key(f.r, f.c));
        if (!s) return;
        const creature = f.cell.k === "c" && f.cell.creature;
        if (creature) {
          // The bubble bursts as it lets go and the puffling flies off.
          this.time.delayedCall(i * 15, () => { this.burst(s.x, s.y, -1); this.freePuff(s.x, s.y); this.popScore(s.x, s.y, 120); s.destroy(); });
          return;
        }
        if (f.cell.k === "m") {
          // A falling fish is caught too.
          this.time.delayedCall(i * 15, () => { this.burst(s.x, s.y, -1); this.catchFish(s.x, s.y); this.popScore(s.x, s.y, 20); s.destroy(); });
          return;
        }
        this.popScore(s.x, s.y, 20);
        this.tweens.add({
          targets: s, y: s.y + (12 + (i % 4)) * UNIT, x: s.x + ((i % 5) - 2) * 6, alpha: 0, angle: (i % 2 ? 1 : -1) * 40,
          duration: 650, delay: i * 12, ease: "Quad.In", onComplete: () => s.destroy(),
        });
      });
      this.afterResolve(out, res.fallen.length ? 380 : 120);
    });
  }

  private afterResolve(out: ShotOutcome, delay: number): void {
    // Safety net: fish shots show even if a catch animation was skipped.
    this.time.delayedCall(delay + 700, () => { if (this.pendingBonus) { this.pendingBonus = 0; this.refreshHud(); } });
    this.time.delayedCall(delay, () => {
      this.syncSprites();
      this.applyScroll(true);
      this.placeLauncher(true);
      this.drawFieldBg();
      this.refreshHud();
      if (out.result.freed.length && out.state === "play") {
        this.mama.cheer();
        this.time.delayedCall(900, () => { if (this.run.state === "play") this.setMama("idle"); });
      }
      this.busy = false;
      if (out.state === "won") this.onWin(out.bonus);
      else if (out.state === "lost") this.onLose();
      else this.scheduleAuto();
    });
  }

  /** Makes the sprites match the board exactly (safety net after animations). */
  private syncSprites(): void {
    const want = new Set<string>();
    for (const { r, c, cell } of this.run.board.cells()) {
      const k = this.key(r, c);
      want.add(k);
      const s = this.sprites.get(k);
      if (!s) this.addBubble(r, c, cell);
      else if (cell.k === "c" && !cell.ice && s.getByName("ice")) {
        (s.getByName("ice") as Phaser.GameObjects.Image).destroy();
        (s.getByName("col") as Phaser.GameObjects.Image | null)?.setVisible(true);
      }
    }
    for (const [k, s] of this.sprites) if (!want.has(k)) { s.destroy(); this.sprites.delete(k); }
  }

  /** Fire going off: an orange ring, embers and a small shake. */
  private blast(x: number, y: number): void {
    sfx.play("boom");
    const ring = this.add.circle(x, y, UNIT * 0.9, 0xff8a1f, 0.55).setStrokeStyle(UNIT * 0.25, 0xffd84a, 0.9);
    this.field.add(ring);
    this.tweens.add({ targets: ring, scale: 3.4, alpha: 0, duration: 380, ease: "Quad.Out", onComplete: () => ring.destroy() });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const e = this.add.image(x, y, "spark").setScale(0.5).setTint(i % 2 ? 0xffd84a : 0xff6a1f);
      this.field.add(e);
      this.tweens.add({ targets: e, x: x + Math.cos(a) * UNIT * 3, y: y + Math.sin(a) * UNIT * 3, scale: 0.05, duration: 420, ease: "Quad.Out", onComplete: () => e.destroy() });
    }
    this.cameras.main.shake(140, 0.004);
  }

  /** A caught fish swims to the shots badge, then the shots count goes up. */
  private catchFish(x: number, y: number): void {
    const k = this.s / UNIT;
    const sx = this.field.x + x * k, sy = this.field.y + y * k;
    const fish = this.add.image(sx, sy, "fish").setDepth(20);
    fish.setScale((2 * this.s) / fish.height);
    const plus = this.add.text(sx, sy - this.s, `+${FISH_SHOTS} shots`, { fontFamily: FONT, fontSize: `${Math.round(this.s * 0.9)}px`, color: "#ffffff", fontStyle: "800" })
      .setOrigin(0.5).setStroke("#2e8a26", Math.max(3, this.s * 0.18)).setDepth(21);
    this.tweens.add({ targets: plus, y: sy - this.s * 3, alpha: 0, duration: 900, onComplete: () => plus.destroy() });
    // The HUD container sits at (0, 0), so the badge's position is its screen position.
    this.tweens.add({
      targets: fish, x: this.shotsBadge.x, y: this.shotsBadge.y, scale: fish.scale * 0.6, duration: 520, delay: 120, ease: "Sine.In",
      onComplete: () => {
        fish.destroy();
        sfx.play("catch");
        this.pendingBonus = Math.max(0, this.pendingBonus - FISH_SHOTS);
        this.refreshHud();
        this.tweens.add({ targets: this.shotsBadge, scale: 1.18, duration: 110, yoyo: true });
      },
    });
  }

  private burst(x: number, y: number, color: number): void {
    // 0–4 bubble colours, 5 rainbow (white), 6 fire.
    const tint = color >= 0 ? [0xe8453c, 0x43b649, 0x3a8ee6, 0xf5c330, 0x9b59d0, 0xffffff, 0xff8a1f][color] : 0xffffff;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = this.add.image(x, y, "spark").setScale(0.4).setTint(tint);
      this.field.add(sp);
      this.tweens.add({ targets: sp, x: x + Math.cos(a) * 40, y: y + Math.sin(a) * 40, scale: 0.05, duration: 260, onComplete: () => sp.destroy() });
    }
  }

  private popScore(x: number, y: number, n: number): void {
    const t = this.add.text(x, y, `+${n}`, { fontFamily: FONT, fontSize: "22px", color: "#ffffff", fontStyle: "800" }).setOrigin(0.5).setStroke("#1f5f99", 5);
    this.field.add(t);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  /** The freed puffling pops out, flaps down to Mama in an arc and snuggles in. */
  private freePuff(x: number, y: number): void {
    sfx.play("free");
    const h = 2.3 * UNIT;
    const p = new Puff(this, x, y, h).setMood("happy");
    this.field.add(p);
    p.flap(true);
    const k = p.scale;
    p.setScale(k * 0.5);
    this.tweens.add({ targets: p, scale: k, duration: 220, ease: "Back.Out" });
    const home = this.mama.homePoint;
    const tx = home.x + Phaser.Math.Between(-12, 12), ty = home.y + Phaser.Math.Between(-10, 10);
    const lift = 3 * UNIT;
    const dur = 650 + Math.min(500, Math.hypot(tx - x, ty - y) * 1.2);
    const fly = { t: 0 };
    this.tweens.add({
      targets: fly, t: 1, duration: dur, delay: 200, ease: "Sine.InOut",
      onUpdate: () => {
        const t = fly.t;
        // Up a little first, then down to Mama.
        p.setPosition(x + (tx - x) * t, y + (ty - y) * t - Math.sin(t * Math.PI) * lift);
        p.setAngle((tx < x ? -1 : 1) * 10 * Math.sin(t * Math.PI));
      },
      onComplete: () => {
        if (!this.mama.active) { p.destroy(); return; }
        this.mama.hug();
        this.tweens.add({ targets: p, scale: k * 0.4, alpha: 0, duration: 260, delay: 120, ease: "Quad.In", onComplete: () => p.destroy() });
      },
    });
  }

  // ---------------------------------------------------------------- tries, win, lose
  private startRound(): void {
    if (this.testDef) return; // editor test: no DareHop play time
    this.roundOpen = true;
  }

  /** The player's first input of this try: play time starts. */
  private firstInput(): void {
    if (this.started) return;
    this.started = true;
    this.signalPlay();
  }

  /**
   * The player can play (again): after the first input, a closed popup or Resume. Nothing is sent for editor tests,
   * before the first input, or while DareHop has paused the game.
   */
  private signalPlay(): void {
    if (this.roundOpen && this.started && this.run.state === "play") platform.gameplayStart();
  }

  private endRound(): void {
    if (!this.roundOpen) return;
    this.roundOpen = false;
    platform.gameplayStop();
  }

  private onWin(bonus: number): void {
    this.ended = true;
    this.currentS.setVisible(false);
    this.nextS.setVisible(false);
    this.endRound();
    this.mama.dance();
    sfx.play("win");
    if (bonus > 0) {
      const unused = bonus / SCORE.shotLeft;
      this.pendingBonus = 0;
      this.tweens.addCounter({
        from: unused, to: 0, duration: Math.min(720, Math.max(220, unused * 75)),
        onUpdate: (tween) => {
          const remaining = Math.ceil(tween.getValue() ?? 0);
          if (remaining === this.unscoredShots) return;
          this.unscoredShots = remaining;
          this.refreshHud();
        },
        onComplete: () => {
          this.unscoredShots = 0;
          this.refreshHud();
        },
      });
    }
    const stars = this.run.stars();
    if (this.testDef) {
      for (const [, s] of this.sprites) this.tweens.add({ targets: s, y: s.y + 16 * UNIT, alpha: 0, duration: 800, ease: "Quad.In" });
      this.time.delayedCall(900, () => this.openTestEnd());
      return;
    }
    const earned = store.win(this.levelId, stars, this.run.score);
    platform.event("level_win", { level: this.levelId, stars, score: this.run.score, shotsLeft: this.run.shotsLeft });
    if (bonus) this.popScore(LAUNCH_X * UNIT, (launchPoint(this.run.board).y - 3) * UNIT, bonus);
    // Remaining bubbles drop for show (no extra score).
    for (const [, s] of this.sprites) this.tweens.add({ targets: s, y: s.y + 16 * UNIT, alpha: 0, duration: 800, delay: Math.random() * 300, ease: "Quad.In" });
    this.time.delayedCall(900, () => this.openWin(stars, earned));
  }

  private onLose(): void {
    this.setMama("sad");
    sfx.play("lose");
    if (this.testDef) { this.time.delayedCall(500, () => this.openTestEnd()); return; }
    platform.gameplayStop();
    platform.event("level_lose", { level: this.levelId, score: this.run.score });
    this.time.delayedCall(500, () => this.openLose());
  }

  /** End of an editor test try: result, shots used, back to the editor or again. */
  private openTestEnd(): void {
    this.popup?.root.destroy();
    this.popupKind = "test";
    const u = popupUnit(this);
    const won = this.run.state === "won";
    const p = (this.popup = openPopup(this, won ? "Test: won" : "Test: out of shots", 8.4, 8.6));
    const lines = [
      `Score ${this.run.score.toLocaleString()}  ·  stars ${this.run.stars()}`,
      `Shots used ${this.run.shotsTaken} (fish gave ${this.run.bonusTaken})`,
      won ? "" : `${this.run.creaturesLeft} puffling${this.run.creaturesLeft === 1 ? "" : "s"} still trapped`,
    ].filter(Boolean);
    p.body.add(text(this, 0, -p.ph / 2 + u * 2.4, lines.join("\n"), u * 0.42, "#24324a", 700).setLineSpacing(u * 0.1));
    const edit = new Button(this, 0, u * 0.9, u * 5, u * 1.25, "Back to editor", () => this.scene.start("edit"), { color: UI.green, textSize: u * 0.46 });
    const again = new Button(this, 0, u * 2.5, u * 5, u * 1.1, "Play again", () => this.scene.restart({ def: this.testDef! }), { color: UI.blue, icon: "restart", textSize: u * 0.44 });
    p.body.add([edit, again]);
    if (!won) {
      const more = new Button(this, 0, -u * 0.5, u * 5, u * 1.0, `+${HELP.reviveShots} shots`, () => {
        this.run.revive();
        this.closePopup();
        this.setMama("idle");
        this.refreshHud();
      }, { color: UI.orange, icon: "plus", textSize: u * 0.42 });
      p.body.add(more);
    }
  }

  private openWin(stars: number, earned: number): void {
    this.popup?.root.destroy();
    this.winInfo = { stars, earned };
    this.popupKind = "win";
    const u = popupUnit(this);
    const p = (this.popup = openPopup(this, `Level ${this.levelId} done!`, 8.4, 9.4));
    for (let i = 0; i < 3; i++) {
      const st = this.add.image((i - 1) * u * 2.2, -p.ph / 2 + u * (i === 1 ? 2.1 : 2.5), i < stars ? "star" : "starEmpty").setDisplaySize(u * 1.9, u * 1.9);
      p.body.add(st);
      if (i < stars) { st.setScale(0); this.tweens.add({ targets: st, scale: (u * 1.9) / 128, delay: 200 + i * 220, duration: 260, ease: "Back.Out", onStart: () => sfx.play("coin") }); }
    }
    p.body.add(text(this, 0, -u * 0.45, this.run.score.toLocaleString(), u * 1.0));
    const unused = this.run.shotsLeft;
    const bonusLabel = `${unused} unused shot${unused === 1 ? "" : "s"} · +${(unused * SCORE.shotLeft).toLocaleString()} points`;
    p.body.add(text(this, 0, u * 0.23, bonusLabel, u * 0.35, "#24324a", 700));
    const coin = this.add.image(-u * 0.9, u * 0.9, "coin").setDisplaySize(u * 0.8, u * 0.8);
    p.body.add([coin, text(this, u * 0.4, u * 0.9, `+${earned}`, u * 0.7, "#c98a12", 800)]);
    const last = this.levelId >= LEVELS.length;
    const chapter = chapterOf(this.levelId).id;
    const next = new Button(this, 0, p.ph / 2 - u * 2.5, u * 5, u * 1.3, last ? "Levels" : "Next", () => {
      if (last) this.scene.start("levels", { chapter }); else void this.goOn(() => this.scene.restart({ level: this.levelId + 1 }));
    }, { color: UI.green, icon: last ? "list" : "next" });
    const replay = new Button(this, -u * 1.3, p.ph / 2 - u * 1.0, u * 2.2, u * 1.0, "", () => void this.goOn(() => this.scene.restart({ level: this.levelId })), { color: UI.blue, icon: "restart" });
    const levels = new Button(this, u * 1.3, p.ph / 2 - u * 1.0, u * 2.2, u * 1.0, "", () => this.scene.start("levels", { chapter }), { color: UI.blue, icon: "list" });
    p.body.add([next, replay, levels]);
    if (switches.autoplay) this.time.delayedCall(1400, () => { if (!last) this.scene.restart({ level: this.levelId + 1 }); });
  }

  /**
   * From a finished try to the next one (Next, play again, Try again): a natural pause, so DareHop may play a break
   * ad first. Goes on whatever the answer. Results and fails are saved before this.
   */
  private async goOn(then: () => void): Promise<void> {
    if (ads.busy) return;
    const run = this.run;
    if (ads.breakDue(run)) {
      await ads.levelBreak(run);
      if (this.run !== run || !this.scene.isActive()) return;
    }
    then();
  }

  /** "Watch ad: +5 shots" in the out-of-shots popup. */
  private async watchForShots(): Promise<void> {
    const run = this.run;
    const r = await ads.extraShots(run);
    if (!r || this.run !== run || !this.scene.isActive()) return;
    if (run.state === "play") this.playOn();
    else { this.loseNote = adMiss(r, "shots"); this.openLose(); }
  }

  /** "Watch ad: +5 shots", or greyed "Next ad in m:ss" while the wait between reward ads runs. */
  private adShotsButton(u: number, y: number): Button {
    const ready = `Watch ad: +${HELP.reviveShots} shots`;
    const b = new Button(this, 0, y, u * 6.6, u * 1.35, ready, () => void this.watchForShots(), { color: UI.orange, icon: "play", textSize: u * 0.5 });
    let waiting: boolean | null = null;
    const show = () => {
      const ms = ads.rewardWaitMs();
      b.setLabel(ms > 0 ? `Next ad in ${clock(ms)}` : ready);
      if ((ms > 0) !== waiting) { waiting = ms > 0; b.setDisabled(waiting); }
    };
    show();
    const timer = this.time.addEvent({ delay: 500, loop: true, callback: show });
    b.once("destroy", () => timer.remove());
    return b;
  }

  /** The try goes on after +5 shots (free, bought or from an ad). */
  private playOn(): void {
    this.loseNote = "";
    this.closePopup();
    this.setMama("idle");
    this.refreshHud();
    if (platform.paused) { this.openPause(); return; }
    this.signalPlay();
    this.scheduleAuto();
  }

  private openLose(): void {
    this.popup?.root.destroy();
    this.popupKind = "lose";
    const u = popupUnit(this);
    const fails = (store.p.fails[this.levelId] ?? 0) + 1; // this try counts once the player leaves it
    // The ad's +5 shots take the place of the Coin-priced +5 (never both ways for the same reward in one window).
    const ad = ads.shotsOffered(this.run);
    const dy = 0;
    const p = (this.popup = openPopup(this, "Out of shots!", 8.4, 10.4));
    const left = this.run.creaturesLeft;
    p.body.add(new Mama(this, 0, -p.ph / 2 + u * 3.35, u * 2.5).setMood("sad"));
    const line = text(this, 0, -p.ph / 2 + u * 4.0, this.loseNote || `${left} puffling${left === 1 ? "" : "s"} still trapped`, u * 0.5, "#24324a", 700);
    fitText(line, p.pw * 0.9);
    p.body.add(line);
    if (ad) p.body.add(this.adShotsButton(u, dy - u * 0.2));
    const price = this.run.revivePrice;
    const free = price === 0;
    const enough = store.coins >= price;
    const revive = ad ? null : new Button(this, 0, dy - u * 0.2, u * 6.6, u * 1.35, free ? `+${HELP.reviveShots} shots, free` : `+${HELP.reviveShots} shots, ${price}`, () => {
      if (!free && !store.spend(price)) {
        // Closing it shows this popup again with the new balance.
        openCoinsPopup(this, () => this.refreshHud(), { onClose: () => { if (this.popupKind === "lose") this.openLose(); } });
        return;
      }
      if (!free) store.save();
      this.run.revive();
      platform.event("revive", { level: this.levelId, price });
      this.playOn();
    }, { color: free || enough ? UI.green : UI.grey, icon: "plus", textSize: u * 0.5 });
    if (!revive) { /* the ad button stands there */ } else if (!free) {
      const coin = this.add.image(revive.x + (revive.label?.x ?? 0) + (revive.label?.width ?? 0) / 2 + u * 0.4, revive.y, "coin").setDisplaySize(u * 0.6, u * 0.6);
      p.body.add([revive, coin]);
      if (!enough) p.body.add(text(this, 0, dy + u * 0.75, `You have ${store.coins} coins: tap to get more`, u * 0.32, "#5b6475", 600));
    } else p.body.add(revive);
    const retry = new Button(this, 0, dy + u * 1.7, u * 5, u * 1.15, "Try again", () => {
      if (ads.busy) return;
      store.fail(this.levelId);
      this.endRound();
      void this.goOn(() => this.scene.restart({ level: this.levelId }));
    }, { color: UI.blue, icon: "restart", textSize: u * 0.48 });
    p.body.add(retry);
    if (fails >= HELP.skipAfterFails) {
      const skip = new Button(this, 0, dy + u * 3.15, u * 4.2, u * 0.95, "Skip level", () => {
        store.skip(this.levelId);
        platform.event("skip", { level: this.levelId });
        this.endRound();
        if (this.levelId < LEVELS.length) this.scene.restart({ level: this.levelId + 1 }); else this.scene.start("levels");
      }, { color: UI.orange, textSize: u * 0.42 });
      p.body.add(skip);
    } else {
      p.body.add(text(this, 0, dy + u * 3.15, `Skip opens after ${HELP.skipAfterFails} tries (${fails}/${HELP.skipAfterFails})`, u * 0.3, "#8a93a3", 600));
    }
    if (switches.autoplay) this.time.delayedCall(900, () => {
      if (this.run.revivePrice === 0 && this.run.revivesUsed < 3) { this.run.revive(); this.closePopup(); this.refreshHud(); this.scheduleAuto(); }
      else this.scene.restart({ level: this.levelId });
    });
  }

  openPause(): void {
    if (this.popupKind === "tip") this.closePopup();
    if (this.popup || this.ended) return;
    this.popupKind = "pause";
    platform.gameplayStop();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.hideAim();
    const u = popupUnit(this);
    const p = (this.popup = openPopup(this, "Paused", 7.4, 9, () => undefined));
    const resume = new Button(this, 0, -p.ph / 2 + u * 2.4, u * 5, u * 1.4, "Resume", () => this.resumeFromPause(), { color: UI.green, icon: "play" });
    const restart = new Button(this, 0, -p.ph / 2 + u * 4.1, u * 5, u * 1.15, "Restart", () => {
      if (this.testDef) { this.scene.restart({ def: this.testDef }); return; }
      store.fail(this.levelId);
      this.endRound();
      this.scene.restart({ level: this.levelId });
    }, { color: UI.blue, icon: "restart", textSize: u * 0.48 });
    const levels = this.testDef
      ? new Button(this, 0, -p.ph / 2 + u * 5.6, u * 5, u * 1.15, "Editor", () => this.scene.start("edit"), { color: UI.blue, icon: "list", textSize: u * 0.48 })
      : new Button(this, 0, -p.ph / 2 + u * 5.6, u * 5, u * 1.15, "Levels", () => { this.endRound(); this.scene.start("levels", { chapter: chapterOf(this.levelId).id }); }, { color: UI.blue, icon: "list", textSize: u * 0.48 });
    const snd = new Button(this, 0, -p.ph / 2 + u * 7.1, u * 5, u * 1.15, store.p.sound ? "Sound on" : "Sound off", () => {
      store.p.sound = !store.p.sound;
      sfx.enabled = store.p.sound;
      sfx.apply();
      store.save();
      snd.setLabel(store.p.sound ? "Sound on" : "Sound off");
    }, { color: UI.orange, icon: "soundOn", textSize: u * 0.48 });
    p.body.add([resume, restart, levels, snd]);
  }

  private resumeFromPause(): void {
    if (platform.paused) return; // DareHop still covers the game
    this.closePopup();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.signalPlay();
    this.scheduleAuto();
  }

  private closePopup(): void {
    this.popup?.root.destroy();
    this.popup = null;
    this.popupKind = null;
  }

  private showTip(tip: string): void {
    this.tipText = tip;
    this.popupKind = "tip";
    platform.gameplayStop();
    const u = popupUnit(this);
    const p = (this.popup = openPopup(this, this.run.def.name ?? `Level ${this.levelId}`, 8.4, 7));
    p.body.add(new Mama(this, -p.pw / 2 + u * 1.6, u * 0.65, u * 2.5));
    const t = text(this, u * 0.9, -u * 0.6, tip, u * 0.46, "#24324a", 600).setWordWrapWidth(p.pw - u * 4);
    p.body.add(t);
    const ok = new Button(this, 0, p.ph / 2 - u * 1.3, u * 4, u * 1.25, "OK", () => this.closeTip(), { color: UI.green });
    p.body.add(ok);
    if (switches.autoplay) this.time.delayedCall(700, () => { if (this.popupKind === "tip") this.closeTip(); });
  }

  private closeTip(): void {
    this.closePopup();
    this.signalPlay();
    this.scheduleAuto();
  }

  /** The Coins popup over a running try (the Hint button, not enough Coins): play waits until it is closed. */
  openCoins(): void {
    if (this.popup) return;
    this.popupKind = "coins";
    platform.gameplayStop();
    this.popup = openCoinsPopup(this, () => this.refreshHud(), { noAds: !!this.testDef, onClose: () => { this.closePopup(); this.signalPlay(); } });
  }

  // ---------------------------------------------------------------- help
  private useHint(): void {
    if (this.busy || this.popup || this.run.state !== "play") return;
    const price = this.run.hintPrice;
    if (price > 0 && !store.spend(price)) { this.openCoins(); return; }
    if (price > 0) store.save();
    this.run.hintsUsed++;
    platform.event("hint", { level: this.levelId, price });
    const m = bestMove(this.run);
    if (m.swap) this.animateSwap();
    this.hintPath = this.run.aim(m.angle);
    this.aimAngle = m.angle;
    this.drawAim(this.hintPath, true);
    this.refreshHud();
  }

  /** Rainbow boost: load the rainbow into the shell (the bubble there comes back after). */
  private useRainbow(): void {
    if (this.busy || this.popup || this.run.state !== "play") return;
    if (!this.run.useRainbow()) { sfx.play("click"); return; }
    sfx.play("rainbow");
    if (!this.testDef) platform.event("boost", { level: this.levelId, kind: "rainbow" });
    if (this.hintPath) this.hideAim();
    this.currentS.setScale(0);
    this.updateQueue();
    this.tweens.add({ targets: this.currentS, scale: BUBBLE_SCALE, duration: 220, ease: "Back.Out" });
    this.refreshHud();
  }

  /** Long-aim boost: the aim line shows the whole path for the next few shots. */
  private useLongAim(): void {
    if (this.busy || this.popup || this.run.state !== "play") return;
    if (!this.run.useLongAim()) { sfx.play("click"); return; }
    sfx.play("aim");
    if (!this.testDef) platform.event("boost", { level: this.levelId, kind: "aim", shots: BOOSTS.aim.shots });
    this.refreshHud();
  }

  // ---------------------------------------------------------------- autoplay
  private scheduleAuto(): void {
    if (!switches.autoplay || this.popup || this.run.state !== "play") return;
    this.autoTimer?.remove();
    this.autoTimer = this.time.delayedCall(350, () => {
      if (this.busy || this.popup || this.run.state !== "play") return;
      const m = bestMove(this.run);
      if (m.swap) this.animateSwap();
      this.drawAim(this.run.aim(m.angle), false);
      this.time.delayedCall(250, () => this.shoot(m.angle));
    });
  }

  // ---------------------------------------------------------------- console helpers
  forceWin(): void {
    if (this.ended) return;
    const previousScore = this.run.score;
    this.run.forceWin();
    const bonus = this.run.score - previousScore;
    this.unscoredShots = bonus / SCORE.shotLeft;
    this.syncSprites();
    this.refreshHud();
    this.onWin(bonus);
  }

  forceLose(): void {
    if (this.ended || this.run.state !== "play") return;
    this.run.forceLose();
    this.refreshHud();
    this.onLose();
  }

  setNext(color: number): void {
    this.run.current = color;
    this.updateQueue();
  }

  setShots(n: number): void {
    this.run.shotsLeft = n;
    this.refreshHud();
  }

  get seedUsed(): number { return this.seed; }
  /** The pause popup is open: only its Resume button lets play go on. */
  get waitsForPlayer(): boolean { return this.popupKind === "pause"; }
  /** For the test helper. */
  get pauseState() { return { popup: this.popupKind, clockPaused: this.time.paused }; }
}

