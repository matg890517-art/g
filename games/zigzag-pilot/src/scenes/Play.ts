/**
 * In-level: Classic, Practice and Endless runs (designs 05–12). Three cameras: background,
 * world (follows the ship, zoomed out in portrait) and UI. Popups: Pause, Crash, Level Complete,
 * Practice Complete, Endless result, Settings, How to Play.
 */
import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { LEVEL_COUNT } from '../engine/constants';
import { RunController } from '../engine/controller';
import { type Builder, makeEndless } from '../engine/gen';
import { PlayInput } from '../engine/input';
import { type Outcome, settleRun } from '../engine/outcome';
import { canAdRevive, collectBonus, payRevive, reviveCost } from '../engine/rules';
import { BOOST_S, REVERSE_S, STEEP_S, effectLen } from '../engine/constants';
type Timed = 'reverse' | 'boost' | 'steep';
import { type Mode, Run, type RunEvent } from '../engine/run';
import { GridWorld, type Ring, type RingKind, type World } from '../engine/world';
import { LEVELS } from '../levels';
import { platform } from '../platform';
import { PX } from '../render/textures';
import { WorldView } from '../render/worldview';
import { CONFETTI, shipFrame } from '../render/frames';
import { NOZZLE, ShipTurn } from '../render/shipturn';
import { SpriteTrail } from '../render/trail';
import SOLID from '../render/solid.json';
import { ATLAS, button, coinPill, darkPill, hslice, iconButton, img, textW, txt } from '../ui/kit';
import { howToPopup, popup, settingsPopup } from '../ui/popups';
import { coinsPopup } from '../ui/coins';
import { test } from '../testtools';
import { type Frame, frameOf } from './common';

type C = Phaser.GameObjects.Container;
/** A wide button on a result popup, with an optional price (coin + amount) or badge on its corner. */
interface MainButton { color: string; label: string; icon?: string; onClick: () => void; disabled?: boolean; price?: number; badge?: string }
/** Ship display scale: hull 180 px after the 0.5 build → 1.5 tiles (same size as 1.0.0). */
// 1.0.2: 1.1 tiles wide (was 1.5): the owner found the pilot too big. Hit size is unchanged.
const SHIP_SCALE = (1.1 * PX) / 180;
/** Nozzle x offset from the frame centre, source px (manifest). */
type PopupKind = 'pause' | 'crash' | 'complete' | 'practiceDone' | 'endless' | 'settings' | 'howto' | 'coins';

export class PlayScene extends Phaser.Scene {
  private mode: Mode = 'classic';
  private level = 1;
  private world!: World;
  private run!: Run;
  private ctl!: RunController;
  private input2 = new PlayInput();
  private view!: WorldView;
  private bgLayer!: C; private worldLayer!: C; private uiLayer!: C;
  private worldCam!: Phaser.Cameras.Scene2D.Camera;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private bg: Phaser.GameObjects.Image | null = null;
  private actors!: C;
  private ship!: Phaser.GameObjects.Image;
  /** 1.0.3 smooth turning: the drawn angle follows the flight angle on a spring (render/shipturn). */
  private turn = new ShipTurn();
  /** Respawn pop-in multiplier on the ship's scale (tweened 0 → 1). */
  private shipPop = { v: 1 };
  private glow!: Phaser.GameObjects.Image;
  private trailPts: { x: number; y: number }[] = [];
  private trailFx!: SpriteTrail;
  private par: { far: Phaser.GameObjects.Image; stars: Phaser.GameObjects.TileSprite; layers: { ts: Phaser.GameObjects.TileSprite; k: number }[] } | null = null;
  private slowFor = 0;
  /** Flat background instead of the parallax stack (slow device, or ?bg=flat on localhost). */
  /** Plain background: ?bg=flat, or a slow device fell back to it. */
  static slow = false;
  static get flatBg() { return test.flatBg || PlayScene.slow; }
  private flag: Phaser.GameObjects.Sprite | null = null;
  private hint: Phaser.GameObjects.Text | null = null;
  private hud: C | null = null;
  private hudRefs: { pct?: Phaser.GameObjects.Text; fill?: Phaser.GameObjects.NineSlice; fillW?: number; fillH?: number; fillPad?: number; dist?: Phaser.GameObjects.Text; best?: Phaser.GameObjects.Text; attempts?: Phaser.GameObjects.Text; attIcon?: Phaser.GameObjects.Image; attBox?: { x: number; y: number; w: number; h: number }; coin?: ReturnType<typeof coinPill> } = {};
  private popupLayer: C | null = null;
  private popupStack: { kind: PopupKind; data?: Outcome }[] = [];
  private camY = 0;
  private crashedAt = 0;
  /** 1.4: ms this scene has run; unlike time.now it stands still during DareHop's pause. */
  private clock = 0;
  private ended = false;
  private outcome: Outcome | null = null;
  private keyDown = (e: KeyboardEvent) => this.onKey(e, true);
  private keyUp = (e: KeyboardEvent) => this.onKey(e, false);
  private relayout = () => this.layout();
  private note = '';
  /** 1.3: the small line of the open crash popup; says why a watched ad gave no revive. */
  private crashLine: Phaser.GameObjects.Text | null = null;
  /** 1.3: the scene takes no taps while an ad is asked for or playing. */
  private adLock = (on: boolean) => { this.input.enabled = !on; };
  /** The running Play scene, for DareHop pause / resume. */
  static current: PlayScene | null = null;

  constructor() { super('play'); }

  init(data: { mode: Mode; level?: number; note?: string }) {
    this.mode = data.mode;
    this.note = data.note ?? '';
    this.level = data.level ?? 1;
    this.input2 = new PlayInput();
    this.trailPts = [];
    this.popupStack = [];
    this.ended = false;
    this.outcome = null;
    this.flag = null;
    this.hint = null;
    this.hud = null;
    this.popupLayer = null;
    this.crashedAt = 0;
    this.camLead = 0;
  }

  create() {
    audio.setTrack(this.mode === 'endless' ? 'endless' : this.level > 36 ? 'hard' : 'classic'); // 1.1: the owner's tracks
    // The scene object outlives a restart: start with no wreck.
    this.wreck = []; this.wrecked = false; this.shipPop.v = 1;
    this.world = this.mode === 'endless' ? makeEndless((Math.random() * 1e9) | 0) : new GridWorld(LEVELS[this.level - 1]);
    this.run = new Run(this.mode, this.world, this.level);
    this.run.autoLaunch = true; // 1.0.7: 3-2-1 countdown, then the run launches itself
    // 1.2: DareHop's balance came back (a save, a Coin package) → the HUD coin pill.
    const onCoins = (c: number) => this.hudRefs.coin?.set(c);
    this.game.events.on('coins', onCoins);
    this.events.once('shutdown', () => this.game.events.off('coins', onCoins));
    this.countT = -1; this.countN = 0; this.readyAt = this.clock + 600;
    this.ctl = new RunController(this.run, this.input2);
    this.bgLayer = this.add.container(0, 0);
    this.worldLayer = this.add.container(0, 0);
    this.uiLayer = this.add.container(0, 0);
    this.worldCam = this.cameras.add(0, 0, 10, 10, false, 'world');
    this.uiCam = this.cameras.add(0, 0, 10, 10, false, 'ui');
    this.cameras.main.ignore([this.worldLayer, this.uiLayer]);
    this.worldCam.ignore([this.bgLayer, this.uiLayer]);
    this.uiCam.ignore([this.bgLayer, this.worldLayer]);
    const tiles = this.add.container(0, 0);
    this.actors = this.add.container(0, 0);
    this.worldLayer.add([tiles, this.actors]);
    this.view = new WorldView(this, this.world, tiles);
    if (this.mode === 'classic') this.view.setPaidCoins(app.save.levels[this.level - 1]?.bonus ?? []); // 1.1
    const trailLayer = this.add.container(0, 0);
    this.trailFx = new SpriteTrail(this, trailLayer, 0.7, 50);
    this.glow = this.add.image(0, 0, ATLAS, 'trail_head').setBlendMode(Phaser.BlendModes.ADD).setScale(1.2).setAlpha(0.7);
    // 1.0.3: the ship is the level (slide) frame turned smoothly to the flight angle, so a change
    // of direction swings and flexes instead of snapping between the hold / dive frames.
    this.ship = this.add.image(0, 0, ATLAS, shipFrame(app.save.equipped, 'slide')).setScale(SHIP_SCALE);
    this.actors.add([trailLayer, this.glow, this.ship]);
    this.camY = this.view.py(this.run.ship.y);
    this.layout();
    // 1.0.5: the ship comes out of the start portal: hidden, then the portal pulses and the ship
    // pops out with a small flash (Practice respawns keep their own pop).
    this.shipPop.v = 0.01;
    this.placeShipSprite();
    this.time.delayedCall(260, () => this.appearFx());
    // Input: the one play input; presses on UI buttons are not play presses.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.input2.pointerDown(p.id, over.length > 0));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.input2.pointerUp(p.id));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.input2.pointerUp(p.id));
    this.input.on('gameout', () => this.input2.reset());
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    const onBlur = () => this.input2.reset();
    window.addEventListener('blur', onBlur);
    this.game.events.on('relayout', this.relayout);
    PlayScene.current = this;
    if (audio.paused) this.ctl.platformPause();
    this.events.once('shutdown', () => {
      if (PlayScene.current === this) PlayScene.current = null;
      window.removeEventListener('keydown', this.keyDown);
      window.removeEventListener('keyup', this.keyUp);
      window.removeEventListener('blur', onBlur);
      this.game.events.off('relayout', this.relayout);
      this.view.destroy();
      platform.setPlaying(false);
    });
    this.updateHint();
    if (this.note) this.time.delayedCall(150, () => this.toast(this.note));
  }

  /** Still this scene, also while DareHop's pause holds it (an ad's answer can come before its resume). */
  private get here() { return this.sys.isActive() || this.sys.isPaused(); }

  // ---------------- input ----------------
  private onKey(e: KeyboardEvent, down: boolean) {
    if (PlayInput.KEYS.includes(e.code)) e.preventDefault();
    if (e.repeat || (down && platform.paused)) return;
    if (down && (e.code === 'Escape' || e.code === 'KeyP')) {
      if (this.popupStack.length === 0) this.openPause();
      else if (this.top() === 'pause') this.doResume();
      return;
    }
    if (down) this.input2.keyDown(e.code); else this.input2.keyUp(e.code);
  }

  /** DareHop pause: freeze the run and open Pause (or hold the wait-to-start). */
  platformPause() {
    if (this.ctl.platformPause() && !this.popupStack.length) this.showPopup('pause');
  }
  platformResume() { this.ctl.platformResume(); }

