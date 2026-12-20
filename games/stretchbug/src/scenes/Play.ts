import Phaser from 'phaser';
import { FlowerFx } from '../game/flowerFx';
import { adBusy, breakAd, hintAdOffered, newVisit, rewardWaitMs, watchForHint, type Visit } from '../ads';
import { clock } from '../coin-ad-limit';
import { app } from '../app';
import { musicDip, musicDuck, resumeAudio, sfx, startMusic } from '../audio';
import { BugHead, HEAD_UNITS } from '../game/BugHead';
import { tester } from '../tester';
import { BoardView } from '../game/BoardView';
import { platform } from '../platform/darehop';
import {
  Dir, RunHelp, applySlide, applyUndo, dirFromDelta, freshState, parseLevel, slidePath, starsFor, starsReason, takeHint, GameState,
} from '../rules/engine';
import { LEVEL_COUNT, levelById, levelInPack, packOf } from '../rules/levels';
import { getProgress, onWin, saveProgress } from '../save';
import { PRICE, rewardFor, wallet } from '../coins';
import { coinPill, fmtCoins, openCoinShop, priceTag } from '../ui/coins-ui';
import { FONT, NAVY } from '../ui/theme';
import { addBg, burst, button, confettiRain, dim, label, slice } from '../ui/widgets';

export class Play extends Phaser.Scene {
  private state!: GameState;
  private board!: BoardView;
  private sliding = false;
  private buffered: Dir | null = null;
  private slideEndsAt = 0;
  private hudSwipes!: Phaser.GameObjects.Text;
  private hudHint!: Phaser.GameObjects.Text | null;
  private undoBtn!: ReturnType<typeof button>;
  private hintBtn!: ReturnType<typeof button>;
  private overlay?: Phaser.GameObjects.Container;
  private hud: Phaser.GameObjects.GameObject[] = [];
  private uiLocked = false;
  private dragStart: { x: number; y: number } | null = null;
  private onUi = false;
  private swipeTip?: Phaser.GameObjects.Text;
  private levelId = 1;
  /** Help used on this visit to the level; decides the stars. */
  private help: RunHelp = { tries: 1, undoUsed: false, hintUsed: false };
  /** Slides and ad hints of this visit; kept through a rotation, so it also tells whether an ad's level is still open. */
  private visit: Visit = newVisit();
  /** The Hint slot is the ad this visit ("Watch ad", in place of the Coin Hint). */
  private hintIsAd = false;
  private hintWaiting: boolean | null = null;
  /** The Coin Hint's price tag; none while the slot is the ad. */
  private hintTag: Phaser.GameObjects.Container | null = null;
  /** Builds the Hint slot again (Coin Hint or the ad), in the same place. */
  private buildHint: () => void = () => undefined;
  /** Level Complete's numbers once the level is won (kept in a snapshot so the card comes back after a rotation). */
  private lastWin: { stars: number; reward: number; prevBest: number } | null = null;
  private pauseOpen = false;

  /**
   * Keeps this level as it is while Play restarts (rotation) or while How to Play / Settings are open from Pause;
   * the next create() of the same level restores it instead of starting fresh.
   */
  snapshot(paused = this.pauseOpen) {
    app.resume = {
      levelId: this.levelId, state: this.state, help: { ...this.help }, visit: this.visit, hintStage: app.hintStage, paused, win: this.lastWin,
    };
  }

  constructor() { super('Play'); }