  // ---------------- layout ----------------
  private layout() {
    const f = frameOf(this);
    const zoom = f.L ? 1 : 0.85;
    this.cameras.main.setSize(f.W, f.H);
    this.worldCam.setSize(f.W, f.H).setZoom(zoom);
    this.uiCam.setSize(f.W, f.H);
    // Background.
    this.bgLayer.removeAll(true);
    this.buildBg(f);
    this.buildHud(f);
    this.testBar(f);
    // Rebuild open popups for the new orientation.
    const stack = [...this.popupStack];
    this.popupLayer?.destroy();
    this.popupLayer = null;
    this.popupStack = [];
    for (const p of stack) this.showPopup(p.kind, p.data, true);
    this.updateHint();
  }

  /**
   * Background (1.0.5, own art): space_far, then the stars, nebula and dust tiles at their own speeds, or the
   * flat bg_full image on slow devices.
   */
  private buildBg(f: Frame) {
    this.bgLayer.removeAll(true);
    this.par = null;
    this.bg = null;
    const o = f.L ? 'L' : 'P';
    if (PlayScene.flatBg) {
      this.bg = this.add.image(f.W / 2, f.H / 2, f.L ? 'bg-landscape' : 'bg-portrait');
      this.bg.setScale(Math.max(f.W / this.bg.width, f.H / this.bg.height));
      this.bgLayer.add(this.bg);
      return;
    }
    // 1.0.5: own space art. Far layer static; stars, nebula and neon dust are seamless tiles that
    // scroll at different speeds for depth.
    const far = this.add.image(f.W / 2, f.H / 2, `space_far_${o}`);
    far.setScale(Math.max(f.W / far.width, f.H / far.height));
    const tile = (key: string, k: number, alpha: number, scale: number, add = false) => {
      const ts = this.add.tileSprite(f.W / 2, f.H / 2, f.W, f.H, key).setAlpha(alpha).setTileScale(scale);
      if (add) ts.setBlendMode(Phaser.BlendModes.ADD);
      return { ts, k };
    };
    const stars = tile('space_stars', 0.06, 1, 1);
    const layers = [tile('space_nebula', 0.14, 0.9, f.H / 1024), tile('space_stars', 0.28, 0.7, 1.6), tile('space_dust', 0.5, 0.55, 1.4, true)];
    this.bgLayer.add([far, stars.ts, ...layers.map((l) => l.ts)]);
    this.par = { far, stars: stars.ts, layers };
  }

  private buildHud(f: Frame) {
    this.hud?.destroy();
    this.hud = this.add.container(0, 0);
    this.uiLayer.add(this.hud);
    if (this.popupLayer) this.uiLayer.bringToTop(this.popupLayer);
    const top = this.add.container(f.ox, 0), bottom = this.add.container(f.ox, f.H - f.bh);
    this.hud.add([top, bottom]);
    const L = f.L;
    const r = this.hudRefs = {} as PlayScene['hudRefs'];
    // Logo and separator.
    img(this, top, L ? 232 : 150, L ? 70 : 62, 'logo_hud', L ? 384 : 262);
    if (L) img(this, top, 476, 70, 'ui_separator_v', undefined, 76); else img(this, top, 306, 65, 'ui_separator_v', undefined, 60);
    // Mode pill.
    const mp = L ? { x: 600, y: 72, w: 190, h: 86 } : { x: 132, y: 170, w: 222, h: 96 };
    hslice(this, top, 'hud_pill', mp.x, mp.y, mp.w, mp.h, 60);
    if (this.mode === 'endless') {
      txt(this, top, mp.x, mp.y - mp.h * 0.17, 'Endless', mp.h * 0.33);
      img(this, top, mp.x, mp.y + mp.h * 0.2, 'icon_infinity_endless', undefined, mp.h * 0.22);
    } else {
      const pr = this.mode === 'practice';
      txt(this, top, mp.x, mp.y - mp.h * 0.16, pr ? 'Practice' : 'Classic', mp.h * 0.33);
      txt(this, top, mp.x, mp.y + mp.h * 0.2, `Level ${this.level}`, mp.h * 0.29, { semi: true, color: pr ? '#ffd0f4' : '#bfefff' });
      if (pr) {
        hslice(this, top, 'hud_pill_practice_ring', mp.x, mp.y, mp.w, mp.h, 60);
      }
    }
    // Progress bar or Endless stats.
    if (this.mode === 'endless') {
      if (L) {
        hslice(this, top, 'hud_pill', 1078, 72, 684, 76, 60);
        txt(this, top, 838, 72, 'Distance', 30, { semi: true, color: '#cfd6ff' });
        r.dist = txt(this, top, 920, 72, '0 m', 40, { ox: 0 });
        img(this, top, 1118, 72, 'ui_separator_v', undefined, 50);
        txt(this, top, 1170, 72, 'Best', 30, { semi: true, color: '#cfd6ff' });
        r.best = txt(this, top, 1210, 72, '', 40, { ox: 0, color: '#ffc83d' });
      } else {
        hslice(this, top, 'hud_pill', 508, 64, 362, 66, 60);
        txt(this, top, 400, 64, 'Distance', 24, { semi: true, color: '#cfd6ff' });
        r.dist = txt(this, top, 462, 64, '0 m', 32, { ox: 0 });
        darkPill(this, top, 448, 170, 300, 56, 'gold');
        txt(this, top, 370, 170, 'Best', 24, { semi: true, color: '#cfd6ff' });
        r.best = txt(this, top, 404, 170, '', 30, { ox: 0, color: '#ffc83d' });
      }
      r.best!.setText(`${app.save.endlessBest.toLocaleString('en-US')} m`);
    } else {
      const pb = L ? { x: 1080, y: 74, w: 680, h: 62 } : { x: 508, y: 92, w: 362, h: 58 };
      hslice(this, top, 'progress_bar_track', pb.x, pb.y, pb.w, pb.h, 60);
      // The fill's visible part starts at the track's inner left edge (solid boxes from the build).
      const inset = pb.h * 0.16;
      r.fillW = 0.94 * pb.w - inset * 2; r.fillH = pb.h * 0.62;
      r.fill = hslice(this, top, 'progress_bar_fill', 0, pb.y, r.fillW, r.fillH, 50);
      const fsb = (SOLID as Record<string, number[]>).progress_bar_fill, fs = r.fill.scaleY;
      r.fill.setOrigin(0, 0.5).setX(pb.x - 0.47 * pb.w + inset - fsb[0] * fs);
      r.fillPad = r.fill.frame.width - fsb[2];
      r.pct = txt(this, top, pb.x, pb.y, '0%', pb.h * 0.62);
      if (this.mode === 'practice') {
        const ap = L ? { x: 1080, y: 158, w: 480, h: 60 } : { x: 458, y: 170, w: 390, h: 58 };
        hslice(this, top, 'hud_pill', ap.x, ap.y, ap.w, ap.h, 60);
        hslice(this, top, 'hud_pill_practice_ring', ap.x, ap.y, ap.w, ap.h, 60);
        // Icon + text are laid out as one centred group in updateHud (the text changes).
        r.attIcon = img(this, top, ap.x, ap.y, 'icon_restart', undefined, ap.h * 0.42);
        r.attempts = txt(this, top, ap.x, ap.y, '', ap.h * 0.5, { ox: 0 });
        r.attBox = ap;
      }
    }
    // Coin pill and pause.
    r.coin = coinPill(this, top, L ? 1618 : 832, L ? 72 : 64, L ? 284 : 242, L ? 80 : 64, app.save.coins);
    iconButton(this, top, L ? 1844 : 1012, L ? 72 : 64, L ? 96 : 80, 'icon_pause', () => this.openPause());
    // Practice buttons.
    if (this.mode === 'practice') {
      const by = L ? 976 : 1680, bw = L ? 468 : 483, bh = L ? 112 : 150;
      button(this, bottom, { x: L ? 282 : 284, y: by, w: bw, h: bh, color: 'cyan', label: 'Place checkpoint', icon: 'icon_place_checkpoint', stack: !L, size: L ? 40 : 34, onClick: () => this.placeCheckpoint() });
      button(this, bottom, { x: L ? 1638 : 796, y: by, w: bw, h: bh, color: 'purple', label: 'Return to checkpoint', icon: 'icon_return_to_checkpoint', stack: !L, size: L ? 40 : 34, onClick: () => this.returnToCheckpoint() });
    }
    this.updateHud();
    this.statusKey = '#'; this.updateStatus();
  }

  private updateHud() {
    const r = this.hudRefs;
    if (r.pct && r.fill) {
      const p = this.run.progress();
      r.pct.setText(`${p}%`);
      const s = r.fill.scaleY;
      r.fill.setVisible(p > 0);
      // Native width = visible width / scale + the frame's transparent margins.
      const nw = Math.max(102, (r.fillW! * p) / 100 / s + r.fillPad!);
      if (Math.abs(r.fill.width - nw) > 0.5) r.fill.setSize(nw, r.fill.height);
    }
    if (r.dist) r.dist.setText(`${this.run.distance().toLocaleString('en-US')} m`);
    if (r.attempts && r.attIcon && r.attBox) {
      const a = r.attempts, ic = r.attIcon, b = r.attBox, gap = b.h * 0.18;
      a.setScale(1).setText(`Attempts left: ${this.run.attempts}`);
      const room = b.w * 0.84 - ic.displayWidth - gap;
      if (a.width - 16 > room) a.setScale(room / (a.width - 16));
      const total = ic.displayWidth + gap + textW(a);
      ic.setX(b.x - total / 2 + ic.displayWidth / 2);
      a.setX(b.x - total / 2 + ic.displayWidth + gap - 6 * a.scaleX);
    }
  }

  // ---------------- frame ----------------
  /** Test only (?autoplay): flies the level's reference path. */
  private auto = test.autoplay;
  /** Test only: ?speed=N runs N physics frames per frame (same physics, faster checks). */
  private speed = test.speed;

  // ---------------- 1.2 test tools (never on DareHop for real players) ----------------
  /** __zp.status(): how far the ship is (stands still while paused). */
  get shipX() { return this.run.ship.x; }
  /** __zp.win(): the run ends as if the ship reached the portal. */
  testWin() {
    if (!test.allowed || this.run.over || this.popupStack.length) return false;
    this.run.ship.x = this.world.finishX;
    this.run.ship.finished = true;
    this.onEvent({ type: 'finish' });
    return true;
  }
  /** __zp.lose(): the ship crashes where it is. */
  testLose() {
    if (!test.allowed || this.run.over || this.popupStack.length) return false;
    this.run.ship.crashed = 'wall';
    let practiceOver = false;
    if (this.mode === 'practice') { this.run.attempts -= 1; practiceOver = this.run.attempts <= 0; }
    this.onEvent({ type: 'crash', cause: 'wall', practiceOver });
    return true;
  }
  /** __zp.goto(n) / TEST bar: open Classic level n. */
  testGoto(n: number) {
    if (!test.allowed) return;
    this.endRound(false, false);
    this.scene.start('play', { mode: 'classic', level: Math.max(1, Math.min(LEVEL_COUNT, n)) });
  }
  /** TEST MODE bar: ◀ Prev · Win · Lose · Next ▶ (bottom centre). */
  private testBar(f: Frame) {
    if (!test.bar) return;
    const L = f.L;
    const bar = this.add.container(f.W / 2, f.H - (L ? 40 : 60));
    this.hud!.add(bar);
    const items: [string, () => void][] = [
      ['◀ Prev', () => this.testGoto((this.mode === 'endless' ? 1 : this.level) - 1)],
      ['Win', () => this.testWin()],
      ['Lose', () => this.testLose()],
      ['Next ▶', () => this.testGoto(this.mode === 'endless' ? 1 : this.level + 1)],
    ];
    const w = L ? 150 : 180, h = L ? 56 : 72, gap = 14, lw = L ? 96 : 110;
    const left = -(lw + items.length * (w + gap)) / 2;
    txt(this, bar, left + lw / 2, 0, 'TEST', L ? 28 : 34, { color: '#ffd84a' });
    items.forEach(([label, fn], k) => {
      const x = left + lw + gap + k * (w + gap) + w / 2;
      const r = this.add.rectangle(x, 0, w, h, 0x1a0f4a, 0.85).setStrokeStyle(3, 0xffd84a);
      bar.add(r);
      txt(this, bar, x, 0, label, L ? 26 : 32, { semi: true, shadow: false });
      r.setInteractive({ useHandCursor: true }).on('pointerup', () => { audio.play('click'); fn(); });
    });
  }
  private autoInput() {
    if (!this.auto || this.popupStack.length) return;
    const sol = this.mode === 'endless' ? (this.world as Builder).solution() : LEVELS[this.level - 1].solution!;
    const heldAt = (sx: number) => { let h = sol.held0; for (const x of sol.toggles) { if (sx >= x - 1e-7) h = !h; else break; } return h; };
    this.run.heldAt = heldAt;
    // The first press of a run (or after a wait) still comes through the normal input.
    if (!this.run.waiting && this.input2.held) this.input2.keyUp('KeyW');
  }

  update(_t: number, dms: number) {
    const dt = Math.min(dms / 1000, 0.1);
    this.clock += dt * 1000;
    this.countdown(dt);
    for (let k = 0; k < this.speed; k++) {
      this.autoInput();
      const ev = this.ctl.frame(dt);
      for (const e of ev) this.onEvent(e);
      if (ev.length) break;
    }
    platform.setPlaying(this.ctl.flying);
    this.placeShipSprite(dt);
    this.updateTrail();
    this.updateCamera(dt);
    this.updateHud();
    this.tickStatus();
    if (this.run.ship.crashed && this.crashedAt && this.clock - this.crashedAt > (this.mode === 'practice' && !this.outcome ? 1050 : 1400)) { this.crashedAt = 0; this.afterCrash(); }
  }

  private onEvent(e: RunEvent) {
    if (e.type === 'start') {
      platform.event('run_start', { mode: this.mode, level: this.mode === 'endless' ? 'endless' : this.level });
      this.updateHint();
    } else if (e.type === 'fly') {
      this.updateHint();
    } else if (e.type === 'ring') {
      this.view.ringUsed(e.ring);
      this.onRing(e.ring);
    } else if (e.type === 'warpOut') {
      this.warpOutFx(e.ring);
    } else if (e.type === 'effectEnd') {
      this.effectEnded(e.kind);
    } else if (e.type === 'crash') {
      this.crashFx();
      this.status?.destroy(); this.status = null; this.statusKey = '';
      this.crashedAt = this.clock;
      if (this.mode !== 'practice' || e.practiceOver) this.outcome = settleRun(app.save, this.run, e);
      if (this.outcome && this.mode !== 'practice') app.persist();
    } else if (e.type === 'finish') {
      this.outcome = settleRun(app.save, this.run, e);
      if (this.mode === 'classic') {
        app.persist();
        platform.event('level_clear', { level: this.level });
      }
      this.endRound(true, false);
      audio.play('finish');
      // 1.0.5: the ship goes into the finish portal: it shrinks away in a burst of light as the
      // portal flares, then the popup.
      const g = this.view.gate;
      if (g) g.flash();
      this.vanishFx();
      this.time.delayedCall(560, () => this.showPopup(this.mode === 'classic' ? 'complete' : 'practiceDone', this.outcome!));
    }
  }

  /** 1.0.9: what each ring does on screen (the physics already happened in the Run). */
  private onRing(g: Ring) {
    if (g.kind === 'bonus') {
      const paid = collectBonus(app.save, this.mode, this.level, g.id);
      this.bonusFx(g, paid);
      if (paid && this.mode === 'classic') this.view.setPaidCoins(app.save.levels[this.level - 1]?.bonus ?? []);
      if (paid) { app.persist(); platform.event('bonus_coin', { mode: this.mode, level: this.mode === 'endless' ? null : this.level }); }
      return;
    }
    if (g.kind === 'checkpoint') {
      if (this.mode !== 'endless') this.ringBanner('checkpoint');
      return;
    }
    if (g.kind === 'warpIn') { this.warpInFx(g); return; }
    this.ringBanner(g.kind);
  }

  /** 1.0.9 warp: the ship is pulled into the entry ring, the view glides to the exit meanwhile. */
  private warpCam: { x0: number; y0: number; x1: number; y1: number; t: number; dur: number } | null = null;
  private warpInFx(g: Ring) {
    const ADD = Phaser.BlendModes.ADD;
    const x = this.view.px(g.x), y = this.view.py(g.y);
    const fl = this.add.image(x, y, ATLAS, 'fx_flare').setBlendMode(ADD).setScale(0.15).setTint(0xb48cff);
    const ring = this.add.image(x, y, ATLAS, 'fx_ring').setBlendMode(ADD).setScale(0.9).setTint(0xb48cff);
    this.actors.add([ring, fl]);
    this.tweens.add({ targets: fl, scale: 1.1, alpha: 0, duration: 480, ease: 'Cubic.Out', onComplete: () => fl.destroy() });
    this.tweens.add({ targets: ring, scale: 0.05, alpha: 0, duration: 360, ease: 'Cubic.In', onComplete: () => ring.destroy() });
    this.ship.setVisible(false); this.glow.setVisible(false);
    this.trailPts = [];
    this.trailFx.draw([], 0, 1);
    const to = g.to!;
    this.warpCam = { x0: g.x, y0: g.y, x1: to.x, y1: to.y, t: 0, dur: Math.max(0.3, this.run.warpT) };
    audio.play('whoosh');
  }
  private warpOutFx(g: Ring) {
    this.warpCam = null;
    this.view.ringUsed(g);
    this.ship.setVisible(true).setAlpha(1);
    this.shipPop.v = 0.05;
    this.placeShipSprite(0);
    const ADD = Phaser.BlendModes.ADD;
    const fl = this.add.image(this.ship.x, this.ship.y, ATLAS, 'fx_flare').setBlendMode(ADD).setScale(0.1).setTint(0xb48cff);
    this.actors.add(fl);
    this.tweens.add({ targets: fl, scale: 0.9, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => fl.destroy() });
    this.tweens.add({ targets: this.shipPop, v: 1, duration: 260, ease: 'Back.Out', onUpdate: () => this.placeShipSprite(1e-9) });
    audio.play('pop');
  }