  create() {
    tester.applySpeed(this);
    resumeAudio();
    startMusic('play');
    this.levelId = app.levelId;
    app.hintStage = 0;
    this.uiLocked = false;
    this.sliding = false;
    this.buffered = null;
    this.overlay = undefined;
    this.pauseOpen = false;
    this.help = { tries: 1, undoUsed: false, hintUsed: false };
    this.visit = newVisit();
    this.hintIsAd = false;
    this.hintTag = null;
    this.hintWaiting = null;
    this.hintBtn = undefined as never;
    this.lastWin = null;
    if (this.shop) { this.shop = undefined; musicDuck(1); }   // turning the device closed the Coins popup
    const resume = app.resume && app.resume.levelId === this.levelId ? app.resume : null;
    app.resume = null;

    const land = this.scale.width >= this.scale.height;
    addBg(this, land);
    FlowerFx.ambient(this, 900);

    const def = levelById(this.levelId);
    this.state = freshState(parseLevel(def.rows));
    if (resume) {
      this.state = resume.state; this.help = resume.help; this.visit = resume.visit; app.hintStage = resume.hintStage; this.lastWin = resume.win;
    }
    this.board = new BoardView(this);
    const bb = boardBox(land);
    this.board.layout(bb.cx, bb.cy, bb.maxW, bb.maxH, this.state);

    const hudStart = this.children.list.length;
    const txt = (x: number, y: number, t: string, size: number) => this.add.text(x, y, t, {
      fontFamily: FONT, fontSize: `${size}px`, color: NAVY, fontStyle: '800',
    }).setOrigin(0.5);
    const pause = (x: number, y: number, s: number) => this.add.image(x, y, 'btn_pause').setDisplaySize(s, s)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => { this.onUi = true; })
      .on('pointerup', () => { this.onUi = false; if (!this.uiLocked) this.openPause(); });
    const act = (x: number, y: number, w: number, h: number, icon: string, text: string, fn: () => void) => {
      const b = button(this, { x, y, w, h, texture: 'btn_cream_normal', pressed: 'btn_cream_pressed', icon, text, textSize: Math.round(h * 0.22), onClick: fn });
      b.list.forEach((o) => o.on?.('pointerdown', () => { this.onUi = true; }));
      b.list.forEach((o) => o.on?.('pointerup', () => { this.onUi = false; }));
      return b;
    };
    let hintX: number; let hintY: number; let bw: number; let bh: number;
    if (land) {
      // Locked landscape design: info panel left, Undo/Restart/Hint column right, pause top-right.
      slice(this, 238, 612, 'hud_panel', 355, 341);
      txt(238, 526, `Pack ${packOf(this.levelId)}`, 54);
      this.add.image(238, 570, 'loading_track').setDisplaySize(250, 6).setAlpha(0.35);
      txt(238, 616, `Level ${levelInPack(this.levelId)}`, 60);
      this.add.image(238, 662, 'loading_track').setDisplaySize(250, 6).setAlpha(0.35);
      this.hudSwipes = txt(238, 708, 'Try 1', 50);
      pause(1827, 82, 118);
      coinPill(this, 196, 82, () => this.openShop(), 300, 100);
      bw = 207; bh = 190;
      this.undoBtn = act(1666, 343, bw, bh, 'icon_undo', 'Undo', () => this.doUndo());
      act(1666, 572, bw, bh, 'icon_restart', 'Restart', () => this.restartLevel());
      hintX = 1666; hintY = 797;
    } else {
      // Portrait: Pack/Level card top-left, Swipes pill, pause top-right, action row under the board.
      slice(this, 214, 127, 'hud_panel', 340, 166);
      txt(214, 92, `Pack ${packOf(this.levelId)}`, 40);
      txt(214, 152, `Level ${levelInPack(this.levelId)}`, 54);
      slice(this, 690, 122, 'hud_panel_wide', 380, 110);
      this.hudSwipes = txt(690, 118, 'Try 1', 46);
      pause(984, 122, 116);
      coinPill(this, 214, 268, () => this.openShop(), 300, 92);
      bw = 220; bh = 200;
      this.undoBtn = act(290, 1724, bw, bh, 'icon_undo', 'Undo', () => this.doUndo());
      act(540, 1724, bw, bh, 'icon_restart', 'Restart', () => this.restartLevel());
      hintX = 790; hintY = 1724;
    }
    // Coin price tags on Undo and Hint (they cost Coins since 1.2)
    priceTag(this, this.undoBtn.x + bw / 2 - 30, this.undoBtn.y - bh / 2 + 6, PRICE.undo);
    // The Hint slot: where DareHop shows ads, the first hint step of a visit is the ad ("Watch ad", greyed with
    // "Next ad in m:ss" while the wait between reward ads runs), in place of the Coin Hint; after it, the Coin Hint.
    this.buildHint = () => {
      const old = [this.hintBtn, this.hintTag].filter(Boolean) as Phaser.GameObjects.GameObject[];
      this.hud = this.hud.filter((o) => !old.includes(o));
      for (const o of old) o.destroy();
      this.hintTag = null;
      this.hintWaiting = null;
      this.hintIsAd = hintAdOffered(this.visit, this.testing);
      if (this.hintIsAd) this.hintBtn = act(hintX, hintY, bw, bh, 'icon_hint', 'Watch ad', () => void this.doHintAd());
      else {
        this.hintBtn = act(hintX, hintY, bw, bh, 'icon_hint', 'Hint', () => void this.doHint());
        this.hintTag = priceTag(this, hintX + bw / 2 - 30, hintY - bh / 2 + 6, PRICE.hint);
      }
      this.hud.push(...[this.hintBtn, this.hintTag].filter(Boolean) as Phaser.GameObjects.GameObject[]);
      this.showHintWait();
    };
    this.hud = [];
    this.buildHint();
    this.hud = this.children.list.slice(hudStart);
    this.time.addEvent({ delay: 500, loop: true, callback: () => this.showHintWait() });

    this.hudHint = null;

    if (this.levelId === 1 && !resume) {
      this.swipeTip = txt(bb.cx, land ? 1046 : 1585, 'Swipe to slide', 34).setStroke('#fff8e6', 8);
    }

    // Input
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.uiLocked || this.overlay || this.shop) return;
      // ignore if started on right-side buttons roughly
      this.dragStart = { x: p.x, y: p.y };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.onUi || this.uiLocked || this.overlay || this.shop || !this.dragStart) { this.dragStart = null; return; }
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;
      this.dragStart = null;
      if (Math.hypot(dx, dy) < 24) return;
      const dir = dirFromDelta(dx, dy);
      if (dir) void this.trySlide(dir);
    });

    this.testBar();

    if (resume) {
      // same level, carried on: bring back whatever was open (Level Complete, Stuck or Pause)
      this.refreshHud();
      if (resume.win) { this.uiLocked = true; platform.gameplay(false); void this.showWinCard(resume.win); }
      else if (this.state.stuck) void this.onStuck();
      else if (resume.paused) this.openPause();
      else if (!adBusy()) platform.gameplay(true);   // turned during a hint ad: play goes on after the ad
      return;
    }
    platform.levelStart();
    platform.gameplay(true);   // sent with the first move
    platform.event('level_start', { level: this.levelId });
    this.refreshHud();
    if (tester.autoplay) this.time.delayedCall(900, () => void this.testSolve());   // ?autoplay
  }

  onPlatformPause() {
    if (!this.scene.isActive()) return;
    // An ad or the Coins popup already stops play: no Pause menu on top, so closing them starts play exactly once
    if (!this.overlay && !this.shop && !adBusy()) this.openPause();
    platform.gameplay(false);
  }

  private onKey(e: KeyboardEvent) {
    if (adBusy()) return;
    if (tester.on && !this.shop) {   // tester keys work on the Level Complete card too
      if (e.key === '[') { this.testGo(-1); return; }
      if (e.key === ']') { this.testGo(1); return; }
      if (e.key === 'Enter' && !this.overlay) { void this.testSolve(); return; }
    }
    if (this.uiLocked || this.overlay || this.shop) return;
    const map: Record<string, Dir> = {
      ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R',
      w: 'U', s: 'D', a: 'L', d: 'R', W: 'U', S: 'D', A: 'L', D: 'R',
    };
    const dir = map[e.key];
    // a held key repeats keydown; one slide already goes as far as it can, so repeats would only bump (and shake)
    if (dir) { e.preventDefault(); if (!e.repeat) void this.trySlide(dir); }
    if (e.key === 'Escape') this.openPause();
  }

  // ---------------------------------------------------------------- tester mode (src/tester.ts)
  private testBar() {
    if (!tester.on) return;
    const land = this.scale.width >= this.scale.height;
    const W = this.scale.width;
    const y = land ? 52 : this.scale.height - 56;   // landscape: top centre; portrait: bottom edge
    const bar = this.add.container(W / 2, y).setDepth(15);
    bar.add(slice(this, 0, 0, 'hud_panel_wide', land ? 720 : 760, 92));
    bar.add(label(this, -300, 0, 'TEST', 34).setColor('#c0392b'));
    const b = (x: number, t: string, fn: () => void) => {
      const txt = label(this, x, 0, t, 34).setInteractive({ useHandCursor: true });
      txt.on('pointerdown', () => { this.onUi = true; });
      txt.on('pointerup', () => { this.onUi = false; sfx.click(); fn(); });
      bar.add(txt);
    };
    b(-140, '◀ Prev', () => this.testGo(-1));
    b(60, 'Solve', () => void this.testSolve());
    b(250, 'Next ▶', () => this.testGo(1));
  }

  private testGo(d: number) {
    const id = Math.min(LEVEL_COUNT, Math.max(1, this.levelId + d));
    if (id === this.levelId) return;
    this.closeOverlay();
    app.levelId = id;
    app.resume = null;
    this.scene.restart();
  }

  /** Console __sb.lose(): end the level as stuck (shows Stuck! and restarts, like a real stuck). */
  testLose() {
    if (this.uiLocked || this.state.won || this.overlay) return;
    void this.onStuck();
  }

  /** Play the level's solution from the start, like a full hint (free), ending in the normal win. */
  async testSolve() {
    if (this.uiLocked || this.sliding || this.state.won) return;
    if (this.overlay) return;
    this.restartLevel(true, false);
    this.uiLocked = true;
    for (const dir of levelById(this.levelId).solution) {
      const result = applySlide(this.state, dir);
      if (result.kind !== 'moved') break;
      for (let i = 0; i < result.path.length; i++) sfx.slide(i);
      await this.board.animateSlide(result.path, this.state, 60);
      this.refreshHud();
      if (result.won) { this.uiLocked = false; await this.onWon(); return; }
    }
    this.uiLocked = false;
  }

  private bumpTween?: Phaser.Tweens.Tween;
  /**
   * Blocked slide: a short nudge toward the pushed direction plus a few petals. The nudge always starts from and
   * returns to the board's rest position (0, 0); a relative nudge restarted mid-way (a held key or fast swipes)
   * used to leave the board a few px off each time, so it crept to the right.
   */
  private bump(dir: Dir) {
    sfx.bump();
    const root = this.board.root;
    this.bumpTween?.stop();
    root.setPosition(0, 0);
    const d = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }[dir];
    this.bumpTween = this.tweens.add({
      targets: root, x: d[0] * 7, y: d[1] * 7, yoyo: true, duration: 55, ease: 'Quad.easeOut',
      onComplete: () => root.setPosition(0, 0), onStop: () => root.setPosition(0, 0),
    });
    this.board.bumpFx(d[0], d[1]);
  }

  private refreshHud() {
    this.hudSwipes.setText(`Try ${this.help.tries}`);
    this.undoBtn.setEnabled(this.state.history.length > 0 && !this.state.won);
  }

  private async trySlide(dir: Dir) {
    if (this.uiLocked || this.state.won || this.state.stuck) return;
    platform.firstInput();
    if (this.sliding) {
      const remaining = this.slideEndsAt - performance.now();
      if (remaining <= 150 && remaining > 0) this.buffered = dir;
      return;
    }
    if (slidePath(this.state, dir).length === 0) {
      this.bump(dir);
      return;
    }
    const result = applySlide(this.state, dir);
    if (result.kind === 'bump') {
      this.bump(dir);
      return;
    }
    this.swipeTip?.destroy();
    this.swipeTip = undefined;
    this.sliding = true;
    this.visit.slides++;
    const ms = 80 * result.path.length;
    this.slideEndsAt = performance.now() + ms;
    for (let i = 0; i < result.path.length; i++) sfx.slide(i);
    await this.board.animateSlide(result.path, this.state, 80);
    this.sliding = false;
    this.refreshHud();

    if (result.won) {
      await this.onWon();
      return;
    }
    if (result.stuck) {
      await this.onStuck();
      return;
    }
    if (this.buffered) {
      const b = this.buffered;
      this.buffered = null;
      await this.trySlide(b);
    }
  }

  private doUndo() {
    if (this.sliding || this.uiLocked || this.overlay || this.shop) return;
    if (!this.state.history.length || this.state.won) return;
    if (!tester.on && !wallet.spend(PRICE.undo, 'undo')) { this.openShop(`Undo costs ${PRICE.undo} Coins.`); return; }
    void saveProgress();
    applyUndo(this.state);
    this.help.undoUsed = true;
    sfx.undo();
    this.board.refresh(this.state);
    this.refreshHud();
    platform.event('undo', { level: this.levelId });
  }

  /** `newTry`: the player starts over (Restart or stuck), which counts as another try; a hint replay does not. */
  private restartLevel(silent = false, newTry = !silent) {
    if ((this.sliding || this.uiLocked) && !silent) return;
    const def = levelById(this.levelId);
    this.state = freshState(parseLevel(def.rows));
    if (newTry) this.help.tries++;
    // app.hintStage is kept for the whole visit, so each further hint shows more of the solution (1/3, 2/3, 3/3)
    this.hudHint?.destroy();
    this.hudHint = null;
    const bb = boardBox(this.scale.width >= this.scale.height);
    this.board.layout(bb.cx, bb.cy, bb.maxW, bb.maxH, this.state);
    this.refreshHud();
    if (!silent) platform.event('level_restart', { level: this.levelId });
  }

  private async doHint() {
    if (this.sliding || this.uiLocked || this.overlay || this.shop) return;
    if (!tester.on && !wallet.spend(PRICE.hint, 'hint')) { this.openShop(`A Hint costs ${PRICE.hint} Coins.`); return; }
    void saveProgress();
    await this.playHint();
  }

  /** No ads in tester mode or with ?autoplay. */
  private get testing() { return tester.on || tester.autoplay; }
  private adLock = (on: boolean) => { this.input.enabled = !on; };

  /** "Watch ad" beside the Hint: one step per visit, only for an ad watched to the end; for the stars it is a Hint like a paid one. */
  private async doHintAd() {
    if (this.sliding || this.uiLocked || this.overlay || this.shop || this.state.won || this.state.stuck || adBusy()) return;
    const v = this.visit;
    this.buffered = null;
    platform.gameplay(false);
    const r = await watchForHint(v, this.levelId, () => this.visit === v, this.adLock);
    if (!r) return;
    // Turning the device as the ad ends rebuilds this level: wait for it, so the hint plays on the new board
    for (let i = 0; i < 40 && (app.resume || !this.scene.isActive()); i++) await new Promise((done) => setTimeout(done, 50));
    if (this.visit !== v) return;
    if (!r.hint) { platform.gameplay(true); this.adNote(r.note); return; }
    this.dropHintAd();
    await this.playHint();
  }

  /** After the ad hint: the Coin Hint takes the slot again. */
  private dropHintAd() {
    if (!this.hintIsAd) return;
    const visible = this.hintBtn.visible;
    this.buildHint();
    this.hintBtn.setVisible(visible);
    this.hintTag?.setVisible(visible);
  }

  /** The ad Hint counts down to the next reward ad: greyed "Next ad in m:ss", then "Watch ad". */
  private showHintWait() {
    if (!this.hintIsAd || !this.hintBtn?.active) return;
    const ms = rewardWaitMs();
    this.hintBtn.setText(ms > 0 ? `Next ad in ${clock(ms)}` : 'Watch ad');
    if ((ms > 0) !== this.hintWaiting) { this.hintWaiting = ms > 0; this.hintBtn.setEnabled(!this.hintWaiting); }
  }

  /** A short line under the board (landscape) or under the buttons (portrait). */
  private adNote(t: string) {
    this.swipeTip?.destroy();
    this.swipeTip = undefined;
    const land = this.scale.width >= this.scale.height;
    const n = label(this, land ? 961 : 540, land ? 1046 : 1872, t, 34).setStroke('#fff8e6', 8).setDepth(15);
    this.time.delayedCall(3500, () => n.destroy());
  }

  /** Shows the next hint step: replays 1/3, 2/3 or all of the solution from the start. */
  private async playHint() {
    const def = levelById(this.levelId);
    const stage = takeHint(this.help, app.hintStage);
    app.hintStage = stage;
    const n = Math.ceil((def.solution.length * stage) / 3);
    this.restartLevel(true, false);
    this.hudHint?.destroy();
    this.hudHint = this.add.text(this.scale.width / 2, this.scale.width >= this.scale.height ? 36 : 246, `Hint ${stage}/3`, {
      fontFamily: FONT, fontSize: '36px', color: NAVY, fontStyle: '800',
    }).setOrigin(0.5).setStroke('#fff8e6', 8);
    platform.event('hint_use', { level: this.levelId, stage });
    sfx.hint();
    this.uiLocked = true;
    platform.gameplay(false);
    platform.firstInput();   // a hint is play too: play time goes on after it
    for (let i = 0; i < n; i++) {
      const dir = def.solution[i];
      const result = applySlide(this.state, dir);
      if (result.kind !== 'moved') break;
      await this.board.animateSlide(result.path, this.state, 80);
      this.refreshHud();
      if (result.won) { this.uiLocked = false; await this.onWon(); return; }
      if (result.stuck) { this.uiLocked = false; await this.onStuck(); return; }
    }
    this.uiLocked = false;
    if (!this.overlay && !this.shop) platform.gameplay(true);   // the Pause menu may have opened meanwhile
  }

  private openPause() {
    musicDuck(0.4);
    if (this.overlay) return;
    this.pauseOpen = true;
    platform.gameplay(false);
    this.setHud(false);
    const c = this.add.container(0, 0);
    this.overlay = c;
    c.add(dim(this));
    c.add(slice(this, this.scale.width / 2, this.scale.height / 2 + 30, 'popup_frame', 640, 700));
    c.add(slice(this, this.scale.width / 2, this.scale.height / 2 - 300, 'hud_panel_wide', 340, 104));
    c.add(label(this, this.scale.width / 2, this.scale.height / 2 - 304, 'Paused', 54));
    const mk = (y: number, text: string, icon: string, fn: () => void) => {
      const b = button(this, {
        x: this.scale.width / 2, y, w: 460, h: 100,
        texture: text === 'Resume' ? 'btn_pill_lime_normal' : 'btn_pill_cream_normal', pressed: text === 'Resume' ? 'btn_pill_lime_pressed' : 'btn_pill_cream_pressed',
        icon, text, textSize: 42, onClick: fn,
      });
      c.add(b);
    };
    mk(this.scale.height / 2 - 170, 'Resume', 'icon_play', () => { this.closeOverlay(); platform.gameplay(true); });
    mk(this.scale.height / 2 - 55, 'Restart', 'icon_restart', () => { this.closeOverlay(); this.restartLevel(); platform.gameplay(true); });
    mk(this.scale.height / 2 + 60, 'How to Play', 'icon_book', () => { this.closeOverlay(); this.snapshot(true); this.scene.start('HowTo', { from: 'Play' }); });
    mk(this.scale.height / 2 + 175, 'Settings', 'icon_gear', () => { this.closeOverlay(); this.snapshot(true); this.scene.start('Settings', { from: 'Play' }); });
    mk(this.scale.height / 2 + 290, 'Home', 'icon_home', () => {
      platform.gameplay(false);
      this.closeOverlay();
      this.scene.start('Home');
    });
  }

  private setHud(visible: boolean) {
    for (const o of this.hud) (o as Phaser.GameObjects.Image).setVisible(visible);
  }

  private stopRain?: () => void;

  private closeOverlay() {
    musicDuck(1);
    this.pauseOpen = false;
    this.stopRain?.(); this.stopRain = undefined;
    this.overlay?.destroy(true);
    this.overlay = undefined;
    this.setHud(true);
  }

  /** Stuck (1.3.4, owner): no Undo/Restart choice. The head shakes, "Stuck!" pops over the board, and the level
   *  starts again on its own as a new try. Undo is still on the HUD during play, before the bug is boxed in. */
  private async onStuck() {
    if (this.pauseOpen) this.closeOverlay();   // paused in the middle of the slide that got the bug stuck
    this.uiLocked = true;
    platform.gameplay(false);
    platform.event('level_stuck', { level: this.levelId });
    sfx.stuck();
    musicDip(0.3, 1600);
    this.undoBtn.setEnabled(false);   // nothing to choose while stuck: the level starts again
    const bb = boardBox(this.scale.width >= this.scale.height);
    const head = this.board.headSprite;
    head.sad();
    const a0 = head.angle;
    this.tweens.add({ targets: head, angle: { from: a0 - 10, to: a0 + 10 }, yoyo: true, repeat: 2, duration: 90, onComplete: () => head.setAngle(a0) });
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.board.bumpFx(dx, dy);
    const c = this.add.container(bb.cx, bb.cy).setDepth(30).setScale(0);
    this.overlay = c;                      // blocks Pause and the other buttons while it shows
    const bw = Math.min(520, Math.max(340, levelById(this.levelId).rows[0].length * this.board.cellSize * 0.8));   // fits small boards too
    c.add(slice(this, 0, 0, 'stuck_banner', bw, bw * 0.29));
    c.add(label(this, 0, -6, 'Stuck!', Math.round(bw * 0.142), '#ffffff').setStroke('#7a1f1f', 10));
    this.tweens.add({ targets: c, scale: 1, duration: 260, ease: 'Back.easeOut' });
    await new Promise<void>((done) => this.time.delayedCall(1300, () => done()));
    if (!this.scene.isActive()) return;
    await new Promise<void>((done) => {
      this.tweens.add({ targets: c, alpha: 0, scale: 0.85, duration: 220 });
      this.tweens.add({ targets: this.board.root, alpha: 0, duration: 240, onComplete: () => done() });
    });
    if (!this.scene.isActive()) return;
    c.destroy();
    this.overlay = undefined;
    this.uiLocked = false;
    this.restartLevel(true, true);
    this.board.root.setAlpha(0);
    this.tweens.add({ targets: this.board.root, alpha: 1, duration: 260 });
    this.tweens.add({ targets: this.hudSwipes, scale: { from: 1.35, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    platform.gameplay(true);
    platform.event('level_restart', { level: this.levelId, from: 'stuck' });
  }

  /** The Coins popup over the game; play is paused while it is open. */
  private openShop(reason?: string) {
    if (this.shop) return;
    const wasPlaying = !this.overlay && !this.uiLocked;
    if (wasPlaying) platform.gameplay(false);
    this.shop = openCoinShop(this, {
      reason, onClose: () => {
        this.shop = undefined;
        if (wasPlaying && !this.overlay) platform.gameplay(true);
      },
    });
  }
  private shop?: Phaser.GameObjects.Container;

  private async onWon() {
    if (this.pauseOpen) this.closeOverlay();   // paused in the middle of the last slide
    this.uiLocked = true;
    platform.gameplay(false);
    const stars = starsFor(this.help);
    const prevBest = getProgress().complete[String(this.levelId)] ?? 0;
    const reward = rewardFor(prevBest, stars);
    this.lastWin = { stars, reward, prevBest };
    wallet.earn(reward);   // goes to DareHop with the save onWin makes
    sfx.win();
    musicDip(0.3, 1800);
    platform.event('level_clear', { level: this.levelId, stars, swipes: this.state.swipes, tries: this.help.tries, undo: this.help.undoUsed, hint: this.help.hintUsed });
    await onWin(this.levelId, stars, LEVEL_COUNT);

    // 1) celebrate ON the full board: ripple/sheen from the head, sparkles on the path, bug hops
    const land = this.scale.width >= this.scale.height;
    const rootPt = (x: number, y: number) => ({ x: this.board.root.x + x * this.board.root.scaleX, y: this.board.root.y + y * this.board.root.scaleY });
    const hp = rootPt(this.board.headSprite.x, this.board.headSprite.y - this.board.cellSize * 0.2);
    const ripple = this.board.celebrate(this.state);
    this.time.delayedCall(280, () => burst(this, hp.x, hp.y, 34, { speed: 950, up: 420, depth: 40 }));
    const c0 = this.board.center; const half = (this.state.board.w * this.board.cellSize) / 2; const halfH = (this.state.board.h * this.board.cellSize) / 2;
    this.time.delayedCall(520, () => {
      const l = rootPt(c0.x - half, c0.y - halfH); const r = rootPt(c0.x + half, c0.y - halfH);
      burst(this, l.x, l.y, 16, { speed: 800, up: 300, depth: 40, angle: -Math.PI * 0.7, spread: 1.0 });
      burst(this, r.x, r.y, 16, { speed: 800, up: 300, depth: 40, angle: -Math.PI * 0.3, spread: 1.0 });
    });
    await ripple;
    await wait(this, 250);
    await this.showWinCard(this.lastWin);
    if (tester.autoplay && this.levelId < LEVEL_COUNT) this.time.delayedCall(2200, () => this.testGo(1));   // ?autoplay: on to the next level
  }

  /** 2) Level Complete: the board slides aside (stays visible), the card comes in beside it; also after a rotation. */
  private async showWinCard(win: { stars: number; reward: number; prevBest: number }) {
    const { stars, reward, prevBest } = win;
    const land = this.scale.width >= this.scale.height;
    const c0 = this.board.center;
    this.setHud(false);
    const target = land ? { x: 500, y: 560, s: Math.min(0.78, 760 / (this.state.board.h * this.board.cellSize)) }
      : { x: 540, y: 560, s: Math.min(0.72, 760 / (this.state.board.w * this.board.cellSize), 640 / (this.state.board.h * this.board.cellSize)) };
    this.tweens.add({ targets: this.board.root, x: target.x - c0.x * target.s, y: target.y - c0.y * target.s, scale: target.s, duration: 420, ease: 'Cubic.easeInOut' });
    const W = land ? 1360 : 540; const H = land ? 540 : 1400;
    const c = this.add.container(0, 0).setDepth(20);
    this.overlay = c;
    const dm = dim(this).setAlpha(0).setDepth(5); // scene-level so the board (depth 6) stays bright above it
    this.tweens.add({ targets: dm, alpha: 0.55, duration: 300 });
    this.children.bringToTop(this.board.root); this.board.root.setDepth(6);
    this.stopRain = confettiRain(this, 8);
    const card = this.add.container(W, H + 40).setAlpha(0).setScale(0.85);
    c.add(card);
    this.tweens.add({ targets: card, y: H, alpha: 1, scale: 1, duration: 360, ease: 'Back.easeOut' });
    card.add(slice(this, 0, 20, 'popup_frame', 720, 640));
    card.add(slice(this, 0, -270, 'hud_panel_wide', 560, 116));
    card.add(label(this, 0, -274, 'Level Complete!', 54));
    const why = starsReason(this.help);
    card.add(label(this, 0, -165, `Pack ${packOf(this.levelId)} · Level ${levelInPack(this.levelId)} · ${why ?? `Try ${this.help.tries}`}`, 38));
    // Coins: the reward, or why there is none (a replay pays only when it beats the best)
    if (reward > 0) {
      const ci = this.add.image(-60, 52, 'icon_coin'); ci.setScale(56 / Math.max(ci.width, ci.height));
      card.add(ci);
      card.add(label(this, -22, 48, `+${fmtCoins(reward)}`, 46).setOrigin(0, 0.5).setColor('#2f7d12'));
      this.time.delayedCall(1250, () => sfx.coin());
    } else {
      card.add(label(this, 0, 50, prevBest >= stars ? `Best kept: ${prevBest} star${prevBest > 1 ? 's' : ''}` : '', 32));
    }
    for (let s = 0; s < 3; s++) {
      const sx = (s - 1) * 150; const sy = -50 - (s === 1 ? 24 : 0);
      const st = this.add.image(sx, sy, s < stars ? 'icon_star' : 'icon_star_empty');
      const sc = (s === 1 ? 150 : 124) / Math.max(st.width, st.height);
      st.setScale(0).setAngle(-120);
      card.add(st);
      this.tweens.add({
        targets: st, scale: sc, angle: 0, duration: 420, delay: 380 + 230 * s, ease: 'Back.easeOut',
        onStart: () => { if (s < stars) sfx.slide(s * 3); },
        onComplete: () => {
          if (s >= stars) return;
          burst(this, W + sx, H + sy, 12, { speed: 520, up: 200, depth: 30, size: 34 });
          this.tweens.add({ targets: st, scale: sc * 1.08, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
        },
      });
    }
    // twinkles around the stars while the popup is up
    const tw = this.time.addEvent({
      delay: 260, loop: true, callback: () => {
        if (!this.overlay) { tw.remove(); return; }
        const sp = this.add.image(W + (Math.random() - 0.5) * 520, H - 60 + (Math.random() - 0.5) * 170, Math.random() < 0.6 ? 'sparkle' : 'star_small').setDepth(30).setScale(0);
        c.add(sp);
        this.tweens.add({ targets: sp, scale: 34 / Math.max(sp.width, sp.height), angle: 120, yoyo: true, duration: 380, onComplete: () => sp.destroy() });
      },
    });
    // the bug on its green block, happy, hopping (the head is the animated SVG head, like on the board)
    const mascot = this.add.container(360, -40);   // peeks over the card's right edge, clear of the buttons
    mascot.add(this.add.image(0, 0, 'current_block').setDisplaySize(172, 172));
    const happyHead = new BugHead(this, 0, 0);
    happyHead.setScale(172 / HEAD_UNITS).happy(Infinity);
    mascot.add(happyHead);
    card.add(mascot);
    this.tweens.add({ targets: mascot, y: -62, angle: 6, yoyo: true, repeat: -1, duration: 420, ease: 'Sine.easeInOut' });
    this.time.addEvent({ delay: 1800, loop: true, callback: () => { if (happyHead.active) happyHead.happy(Infinity); } });
    const nextId = this.levelId < LEVEL_COUNT ? this.levelId + 1 : null;
    const b1 = button(this, {
      x: 0, y: 140, w: 440, h: 116,
      texture: 'btn_pill_lime_normal', pressed: 'btn_pill_lime_pressed',
      icon: 'icon_next', text: nextId ? 'Next' : 'Level Select', textSize: 46,
      onClick: () => {
        if (nextId) void this.playAfterBreak(nextId);
        else if (!adBusy()) { this.closeOverlay(); this.scene.start('LevelSelect'); }
      },
    });
    const b2 = button(this, {
      x: -140, y: 262, w: 250, h: 92,
      texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed',
      icon: 'icon_restart', text: 'Retry', textSize: 34,
      onClick: () => void this.playAfterBreak(this.levelId),
    });
    const b3 = button(this, {
      x: 140, y: 262, w: 250, h: 92,
      texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed',
      icon: 'icon_home', text: 'Home', textSize: 34,
      onClick: () => { this.closeOverlay(); this.scene.start('Home'); },
    });
    card.add(b1); card.add(b2); card.add(b3);
  }

  /** Next or Retry on Level Complete: DareHop may play a break ad first; the level starts whatever the answer. */
  private async playAfterBreak(id: number) {
    const v = this.visit;
    if (!(await breakAd(v, this.levelId, this.testing, this.adLock)) || this.visit !== v) return;
    this.closeOverlay();
    app.resume = null;
    app.levelId = id;
    this.scene.start('Play');
  }
}

function wait(scene: Phaser.Scene, ms: number) {
  return new Promise<void>((resolve) => scene.time.delayedCall(ms, () => resolve()));
}

/** Board area per orientation, matched to the locked designs (landscape grid centred at 961,521). */
function boardBox(land: boolean) {
  return land ? { cx: 961, cy: 521, maxW: 1060, maxH: 800 } : { cx: 540, cy: 905, maxW: 960, maxH: 1080 };
}