  /** 1.0.9 bonus ring: "+5" and a coin rising from the ring (dimmer if this ring has paid before). */
  /**
   * 1.1 big coin collected: gold flash and shockwave, sparks, a big "+5", and the coin flies into the
   * coin counter, which counts up with a bump and a sparkle. A coin this level already paid (Classic)
   * only gives a small "+0" puff.
   */
  private bonusFx(g: Ring, paid: number) {
    const ADD = Phaser.BlendModes.ADD;
    const x = this.view.px(g.x), y = this.view.py(g.y);
    const fl = this.add.image(x, y, ATLAS, 'fx_flare').setBlendMode(ADD).setTint(0xffd34a).setScale(0.2);
    const ring = this.add.image(x, y, ATLAS, 'fx_ring').setBlendMode(ADD).setTint(0xffc83d).setScale(0.3);
    this.actors.add([ring, fl]);
    this.tweens.add({ targets: fl, scale: paid ? 1.5 : 0.7, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => fl.destroy() });
    this.tweens.add({ targets: ring, scale: paid ? 1.7 : 0.8, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
    if (paid) {
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2 + Math.random() * 0.3, d = 90 + Math.random() * 80;
        const sp = this.add.image(x, y, ATLAS, 'fx_spark').setBlendMode(ADD).setTint(k % 3 ? 0xffd34a : 0xffffff).setScale(0.35 + Math.random() * 0.3);
        this.actors.add(sp);
        this.tweens.add({ targets: sp, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.05, duration: 420 + Math.random() * 220, ease: 'Cubic.Out', onComplete: () => sp.destroy() });
      }
    }
    const t = txt(this, this.actors, x, y - 70, paid ? `+${paid}` : '+0', paid ? 84 : 52, { italic: true, color: paid ? '#ffe27a' : '#b9b2e0', stroke: '#5a2a00', strokeW: 9 });
    t.setScale(0.4);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.Out' });
    this.tweens.add({ targets: t, y: t.y - 90, alpha: 0, delay: 520, duration: 520, ease: 'Quad.In', onComplete: () => t.destroy() });
    audio.play(paid ? 'pop' : 'click');
    const r = this.hudRefs.coin;
    if (!paid || !r) return;
    // Fly a coin from where it was on screen to the counter's coin icon.
    const cam = this.worldCam, z = cam.zoom;
    const sx = (x - cam.worldView.x) * z, sy = (y - cam.worldView.y) * z;
    const m = r.coin.getWorldTransformMatrix();
    const tx = m.tx, ty = m.ty, from = app.save.coins - paid;
    r.set(from);
    const fly = img(this, this.uiLayer, sx, sy, 'coin_big', undefined, 1.25 * PX * z);
    const o = { u: 0 };
    const cx = (sx + tx) / 2 + (sx < tx ? -1 : 1) * 80, cy = Math.min(sy, ty) - 160;
    this.tweens.add({
      targets: o, u: 1, duration: 620, ease: 'Sine.In',
      onUpdate: () => {
        const u = o.u, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
        fly.setPosition(a * sx + b * cx + c * tx, a * sy + b * cy + c * ty);
        const size = (1.25 * PX * z) * (1 - u) + r.coin.displayWidth * u;
        fly.setDisplaySize(size * Math.max(0.15, Math.abs(Math.cos(u * 9))), size);
      },
      onComplete: () => {
        fly.destroy();
        audio.play('buy');
        const pc = r.c;
        this.tweens.add({ targets: pc, scale: 1.18, duration: 110, yoyo: true, ease: 'Quad.Out' });
        this.playFx(pc.parentContainer ?? this.uiLayer, pc.x + r.coin.x, pc.y + r.coin.y, 'coin_spark', 0.9);
        const n = { v: from };
        this.tweens.add({ targets: n, v: app.save.coins, duration: 380, onUpdate: () => r.set(Math.round(n.v)) });
      },
    });
  }

  private endRound(cleared: boolean, crashed: boolean) {
    if (this.ended || !this.run.started) return;
    this.ended = true;
    platform.event('run_end', {
      mode: this.mode, level: this.mode === 'endless' ? null : this.level,
      progress: this.mode === 'endless' ? null : this.run.progress(), distance: this.mode === 'endless' ? this.run.distance() : null, cleared, crashed,
    });
  }

  private afterCrash() {
    if (this.mode === 'practice') {
      if (this.run.respawn()) {
        audio.play('pop');
        this.trailPts = [];
        this.respawnFx();
        this.updateHint();
      } else {
        // Out of attempts: back to Classic on this level (not cleared, nothing paid).
        this.endRound(false, true);
        this.scene.restart({ mode: 'classic', level: this.level, note: 'No practice attempts left' });
      }
      return;
    }
    this.endRound(false, true);
    this.showPopup(this.mode === 'endless' ? 'endless' : 'crash', this.outcome!);
  }

  /** dt > 0 animates the turn; dt = 0 snaps to the flight angle (start, respawn). */
  private placeShipSprite(dt = 0) {
    const s = this.run.ship;
    if (this.wrecked) { this.glow.setVisible(false); return; } // the wreck lies where it fell
    const x = this.view.px(s.x), y = this.view.py(s.y);
    this.ship.setPosition(x, y);
    const id = app.save.equipped;
    if (this.run.warpT > 0) { this.ship.setVisible(false); this.glow.setVisible(false); return; } // 1.0.9 inside a warp
    const target = s.crashed ? this.turn.ang : ShipTurn.target(s.vy, s.steep);
    if (dt <= 0) this.turn.snap(target); else this.turn.step(target, dt);
    const frame = shipFrame(id, s.crashed ? 'crashed' : 'slide');
    if (this.ship.frame.name !== frame) this.ship.setFrame(frame);
    const [fx, fy] = s.crashed ? [1, 1] : this.turn.flex();
    const k = SHIP_SCALE * this.shipPop.v;
    this.ship.setRotation(this.turn.ang).setScale(k * fx, k * fy);
    // Engine glow at the nozzle (manifest offsets, source px), turned with the ship.
    const n = (NOZZLE[id] / 2) * k;
    this.glow.setPosition(x + n * Math.cos(this.turn.ang), y + n * Math.sin(this.turn.ang)).setVisible(!s.crashed && this.ship.visible);
    // 1.0.7: the engine glow shows the ring state (magenta reversed, gold boost).
    this.glow.setTint(s.rev ? 0xff5fd8 : s.steep ? 0xff5a4a : s.spd > 1 ? 0xffc83d : 0xffffff);
  }

  /** Cyan zigzag trail along the path actually flown: turning points + the ship, fading out. */
  private updateTrail() {
    const s = this.run.ship;
    if (this.run.warpT > 0) return; // 1.0.9: no trail across a warp
    const pts = this.trailPts;
    if (!s.crashed) {
      const n = pts.length;
      const head = { x: s.x, y: s.y };
      // Keep a point where the direction changed; otherwise just move the head.
      if (n >= 2) {
        const a = pts[n - 2], b = pts[n - 1];
        const d1x = b.x - a.x, d1y = b.y - a.y, d2x = head.x - b.x, d2y = head.y - b.y;
        if (Math.abs(d1x * d2y - d1y * d2x) < 1e-6) pts[n - 1] = head; else pts.push(head);
      } else pts.push(head);
    }
    const len = 4.5, tailX = s.x - len;
    while (pts.length > 2 && pts[1].x < tailX) pts.shift();
    const px = pts.map((p) => ({ x: this.view.px(p.x), y: this.view.py(p.y) }));
    this.trailFx.draw(px, this.view.px(tailX), len * PX);
  }

  private updateCamera(dt: number) {
    const f = frameOf(this);
    const cam = this.worldCam;
    const viewW = f.W / cam.zoom, viewH = f.H / cam.zoom;
    let fx = this.run.ship.x, fy = this.run.ship.y;
    if (this.warpCam) {
      // 1.0.9 warp: glide from the entry ring to the exit ring during the pause.
      const w = this.warpCam;
      w.t = Math.min(w.dur, w.t + dt);
      const u = w.t / w.dur, e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      fx = w.x0 + (w.x1 - w.x0) * e; fy = w.y0 + (w.y1 - w.y0) * e;
    }
    const sx = this.view.px(fx), sy = this.view.py(fy);
    const worldH = this.world.height * PX;
    const crashed = !!this.run.ship.crashed;
    let target = sy - (f.L ? 40 : 0);
    if (viewH >= worldH) target = worldH / 2 - (f.L ? 0 : 60);
    else target = Math.max(viewH / 2 - 120, Math.min(worldH - viewH / 2 + 60, target));
    // After a crash, slide the wreck beside the popup so the burst stays visible:
    // to the left of it in landscape, above it in portrait.
    let lead = f.L ? 0.3 : 0.25;
    if (crashed) { if (f.L) lead = 0.13; else target = sy + viewH * (0.5 - 0.19); }
    const k = crashed ? 6 : 4;
    this.camY += (target - this.camY) * (1 - Math.exp(-dt * k));
    if (!Number.isFinite(this.camY)) this.camY = target;
    // Hard limits: the ship never goes under the HUD band or off the bottom.
    if (!crashed) {
      const hudBand = (f.L ? 170 : 290) / cam.zoom, bottom = 110 / cam.zoom;
      const top = this.camY - viewH / 2;
      if (sy - top < hudBand) this.camY = sy - hudBand + viewH / 2;
      if (top + viewH - sy < bottom) this.camY = sy + bottom - viewH / 2;
    }
    // Horizontal: ship at `lead` of the view width (eased only for the crash slide).
    const want = viewW * (0.5 - lead);
    this.camLead = crashed ? this.camLead + (want - this.camLead) * (1 - Math.exp(-dt * 6)) : want;
    const cx = sx + this.camLead;
    cam.centerOn(cx, this.camY);
    const x0 = (cx - viewW / 2) / PX, x1 = (cx + viewW / 2) / PX;
    this.view.update(x0, x1, dt);
    // Parallax: each layer scrolls at its factor of the camera (screen px).
    if (this.par) {
      const sx = cx * cam.zoom;
      this.par.stars.tilePositionX = sx * 0.06;
      this.par.stars.tilePositionY = this.camY * cam.zoom * 0.03;
      for (const l of this.par.layers) { l.ts.tilePositionX = (sx * l.k) / l.ts.tileScaleX; l.ts.tilePositionY = (this.camY * cam.zoom * l.k * 0.2) / l.ts.tileScaleY; }
      // Slow device: fall back to the flat background (one full-screen layer).
      if (this.game.loop.actualFps < 38) this.slowFor += dt; else this.slowFor = 0;
      if (this.slowFor > 2.5 && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { PlayScene.slow = true; this.buildBg(f); }
    }
  }
  private camLead = 0;

  // ---------------- feedback ----------------
  /**
   * 1.0.3 crash: flash, two shockwave rings, a fireball burst with three follow-up blasts, flying
   * debris and embers, rising smoke and a small fire left burning — about 1.4 s, all own art.
   */
  private crashFx() {
    audio.play('crash');
    const x = this.ship.x, y = this.ship.y, L = this.actors;
    const lite = PlayScene.flatBg && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname); // slow device: fewer particles
    const q = (n: number) => Math.max(1, Math.round(lite ? n * 0.5 : n));
    this.ship.setFrame(shipFrame(app.save.equipped, 'crashed'));
    // 1.0.4: the wreck stays: the crashed frame, charred, tipped over, still burning (wreckFx).
    this.wrecked = true;
    this.time.delayedCall(90, () => {
      if (!this.wrecked) return; // already revived
      this.ship.setTint(0x9a86a8);
      this.tweens.add({ targets: this.ship, y: this.ship.y + 0.12 * PX, rotation: this.turn.ang + (Math.random() < 0.5 ? -0.35 : 0.35), duration: 420, ease: 'Quad.Out' });
      this.wreckFx(x, y);
    });
    this.glow.setVisible(false);
    // Registered with the wreck so a revive (1.0.6) clears the whole explosion at once.
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { L.add(o); this.keepUpdating(o); this.wreck.push(o); return o; };
    const kill = (o: Phaser.GameObjects.GameObject, ms: number) => this.time.delayedCall(ms, () => { if (o.scene) o.destroy(); });
    const ADD = Phaser.BlendModes.ADD;

    // Smoke first, so it draws under the fire.
    const smoke = add(this.add.particles(x, y, ATLAS, {
      frame: ['fx_smoke_0', 'fx_smoke_1', 'fx_smoke_2'], emitting: true, frequency: lite ? 130 : 70, quantity: 1,
      speedX: { min: -60, max: 60 }, speedY: { min: -110, max: -40 }, accelerationY: -30,
      scale: { start: 0.7, end: 2.4, ease: 'Sine.Out' }, alpha: { start: 0.7, end: 0, ease: 'Quad.In' },
      rotate: { min: 0, max: 360 }, lifespan: { min: 1200, max: 1900 },
    }));
    this.time.delayedCall(1100, () => { if (smoke.scene) smoke.stop(); });
    kill(smoke, 3200);

    // Flash and rings.
    const flare = add(this.add.image(x, y, ATLAS, 'fx_flare').setBlendMode(ADD).setScale(0.3));
    this.tweens.add({ targets: flare, scale: 2.8, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => flare.destroy() });
    for (const [d, s1, tint] of [[0, 1.7, 0xffffff], [110, 1.15, 0xff5fd8]] as const) {
      const r = add(this.add.image(x, y, ATLAS, 'fx_ring').setBlendMode(ADD).setScale(0.08).setTint(tint));
      this.tweens.add({ targets: r, scale: s1, alpha: 0, delay: d, duration: 620, ease: 'Cubic.Out', onComplete: () => r.destroy() });
    }
    const burst = add(this.add.sprite(x, y, ATLAS, 'crash_burst_0').setBlendMode(ADD).setScale(1.7));
    burst.play('crash_burst');
    burst.once('animationcomplete', () => burst.destroy());

    // Fire: the main ball, then three smaller blasts nearby.
    const fire = add(this.add.particles(x, y, ATLAS, {
      // Drawn normally (not ADD) so the colours read; the tint cools from white-hot to violet.
      frame: ['fx_fire_0', 'fx_fire_1', 'fx_fire_2'], emitting: false,
      speed: { min: 40, max: 400 }, scale: { start: 0.6, end: 2.0, ease: 'Cubic.Out' }, alpha: { start: 1, end: 0, ease: 'Cubic.In' },
      color: [0xffffff, 0xfff2c0, 0xffc878, 0xff78b8, 0x7a46b0], colorEase: 'Sine.In',
      rotate: { min: 0, max: 360 }, lifespan: { min: 500, max: 1100 },
    }));
    fire.explode(q(18));
    for (const [ms, n] of [[170, 7], [330, 6], [520, 6]] as const) {
      this.time.delayedCall(ms, () => {
        if (!fire.scene) return; // cleared by a revive
        const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
        fire.explode(q(n), Math.cos(a) * d, Math.sin(a) * d);
        const f2 = add(this.add.image(x + Math.cos(a) * d, y + Math.sin(a) * d, ATLAS, 'fx_flare').setBlendMode(ADD).setScale(0.2));
        this.tweens.add({ targets: f2, scale: 1.1, alpha: 0, duration: 360, ease: 'Cubic.Out', onComplete: () => f2.destroy() });
        this.worldCam.shake(120, 0.004);
      });
    }
    kill(fire, 2000);

    // Debris and embers fly out and fall.
    const debris = add(this.add.particles(x, y, ATLAS, {
      frame: ['fx_shard_0', 'fx_shard_1', 'fx_shard_2', 'fx_shard_3'], emitting: false,
      speed: { min: 220, max: 560 }, gravityY: 900, scale: { min: 0.55, max: 1.1 },
      rotate: { start: 0, end: 720 }, alpha: { start: 1, end: 0, ease: 'Quad.In' }, lifespan: { min: 900, max: 1500 },
    }));
    debris.explode(q(12));
    kill(debris, 1700);
    const embers = add(this.add.particles(x, y, ATLAS, {
      frame: ['fx_ember', 'fx_ember', 'fx_spark'], emitting: false, blendMode: 'ADD',
      speed: { min: 160, max: 640 }, gravityY: 520, scale: { start: 1.4, end: 0.2 },
      alpha: { start: 1, end: 0 }, lifespan: { min: 700, max: 1600 },
    }));
    embers.explode(q(50));
    this.time.delayedCall(260, () => { if (embers.scene) embers.explode(q(20)); });
    kill(embers, 2000);

    // A small fire keeps burning where the ship was.
    const flame = add(this.add.particles(x, y, ATLAS, {
      frame: ['fx_fire_0', 'fx_fire_1', 'fx_fire_2'], emitting: true, frequency: lite ? 110 : 55,
      color: [0xffffff, 0xffb050, 0xe0469e],
      speedX: { min: -25, max: 25 }, speedY: { min: -150, max: -70 },
      scale: { start: 0.55, end: 0.1 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 380, max: 650 },
    }));
    this.time.delayedCall(1250, () => { if (flame.scene) flame.stop(); });
    kill(flame, 2000);

    this.worldCam.shake(420, 0.012);
  }

  /** Ship appears out of the start portal. */
  private appearFx() {
    if (this.run.ship.crashed || this.wrecked) return;
    this.view.startPortal?.pulse();
    const ADD = Phaser.BlendModes.ADD;
    const fl = this.add.image(this.ship.x, this.ship.y, ATLAS, 'fx_flare').setBlendMode(ADD).setScale(0.1).setAlpha(1);
    this.actors.add(fl);
    this.tweens.add({ targets: fl, scale: 0.75, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => fl.destroy() });
    this.tweens.add({ targets: this.shipPop, v: 1, duration: 320, ease: 'Back.Out', onUpdate: () => this.placeShipSprite(1e-9) });
  }

  /** Ship disappears into the finish portal with light. */
  private vanishFx() {
    const ADD = Phaser.BlendModes.ADD;
    const x = this.ship.x, y = this.ship.y;
    const fl = this.add.image(x, y, ATLAS, 'fx_flare').setBlendMode(ADD).setScale(0.2).setAlpha(1);
    const ring = this.add.image(x, y, ATLAS, 'fx_ring').setBlendMode(ADD).setScale(0.05).setTint(0x8fefff);
    this.actors.add([ring, fl]);
    this.tweens.add({ targets: fl, scale: 1.5, alpha: 0, delay: 90, duration: 520, ease: 'Cubic.Out', onComplete: () => fl.destroy() });
    this.tweens.add({ targets: ring, scale: 0.9, alpha: 0, delay: 120, duration: 480, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
    this.tweens.add({ targets: this.shipPop, v: 0.01, duration: 220, ease: 'Cubic.In', onUpdate: () => this.placeShipSprite(1e-9),
      onComplete: () => { this.ship.setVisible(false); this.glow.setVisible(false); } });
    this.tweens.add({ targets: this.ship, alpha: 0, duration: 220, ease: 'Cubic.In' });
  }

  /** Fire, smoke, embers and a heat glow on the wreck; they keep going behind the result popup. */
  private wreck: Phaser.GameObjects.GameObject[] = [];
  private wrecked = false;
  private wreckFx(x: number, y: number) {
    const L = this.actors, ADD = Phaser.BlendModes.ADD;
    const lite = PlayScene.flatBg && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T, at?: number) => {
      if (at === undefined) L.add(o); else L.addAt(o, at);
      this.keepUpdating(o); this.wreck.push(o); return o;
    };
    const heat = keep(this.add.image(x, y + 10, ATLAS, 'glow_dot_pink').setBlendMode(ADD).setScale(2.2).setAlpha(0.6));
    this.tweens.add({ targets: heat, alpha: 0.95, scale: 2.6, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    // Smoke under the flames (added below the ship), flames and embers above it.
    const at = Math.max(0, L.getIndex(this.ship));
    keep(this.add.particles(x, y, ATLAS, {
      frame: ['fx_smoke_0', 'fx_smoke_1', 'fx_smoke_2'], frequency: lite ? 260 : 150,
      x: { min: -20, max: 20 }, speedX: { min: -25, max: 25 }, speedY: { min: -90, max: -50 },
      scale: { start: 0.45, end: 1.7 }, alpha: { start: 0.5, end: 0 }, rotate: { min: 0, max: 360 }, lifespan: { min: 1600, max: 2400 },
    }), at);
    // Flames behind the hull (so the wreck stays readable), small flickers in front of it.
    const flames = (behind: boolean) => this.add.particles(x, y, ATLAS, {
      frame: ['fx_fire_0', 'fx_fire_1', 'fx_fire_2'], frequency: (behind ? 45 : 110) * (lite ? 2 : 1),
      x: { min: -38, max: 38 }, y: { min: -10, max: 8 }, speedX: { min: -15, max: 15 }, speedY: { min: -170, max: -80 },
      scale: { start: behind ? 0.5 : 0.24, end: 0.06 }, alpha: { start: 1, end: 0 }, lifespan: { min: 320, max: behind ? 680 : 420 },
      color: [0xffffff, 0xffd890, 0xff9a50, 0xe0469e],
    });
    keep(flames(true), Math.max(0, L.getIndex(this.ship)));
    keep(flames(false));
    keep(this.add.particles(x, y, ATLAS, {
      frame: 'fx_ember', frequency: lite ? 220 : 120, blendMode: 'ADD',
      x: { min: -30, max: 30 }, speedX: { min: -40, max: 40 }, speedY: { min: -220, max: -110 },
      scale: { start: 0.9, end: 0.1 }, alpha: { start: 1, end: 0 }, lifespan: { min: 600, max: 1100 },
    }));
  }

  private clearWreck() {
    for (const o of this.wreck) if (o.scene) o.destroy();
    this.wreck = [];
    this.wrecked = false;
    this.ship.clearTint();
  }

  private respawnFx() {
    this.clearWreck();
    this.view.syncRings(this.run.ship.used); // 1.0.7
    this.statusKey = '#'; this.updateStatus();
    this.readyAt = this.clock + 350;
    this.ship.setVisible(true).setAlpha(1);
    this.shipPop.v = 0.01;
    this.placeShipSprite();
    this.tweens.add({ targets: this.shipPop, v: 1, duration: 220, ease: 'Back.Out', onUpdate: () => this.placeShipSprite(1e-9) });
    this.playFx(this.actors, this.ship.x, this.ship.y, 'checkpoint_place', 0.9);
  }

  private placeCheckpoint() {
    if (!this.run.placeCheckpoint()) { audio.play('deny'); this.toast("Can't place a checkpoint here"); return; }
    audio.play('place');
    const cp = this.run.checkpoint!;
    this.flag?.destroy();
    const flag = this.add.sprite(this.view.px(cp.x), this.view.py(cp.y) - 140, ATLAS, 'checkpoint_flag').setOrigin(0.217, 0.961);
    flag.setScale((1.55 * PX) / flag.height);
    flag.play('flag_wave');
    this.flag = flag;
    this.actors.addAt(this.flag, 0);
    this.keepUpdating(this.flag);
    this.tweens.add({ targets: this.flag, y: this.view.py(cp.y) + 0.25 * PX, duration: 260, ease: 'Bounce.Out' });
    this.playFx(this.actors, this.view.px(cp.x), this.view.py(cp.y) + 0.2 * PX, 'checkpoint_place', 0.9, 0);
  }

  private returnToCheckpoint() {
    if (!this.run.returnToCheckpoint()) return;
    audio.play('pop');
    this.trailPts = [];
    this.respawnFx();
    this.updateHint();
  }

  /** "Hold to go up" on Classic Level 1 until the first hold; a small wait cue otherwise. */
  /**
   * 1.0.7 (owner): "automatically launch, before count 3, 2, 1". Whenever the ship waits (start,
   * Retry, revive, Practice respawn, after Resume) and nothing is open, 3 - 2 - 1 - GO shows and
   * the run launches at GO; holding during the count already sets the direction.
   */
  private countT = -1;
  private countN = 0;
  private readyAt = 0;
  private countText: Phaser.GameObjects.Text | null = null;
  /** 1.0.7 ring banner and the reversed / boost badge. */
  private ringText: Phaser.GameObjects.Container | null = null;
  private status: Phaser.GameObjects.Container | null = null;
  private statusKey = "";
  private static readonly COUNT_STEP = 0.62;
  private countdown(dt: number) {
    const can = this.run.waiting && !this.run.over && !this.popupStack.length && !this.ctl.paused && !this.ctl.platformHold && this.clock >= this.readyAt;
    if (!can) { if (!this.run.waiting) this.countT = -1; return; }
    const S = PlayScene.COUNT_STEP;
    if (this.countT < 0) { this.countT = 0; this.countN = 0; } else this.countT += dt;
    const n = 3 - Math.floor(this.countT / S);
    if (n !== this.countN && n >= 1) { this.countN = n; this.showCount(String(n), false); }
    if (this.countT >= 3 * S) {
      this.countT = -1; this.countN = 0;
      this.showCount('GO!', true);
      for (const e of this.run.launch()) this.onEvent(e);
    }
  }
  private showCount(s: string, go: boolean) {
    const f = frameOf(this);
    this.countText?.destroy();
    const t = (this.countText = txt(this, this.uiLayer, f.W / 2, f.H * 0.42, s, f.L ? (go ? 170 : 210) : (go ? 190 : 240), { italic: true, color: go ? '#5fe6ff' : '#ffffff', stroke: '#2a0a66', strokeW: 10 }));
    t.setScale(1.6).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 180, ease: 'Back.Out' });
    this.tweens.add({ targets: t, alpha: 0, scale: go ? 1.3 : 0.85, delay: go ? 380 : 360, duration: go ? 320 : 240, ease: 'Quad.In', onComplete: () => { t.destroy(); if (this.countText === t) this.countText = null; } });
    audio.play(go ? 'chime' : 'click');
    if (go) { this.hint?.destroy(); this.hint = null; }
  }

  private updateHint() {
    this.hint?.destroy();
    this.hint = null;
    if (!this.run.waiting || this.popupStack.length) return;
    const f = frameOf(this);
    const first = !this.run.started;
    // 1.0.7: the countdown launches the run; only Level 1 explains the control once.
    if (!(first && this.mode === 'classic' && this.level === 1)) return;
    const msg = 'Hold to go up, release to go down';
    this.hint = txt(this, this.uiLayer, f.W / 2, f.H * (f.L ? 0.8 : 0.78), msg, f.L ? 54 : 56, { italic: true });
    this.uiLayer.sendToBack(this.hint);
    this.uiLayer.bringToTop(this.hud!);
    this.tweens.add({ targets: this.hint, alpha: 0.45, duration: 650, yoyo: true, repeat: -1 });
  }

  /** 1.0.7: what a ring just did, big and short, in the ring's colour. */
  private ringBanner(kind: RingKind) {
    const [head, sub, col] = kind === 'reverse' ? ['REVERSED!', `Hold = down   Release = up   ·   ${REVERSE_S} s`, '#ff6fe0']
      : kind === 'steep' ? ['STEEP!', `Sharper climbs and dives   ·   ${STEEP_S} s`, '#ff6a5a']
      : kind === 'checkpoint' ? ['CHECKPOINT', this.mode === 'practice' ? 'You respawn here' : 'Crash after this: continue here free', '#7dff6a']
      : kind === 'boost' ? ['BOOST!', `Faster   ·   ${BOOST_S} s`, '#ffc83d'] : ['', '', '#ffffff'];
    this.banner(head, sub, col, kind === 'reverse' ? 1100 : 750);
    audio.play(kind === 'checkpoint' ? 'chime' : 'whoosh');
    this.updateStatus();
  }

  /** 1.1: a timed effect ran out: a short banner and a chime. */
  private effectEnded(kind: 'reverse' | 'boost' | 'steep') {
    const [head, col] = kind === 'reverse' ? ['CONTROLS NORMAL', '#7ff0ff'] : kind === 'steep' ? ['NORMAL ANGLE', '#7ff0ff'] : ['NORMAL SPEED', '#7ff0ff'];
    this.banner(head, '', col, 600, 0.8);
    audio.play('chime');
    this.updateStatus();
  }

  private banner(head: string, sub: string, col: string, hold: number, size = 1) {
    const f = frameOf(this);
    this.ringText?.destroy();
    const c = (this.ringText = this.add.container(f.W / 2, f.H * (f.L ? 0.3 : 0.28)));
    this.uiLayer.add(c);
    const ht = txt(this, c, 0, 0, head, (f.L ? 92 : 100) * size, { italic: true, color: col, stroke: '#2a0a66', strokeW: 9 });
    if (ht.width > f.W * 0.88) ht.setScale((f.W * 0.88) / ht.width);
    if (sub) txt(this, c, 0, f.L ? 74 : 84, sub, f.L ? 38 : 42, { semi: true, color: '#ffffff', stroke: '#2a0a66', strokeW: 6 });
    c.setScale(1.5).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 170, ease: 'Back.Out' });
    this.tweens.add({ targets: c, alpha: 0, y: c.y - 30, delay: hold, duration: 320, ease: 'Quad.In', onComplete: () => { c.destroy(); if (this.ringText === c) this.ringText = null; } });
  }

  /** 1.0.7: a small badge under the HUD while the controls are reversed or the boost is on. */
  private updateStatus() {
    const s = this.run.ship, key = `${s.rev ? 'r' : ''}${s.steep ? 's' : ''}${s.spd > 1 ? 'b' : ''}`;
    if (key === this.statusKey && (this.status?.scene || !key)) return;
    this.statusKey = key;
    this.status?.destroy();
    this.status = null;
    if (!key || s.crashed) { this.statusKey = s.crashed ? '' : key; return; }
    const f = frameOf(this);
    const c = (this.status = this.add.container(f.W / 2, f.L ? 244 : 272));
    this.uiLayer.add(c);
    const items: [Timed, string, string, string, number][] = [];
    if (s.rev) items.push(['reverse', 'ring_reverse', 'Reversed', '#ff8fe8', 0xff6fe0]);
    if (s.steep) items.push(['steep', 'ring_steep', 'Steep', '#ff8a7a', 0xff6a5a]);
    if (s.spd > 1) items.push(['boost', 'ring_boost', 'Boost', '#ffd36a', 0xffc83d]);
    const h = f.L ? 78 : 80, gap = 22;
    this.statusBars = [];
    const parts = items.map(([kind, icon, label, col, hex]) => {
      const g = this.add.container(0, 0);
      const t = txt(this, g, 0, -h * 0.06, label, h * 0.5, { semi: true, color: col });
      const w = h * 1.05 + Math.max(textW(t), h * 1.6) + h * 0.55;
      darkPill(this, g, 0, 0, w, h, 'cyan');
      g.bringToTop(t);
      img(this, g, -w / 2 + h * 0.62, 0, icon, h * 0.84);
      t.setX(-w / 2 + h * 1.12 - 8 * t.scaleX).setOrigin(0, 0.5);
      // 1.1: a bar under the label drains as the effect's time runs out.
      const bx = -w / 2 + h * 1.12, bw = w / 2 - h * 0.32 - bx, by = h * 0.26;
      const track = this.add.rectangle(bx, by, bw, h * 0.11, 0x000000, 0.45).setOrigin(0, 0.5);
      const bar = this.add.rectangle(bx, by, bw, h * 0.11, hex, 1).setOrigin(0, 0.5);
      g.add([track, bar]);
      this.statusBars.push({ kind, bar, w: bw, g });
      return { g, w };
    });
    const total = parts.reduce((a, p) => a + p.w, 0) + gap * (parts.length - 1);
    let x = -total / 2;
    for (const p of parts) { p.g.setX(x + p.w / 2); c.add(p.g); x += p.w + gap; }
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 160 });
    this.tickStatus();
  }

  /** 1.1: drains the timer bars; the last second blinks. */
  private statusBars: { kind: Timed; bar: Phaser.GameObjects.Rectangle; w: number; g: Phaser.GameObjects.Container }[] = [];
  private tickStatus() {
    if (!this.status?.scene) return;
    const s = this.run.ship;
    for (const b of this.statusBars) {
      const [end, sec] = b.kind === 'reverse' ? [s.revEnd, REVERSE_S] : b.kind === 'steep' ? [s.steepEnd, STEEP_S] : [s.boostEnd, BOOST_S];
      const left = Math.max(0, Math.min(1, (end - s.x) / effectLen(sec)));
      b.bar.width = b.w * left;
      const lastSecond = left * sec < 1;
      b.g.setAlpha(lastSecond ? 0.55 + 0.45 * Math.abs(Math.sin(this.time.now / 90)) : 1);
    }
  }

  private toast(msg: string) {
    const f = frameOf(this);
    const t = txt(this, this.uiLayer, f.W / 2, f.H * 0.5, msg, f.L ? 40 : 44, { semi: true });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 40, delay: 900, duration: 400, onComplete: () => t.destroy() });
  }

  /** Coins added: the pill counts up with a sparkle. */
  private coinFx(from: number) {
    const r = this.hudRefs.coin;
    if (!r) return;
    const to = app.save.coins;
    if (to === from) return;
    const o = { v: from };
    this.tweens.add({ targets: o, v: to, duration: 700, delay: 350, onUpdate: () => r.set(Math.round(o.v)) });
    this.time.delayedCall(350, () => this.playFx(r.c.parentContainer ?? this.uiLayer, r.c.x + r.coin.x, r.c.y + r.coin.y, 'coin_spark', 0.8));
  }

  // ---------------- popups ----------------
  private top() { return this.popupStack[this.popupStack.length - 1]?.kind; }

  private openPause() {
    if (this.popupStack.length || this.run.over) return;
    if (!this.ctl.openPause()) return;
    audio.play('click');
    this.showPopup('pause');
  }

  private doResume() {
    this.closeTop();
    this.ctl.resume();
    this.updateHint();
  }

  private closeTop() {
    this.popupStack.pop();
    const stack = [...this.popupStack];
    this.popupLayer?.destroy();
    this.popupLayer = null;
    this.popupStack = [];
    for (const p of stack) this.showPopup(p.kind, p.data, true);
    if (!this.popupStack.length) this.input2.blocked = this.ctl.paused;
  }

  private showPopup(kind: PopupKind, data?: Outcome, rebuild = false) {
    if (!rebuild && this.top() === kind) return;
    const f = frameOf(this);
    if (!this.popupLayer) { this.popupLayer = this.add.container(0, 0); this.uiLayer.add(this.popupLayer); }
    this.uiLayer.bringToTop(this.popupLayer);
    this.popupStack.push({ kind, data });
    this.input2.blocked = true;
    this.input2.reset();
    this.hint?.destroy(); this.hint = null;
    const L = f.L, P = this.popupLayer;
    const restart = (mode: Mode = this.mode) => { this.endRound(false, false); this.scene.restart({ mode, level: this.level }); };
    const home = () => { this.endRound(false, false); this.scene.start('menu', { view: 'home' }); };
    // 1.3: from a result popup to the next run a break ad may play first; the run starts whatever the answer.
    const run = this.run;
    const after = (go: () => void) => void app.ads.nextRun(run, test.noAds, this.adLock, () => { if (this.run === run && this.here) go(); });
    switch (kind) {
      case 'pause': {
        const R = L ? { x: 532, y: 244, w: 856, h: 648 } : { x: 92, y: 576, w: 896, h: 803 };
        const { d } = popup(this, f, P, R, { color: 'coral', label: 'Pause', icon: 'icon_pause', w: L ? 376 : 384, h: L ? 96 : 104, y: L ? 244 : 573 });
        const cx = L ? 960 : 536;
        const wide = L ? 736 : 775, half = L ? 352 : 370, hx = L ? 176 : 202;
        const rows = L ? [396, 530, 656, 782] : [746, 917, 1080, 1244];
        const bh = L ? [112, 92, 92, 92] : [143, 128, 128, 128];
        const canPractice = this.mode === 'classic';
        button(this, d, { x: cx, y: rows[0], w: wide, h: bh[0], color: 'cyan', label: 'Resume', icon: 'icon_play', size: L ? 48 : 48, onClick: () => this.doResume() });
        button(this, d, { x: cx - hx - (L ? 12 : 0), y: rows[1], w: half, h: bh[1], color: 'purple', label: 'Restart', icon: 'icon_restart', stack: !L, size: L ? 40 : 44, onClick: () => restart() });
        button(this, d, { x: cx + hx + (L ? 12 : 0), y: rows[1], w: half, h: bh[1], color: 'coral', label: 'Practice', icon: 'icon_place_checkpoint', stack: !L, size: L ? 40 : 44, disabled: !canPractice, onClick: () => restart('practice') });
        button(this, d, { x: cx - hx - (L ? 12 : 0), y: rows[2], w: half, h: bh[2], color: 'purple', label: 'How to Play', icon: 'icon_book', stack: !L, size: L ? 40 : 44, onClick: () => this.showPopup('howto') });
        button(this, d, { x: cx + hx + (L ? 12 : 0), y: rows[2], w: half, h: bh[2], color: 'pink', label: 'Settings', icon: 'icon_settings_gear', stack: !L, size: L ? 40 : 44, onClick: () => this.showPopup('settings') });
        button(this, d, { x: cx, y: rows[3], w: wide, h: bh[3], color: 'grey', label: 'Home', icon: 'icon_home', size: L ? 40 : 38, onClick: home });
        break;
      }
      case 'settings': settingsPopup(this, f, P, () => { this.popupStack.pop(); if (!this.popupStack.length) this.input2.blocked = this.ctl.paused; }); break;
      case 'howto': howToPopup(this, f, P, () => { this.popupStack.pop(); if (!this.popupStack.length) this.input2.blocked = this.ctl.paused; }); break;
      // 1.2: Coin packs from DareHop; closing rebuilds the popup below (Revive may be affordable now).
      case 'coins': coinsPopup(this, f, P, () => this.closeTop()); break;
      case 'crash': {
        const o = data as Extract<Outcome, { kind: 'classicCrash' }>;
        const R = L ? { x: 552, y: 220, w: 816, h: 700 } : { x: 92, y: 490, w: 896, h: 840 };
        const { d } = popup(this, f, P, R, { color: 'coral', label: 'Crashed!', w: L ? 440 : 440, h: L ? 100 : 100, y: L ? 218 : 490 });
        const cx = L ? 960 : 540;
        txt(this, d, cx, L ? 316 : 590, `Classic  ·  Level ${this.level}`, L ? 38 : 40, { color: '#5fe6ff' });
        this.crashLine = txt(this, d, cx, L ? 372 : 647, 'This run', L ? 32 : 34, { semi: true, color: '#e2dcff' });
        txt(this, d, cx, L ? 456 : 739, `${o.r.pct}%`, L ? 140 : 140);
        this.bestPill(d, cx, L ? 584 : 888, L ? 360 : 412, L ? 64 : 72, o.r.newBest ? 'New best' : 'Best', `${o.r.best}%`, o.r.newBest, o.r.coins);
        const cost = reviveCost(this.run.revives);
        // 1.0.9: after the checkpoint ring the first continue is free.
        const cp = this.run.canCheckpoint;
        this.resultButtons(d, L, cx, L ? 712 : 1038,
          cp ? { color: 'cyan', label: 'Checkpoint', icon: 'icon_place_checkpoint', badge: 'FREE', onClick: () => this.doRevive(true) }
            : this.reviveButtons(cost),
          { color: 'purple', label: 'Retry', icon: 'icon_restart', onClick: () => after(() => restart()) },
          { color: 'coral', label: 'Practice', icon: 'icon_place_checkpoint', onClick: () => restart('practice') },
          { color: 'pink', label: 'Home', icon: 'icon_home', onClick: home });
        if (!rebuild && o.r.newBest) { audio.play('chime'); this.coinFx(app.save.coins - o.r.coins); }
        break;
      }
      case 'complete': {
        const o = data as Extract<Outcome, { kind: 'classicClear' }>;
        const R = L ? { x: 552, y: 200, w: 816, h: 736 } : { x: 92, y: 532, w: 896, h: 889 };
        this.confetti(P, f, L);
        const { d } = popup(this, f, P, R, { color: 'cyan', label: 'Level Cleared!', w: L ? 560 : 554, h: L ? 112 : 100, y: L ? 200 : 533 });
        const cx = L ? 960 : 540;
        txt(this, d, cx, L ? 300 : 625, `Classic  ·  Level ${this.level}`, L ? 38 : 40, { color: '#5fe6ff' });
        txt(this, d, cx, L ? 404 : 739, '100%', L ? 140 : 140);
        darkPill(this, d, cx, L ? 542 : 906, L ? 360 : 412, L ? 84 : 78);
        const spark = img(this, d, cx - (L ? 150 : 170), L ? 528 : 894, 'coin_spark', L ? 150 : 140);
        this.tweens.add({ targets: spark, angle: 20, scale: spark.scale * 1.1, duration: 900, yoyo: true, repeat: -1 });
        img(this, d, cx - (L ? 52 : 52), L ? 542 : 906, 'icon_coin', undefined, L ? 56 : 54);
        txt(this, d, cx + (L ? 20 : 20), L ? 542 : 906, `+${o.r.coins}`, L ? 50 : 50, { ox: 0, color: '#ffe27a' });
        txt(this, d, cx, L ? 608 : 981, 'Coins earned', L ? 30 : 32, { semi: true, color: '#e2dcff' });
        const next = () => {
          if (this.level >= LEVEL_COUNT) this.scene.start('menu', { view: 'select' });
          else after(() => this.scene.restart({ mode: 'classic', level: this.level + 1 }));
        };
        this.resultButtons(d, L, cx, L ? 728 : 1137,
          { color: 'cyan', label: 'Next  ›', onClick: next },
          { color: 'purple', label: 'Retry', icon: 'icon_restart', onClick: () => after(() => restart()) },
          { color: 'pink', label: 'Home', icon: 'icon_home', onClick: home });
        if (!rebuild) this.coinFx(app.save.coins - o.r.coins);
        break;
      }
      case 'practiceDone': {
        const R = L ? { x: 552, y: 228, w: 816, h: 688 } : { x: 92, y: 554, w: 896, h: 846 };
        const { d } = popup(this, f, P, R, { color: 'violet', label: 'Practice Complete!', w: L ? 632 : 625, h: L ? 108 : 107, y: L ? 222 : 550 });
        const cx = L ? 960 : 540;
        txt(this, d, cx, L ? 320 : 650, `Practice  ·  Level ${this.level}`, L ? 38 : 40, { color: '#ff8fe0' });
        img(this, d, cx, L ? 440 : 770, 'checkpoint_flag', undefined, L ? 140 : 140);
        txt(this, d, cx, L ? 544 : 902, 'You reached the end in Practice.', L ? 40 : 38);
        txt(this, d, cx, L ? 596 : 966, 'Now try it in Classic for real!', L ? 32 : 32, { semi: true, color: '#e2dcff' });
        this.resultButtons(d, L, cx, L ? 704 : 1116,
          { color: 'cyan', label: 'Back to level', icon: 'icon_play', onClick: () => after(() => restart('classic')) },
          { color: 'coral', label: 'Practice again', icon: 'icon_place_checkpoint', onClick: () => after(() => restart('practice')) },
          { color: 'purple', label: 'Home', icon: 'icon_home', onClick: home });
        break;
      }
      case 'endless': {
        const o = data as Extract<Outcome, { kind: 'endless' }>;
        const R = L ? { x: 552, y: 240, w: 816, h: 720 } : { x: 92, y: 547, w: 896, h: 830 };
        const { d } = popup(this, f, P, R, { color: 'coral', label: 'Crashed!', w: L ? 440 : 440, h: L ? 104 : 93, y: L ? 240 : 543 });
        const cx = L ? 960 : 540;
        const tl = txt(this, d, cx + 22, L ? 360 : 640, 'Endless', L ? 40 : 40, { color: '#5fe6ff' });
        img(this, d, tl.x - tl.width / 2 - 26, tl.y, 'icon_infinity_endless', undefined, L ? 26 : 26).setTint(0x5fe6ff);
        this.crashLine = txt(this, d, cx, L ? 416 : 697, 'Distance', L ? 32 : 34, { semi: true, color: '#e2dcff' });
        txt(this, d, cx, L ? 504 : 789, `${o.r.distance.toLocaleString('en-US')} m`, L ? 112 : 112);
        this.bestPill(d, cx, L ? 624 : 941, L ? 416 : 480, L ? 64 : 78, o.r.newBest ? 'New best' : 'Best', `${o.r.best.toLocaleString('en-US')} m`, o.r.newBest, o.r.coins);
        const cost = reviveCost(this.run.revives);
        this.resultButtons(d, L, cx, L ? 752 : 1094,
          this.reviveButtons(cost),
          { color: 'purple', label: 'Retry', icon: 'icon_restart', onClick: () => after(() => restart()) },
          { color: 'coral', label: 'Shop', icon: 'icon_shop_cart', onClick: () => { this.endRound(false, false); this.scene.start('menu', { view: 'shop' }); } },
          { color: 'pink', label: 'Home', icon: 'icon_home', onClick: home });
        if (!rebuild && o.r.newBest) { audio.play('chime'); this.coinFx(app.save.coins - o.r.coins); }
        break;
      }
    }
  }

  /**
   * Result buttons (1.0.5): one wide main button on top and equal buttons under it, icon and label
   * side by side, the same on every result popup. 1.0.6: two or three buttons in the row, and an
   * optional price badge (coin + amount) on the main button's top-right corner. 1.3: two main buttons share the row.
   */
  private resultButtons(d: C, L: boolean, cx: number, y: number,
    mains: MainButton | MainButton[],
    ...row: { color: string; label: string; icon: string; onClick: () => void }[]) {
    const W = L ? 696 : 782, H1 = L ? 112 : 140, H2 = L ? 96 : 124, gap = L ? 24 : 28;
    const n = row.length, each = (W - gap * (n - 1)) / n, y2 = y + H1 / 2 + gap + H2 / 2;
    const list = Array.isArray(mains) ? mains : [mains], wide = (W - gap * (list.length - 1)) / list.length;
    list.forEach((main, k) => this.mainButton(d, L, cx - W / 2 + wide / 2 + k * (wide + gap), y, wide, H1, main));
    row.forEach((r, k) => button(this, d, {
      x: cx - W / 2 + each / 2 + k * (each + gap), y: y2, w: each, h: H2, color: r.color as never, label: r.label, icon: r.icon,
      size: n === 3 ? (L ? 36 : 38) : (L ? 40 : 42), onClick: r.onClick,
    }));
  }

  private mainButton(d: C, L: boolean, cx: number, y: number, W: number, H1: number, main: MainButton) {
    button(this, d, { x: cx, y, w: W, h: H1, color: main.color as never, label: main.label, icon: main.icon, size: L ? 50 : 52, disabled: main.disabled, onClick: main.onClick });
    if (main.price !== undefined) {
      const bw = L ? 150 : 168, bh = L ? 54 : 60, bx = cx + W / 2 - bw * 0.42, by = y - H1 / 2 + bh * 0.1;
      darkPill(this, d, bx, by, bw, bh, 'gold');
      const coin = img(this, d, 0, by, 'icon_coin', undefined, bh * 0.62);
      const t = txt(this, d, 0, by, main.price.toLocaleString('en-US'), bh * 0.5, { ox: 0, color: main.disabled ? '#ff9aa8' : '#ffe27a' });
      const tot = coin.displayWidth + 8 + textW(t);
      coin.setX(bx - tot / 2 + coin.displayWidth / 2);
      t.setX(bx - tot / 2 + coin.displayWidth + 8 - 6);
    }
    if (main.badge) {
      const long = main.badge.length > 4; // 'FREE', or 1.3 'WATCH AD'
      const bw = (L ? 130 : 146) * (long ? 1.6 : 1), bh = L ? 54 : 60, bx = cx + W / 2 - (long ? bw / 2 - 12 : bw * 0.42), by = y - H1 / 2 + bh * 0.1;
      darkPill(this, d, bx, by, bw, bh, 'cyan');
      txt(this, d, bx, by, main.badge, bh * 0.52, { color: '#7dff6a', maxW: bw * 0.82 });
    }
  }

  /**
   * 1.3: the Coin revive, or once per run the same revive for a watched ad. 1.6 (owner's rule): the ad revive stands
   * alone, with no Coin price next to it; while the ad wait runs (now 0) it is greyed with "Next ad in m:ss".
   */
  private reviveButtons(cost: number): MainButton[] {
    if (test.noAds || !canAdRevive(this.run, platform.adsEnabled)) return [this.reviveButton(cost)];
    const wait = app.ads.wait.label();
    if (wait) this.tickAdWait();
    return [wait
      ? { color: 'cyan', label: wait, disabled: true, onClick: () => {} }
      : { color: 'cyan', label: 'Revive', icon: 'icon_play', badge: 'WATCH AD', onClick: () => this.adRevive() }];
  }

  /** 1.6: redraws the crash popup every second while the ad wait counts down (one timer at a time). */
  private adWaitTimer: Phaser.Time.TimerEvent | null = null;
  private tickAdWait() {
    if (this.adWaitTimer) return;
    const run = this.run;
    this.adWaitTimer = this.time.delayedCall(1000, () => {
      this.adWaitTimer = null;
      const k = this.top();
      if (this.run !== run || !this.here || (k !== 'crash' && k !== 'endless')) return;
      const stack = [...this.popupStack];
      this.popupLayer?.destroy();
      this.popupLayer = null;
      this.popupStack = [];
      for (const p of stack) this.showPopup(p.kind, p.data, true);
    });
  }

  /** 1.3: flies on only after an ad watched to the end, and only if this crash is still on screen. */
  private adRevive() {
    const run = this.run;
    const waiting = () => this.run === run && this.here && !!run.ship.crashed && (this.top() === 'crash' || this.top() === 'endless');
    void app.ads.revive(run, waiting, this.adLock, () => this.flyOn(), (line) => {
      const t = this.crashLine;
      if (!t?.scene) return;
      audio.play('deny');
      t.setText(line).setColor('#ffd36a').setScale(1);
      const room = frameOf(this).L ? 740 : 800;
      if (t.width - 16 > room) t.setScale(room / (t.width - 16));
    });
  }

  /** 1.0.6: pay for a revive and fly on from just before the crash. */
  /** 1.2: Revive, or Get Coins (opens the Coins window) when the coins aren't enough. */
  private reviveButton(cost: number) {
    return app.save.coins >= cost
      ? { color: 'cyan', label: 'Revive', icon: 'icon_play', price: cost, onClick: () => this.doRevive() }
      : { color: 'cyan', label: 'Get Coins', icon: 'icon_coin', price: cost, onClick: () => this.showPopup('coins') };
  }

  private doRevive(free = false) {
    if (free) {
      if (!this.run.continueFromCheckpoint()) return;
      platform.event('checkpoint_continue', { level: this.level });
    } else {
      if (!payRevive(app.save, this.run.revives) || !this.run.revive()) return;
      app.persist();
      platform.event('revive', { mode: this.mode, level: this.mode === 'endless' ? null : this.level, n: this.run.revives });
    }
    this.flyOn();
  }

  /** The ship is back (a checkpoint, a paid revive or 1.3 a watched ad): close the result popup and go on. */
  private flyOn() {
    this.warpCam = null;
    audio.play('pop');
    // Close the result popup and bring the ship back.
    this.popupLayer?.destroy(); this.popupLayer = null; this.popupStack = [];
    this.input2.blocked = false;
    this.outcome = null;
    this.ended = false;
    this.trailPts = [];
    this.respawnFx();
    this.hudRefs.coin?.set(app.save.coins);
    this.updateHint();
  }

  /** "Best" pill; for a new best it says so and shows the coins just earned. */
  private bestPill(d: C, cx: number, y: number, w: number, h: number, prefix: string, value: string, newBest: boolean, coins: number) {
    // 1.0.2: items are measured first and the pill grows to keep side padding around them.
    // 1.0.4: as in the designs, the word is light and the value bold and larger.
    const star = img(this, null, 0, y, 'icon_gold_star', undefined, h * 0.55);
    const pre = txt(this, null, 0, y, prefix, h * 0.42, { ox: 0, semi: true, color: newBest ? '#ffe9a8' : '#c9c2ff' });
    const t = txt(this, null, 0, y, value, h * 0.56, { ox: 0, color: newBest ? '#ffe27a' : '#ffffff' });
    let ct: Phaser.GameObjects.Text | null = null, ci: Phaser.GameObjects.Image | null = null;
    if (newBest && coins > 0) {
      ci = img(this, null, 0, y, 'icon_coin', undefined, h * 0.6);
      ct = txt(this, null, 0, y, `+${coins}`, h * 0.5, { ox: 0, color: '#ffe27a' });
    }
    const gap = h * 0.2, sep = h * 0.45;
    const total = star.displayWidth + gap + textW(pre) + gap * 0.8 + textW(t) + (ci && ct ? sep + ci.displayWidth + gap * 0.5 + textW(ct) : 0);
    darkPill(this, d, cx, y, Math.max(w, total + h * 1.7), h);
    let x = cx - total / 2;
    star.setX(x + star.displayWidth / 2); x += star.displayWidth + gap;
    pre.setX(x - 6); x += textW(pre) + gap * 0.8;
    t.setX(x - 6); x += textW(t) + sep;
    d.add([star, pre, t]);
    if (ci && ct) { ci.setX(x + ci.displayWidth / 2); x += ci.displayWidth + gap * 0.5; ct.setX(x - 6); d.add([ci, ct]); }
    if (newBest) this.tweens.add({ targets: t, scale: 1.08, duration: 400, yoyo: true, repeat: 2 });
  }

  /** Plays an effect strip once (ADD) and removes it. */
  /**
   * Phaser takes a sprite or particle emitter off the scene's update list when it is moved into a
   * container, so its animation or particles freeze. 1.0.3: put it back (found while building the
   * new explosion; the 1.0.1 crash burst, effect strips and waving flag showed only their first frame).
   */
  private keepUpdating(o: Phaser.GameObjects.GameObject) {
    if ('preUpdate' in o) this.sys.updateList.add(o);
  }

  private playFx(parent: C, x: number, y: number, anim: string, scale: number, at?: number) {
    const sp = this.add.sprite(x, y, ATLAS, `${anim}_0`).setBlendMode(Phaser.BlendModes.ADD).setScale(scale);
    if (at === undefined) parent.add(sp); else parent.addAt(sp, at);
    this.keepUpdating(sp);
    sp.play(anim);
    sp.once('animationcomplete', () => sp.destroy());
    return sp;
  }

  private confetti(P: C, f: Frame, L: boolean) {
    this.playFx(P, f.W / 2, f.oy + (L ? 420 : 760), 'level_burst', 2.4);
    const spots = L ? [[f.W / 2 - 520, f.oy + 380], [f.W / 2 + 520, f.oy + 380]] : [[f.W / 2 - 330, f.oy + 380], [f.W / 2 + 330, f.oy + 380]];
    for (const [x, y] of spots) {
      const c = this.add.image(x, y, ATLAS, 'level_complete_confetti').setScale(0.2).setAlpha(0);
      P.add(c);
      this.tweens.add({ targets: c, scale: L ? 1.05 : 0.95, alpha: 1, duration: 450, ease: 'Back.Out' });
      this.tweens.add({ targets: c, y: y + 12, angle: 6, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    for (let k = 0; k < 40; k++) {
      const b = this.add.image(f.W / 2 + (Math.random() - 0.5) * f.W * 0.5, f.oy + (L ? 200 : 520), ATLAS, CONFETTI[k % CONFETTI.length]).setAngle(Math.random() * 360).setScale(0.8);
      P.add(b);
      this.tweens.add({ targets: b, x: b.x + (Math.random() - 0.5) * 700, y: b.y + 300 + Math.random() * 600, angle: b.angle + 360, alpha: 0, duration: 1400 + Math.random() * 900, ease: 'Quad.Out', onComplete: () => b.destroy() });
    }
  }
}
