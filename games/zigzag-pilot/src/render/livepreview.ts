/**
 * Home preview (1.0.4): real gameplay instead of a picture. Real levels are drawn by the game's
 * own WorldView and flown by the real physics (Run) along each level's reference path, with the
 * in-game ship, smooth turns (ShipTurn), engine glow and trail. Everything is drawn into a render
 * texture each frame, whose corners are erased round to sit inside the neon border.
 * The levels loop: 5 → 12, then again.
 */
import Phaser from 'phaser';
import { PX } from './textures';
import { WorldView } from './worldview';
import { SpriteTrail } from './trail';
import { NOZZLE, ShipTurn } from './shipturn';
import { shipFrame } from './frames';
import { ATLAS } from '../ui/kit';
import { Run } from '../engine/run';
import { GridWorld } from '../engine/world';
import { LEVELS } from '../levels';
import type { ShipId } from '../engine/ships';
import { type ClipId, makeClip } from './demos';
import type { Ring } from '../engine/world';

const LOOP = [5, 6, 7, 8, 9, 10, 11, 12];
/** The ship is drawn 1.1 tiles wide in play (180 px hull in a 256 px frame). */
const SHIP_SCALE = (1.1 * PX) / 180;

export class LivePreview {
  readonly rt: Phaser.GameObjects.RenderTexture;
  private wc!: Phaser.GameObjects.Container;
  private view!: WorldView;
  private run!: Run;
  private ship!: Phaser.GameObjects.Image;
  private glow!: Phaser.GameObjects.Image;
  private trail!: SpriteTrail;
  private pts: { x: number; y: number }[] = [];
  private turn = new ShipTurn();
  private bg: Phaser.GameObjects.Image;
  private corners: Phaser.GameObjects.Image[] = [];
  private zoom: number;
  private camY = 0;
  private loop = 0;
  private wait = 0;
  /** Seconds since this level started (the ship pops out of the start portal). */
  private age = 0;
  /** 1.1 How to Play: the finger right now (for the HOLD light), and the clip's state. */
  held = false;
  private retry = false;
  private cpClip = false;
  private camX = 0;
  private fx!: Phaser.GameObjects.Container;

  constructor(private sc: Phaser.Scene, parent: Phaser.GameObjects.Container, x: number, y: number, private w: number, private h: number, private shipId: ShipId, private clip?: ClipId) {
    this.rt = sc.add.renderTexture(x, y, Math.round(w), Math.round(h));
    parent.add(this.rt);
    // About 7.5 tiles of corridor height fit the card (a clip shows its whole corridor).
    this.zoom = h / ((clip ? makeClip(clip).rows + 0.6 : 7.5) * PX);
    const L = w > h * 1.6;
    // Not on the display list: these are only drawn into the render texture.
    this.bg = new Phaser.GameObjects.Image(sc, 0, 0, L ? 'space_far_L' : 'space_far_P');
    this.bg.setOrigin(0.5).setPosition(w / 2, h / 2).setScale(Math.max(w / this.bg.width, h / this.bg.height) * 1.6);
    for (let k = 0; k < 4; k++) {
      const c = new Phaser.GameObjects.Image(sc, 0, 0, ATLAS, 'preview_corner');
      c.setOrigin(0, 0).setRotation((k * Math.PI) / 2);
      c.setPosition(k === 0 || k === 3 ? 0 : w, k < 2 ? 0 : h);
      this.corners.push(c);
    }
    this.start();
  }

  private start() {
    this.wc?.destroy();
    this.view?.destroy();
    let world: GridWorld;
    if (this.clip) {
      const c = makeClip(this.clip);
      world = c.world;
      this.run = new Run('classic', world, 1);
      this.retry = false;
      this.cpClip = !!c.checkpoint;
      this.run.heldAt = (sx: number) => (this.held = c.heldAt(sx, this.retry));
    } else {
      const lv = LEVELS[LOOP[this.loop % LOOP.length] - 1];
      this.loop++;
      world = new GridWorld(lv);
      this.run = new Run('classic', world, lv.id);
      const sol = lv.solution!;
      this.run.heldAt = (sx: number) => { let held = sol.held0; for (const t of sol.toggles) { if (sx >= t - 1e-7) held = !held; else break; } return held; };
    }
    this.run.update(0, true, true); // the first press starts the run
    const sc = this.sc;
    this.wc = new Phaser.GameObjects.Container(sc, 0, 0);
    const tiles = sc.add.container(0, 0);
    const actors = sc.add.container(0, 0);
    this.wc.add([tiles, actors]);
    this.view = new WorldView(sc, world, tiles);
    const trailLayer = sc.add.container(0, 0);
    this.trail = new SpriteTrail(sc, trailLayer, 0.7, 50);
    this.glow = sc.add.image(0, 0, ATLAS, 'trail_head').setBlendMode(Phaser.BlendModes.ADD).setScale(1.2).setAlpha(0.7);
    this.ship = sc.add.image(0, 0, ATLAS, shipFrame(this.shipId, 'slide')).setScale(SHIP_SCALE);
    this.fx = sc.add.container(0, 0);
    actors.add([trailLayer, this.glow, this.ship, this.fx]);
    this.pts = [];
    this.camX = -1;
    this.turn.snap(ShipTurn.target(this.run.ship.vy, this.run.ship.steep));
    this.camY = this.view.py(this.run.ship.y);
    this.age = 0;
  }

  update(dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.1);
    const s = this.run.ship;
    if (this.run.over) {
      // Fly a moment through the portal (or after a crash), then again from the start.
      this.wait += dt;
      if (s.crashed && this.wait < dt * 1.5) this.flash(s.x, s.y, 0xff7a3a, 1.2);
      if (s.crashed && this.cpClip && this.run.canCheckpoint && this.wait > 0.75) {
        // The Checkpoint page: back at the ring for free, then past the mine.
        this.wait = 0;
        this.run.continueFromCheckpoint();
        this.retry = true;
        this.view.syncRings(this.run.ship.used);
        this.pts = [];
        this.age = 0;
        this.run.update(0, true, true);
        return;
      }
      if (this.wait > (s.crashed ? 1.1 : 0.6)) { this.wait = 0; this.start(); return; }
    } else for (const e of this.run.update(dt, true, false)) {
      if (e.type === 'ring') { this.view.ringUsed(e.ring); this.ringFx(e.ring); } // 1.0.7
      if (e.type === 'warpOut') { this.pts = []; this.age = 0; this.flash(e.ring.x, e.ring.y, 0x40e8ff, 0.9); }
    }
    const x = this.view.px(s.x), y = this.view.py(s.y);
    this.turn.step(ShipTurn.target(s.vy, s.steep), dt);
    const [fx, fy] = this.turn.flex();
    // Out of the start portal at the beginning, into the finish portal at the end.
    this.age += dt;
    const u = Math.min(1, this.age / 0.3), pop = this.run.over ? Math.max(0, 1 - this.wait / 0.22) : 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2);
    const k = SHIP_SCALE * Math.max(0.01, pop);
    const hidden = !!s.crashed || this.run.warpT > 0;
    this.ship.setPosition(x, y).setRotation(this.turn.ang).setScale(k * fx, k * fy).setVisible(!hidden);
    this.glow.setVisible(pop > 0.3 && !hidden);
    const n = (NOZZLE[this.shipId] / 2) * SHIP_SCALE;
    this.glow.setPosition(x + n * Math.cos(this.turn.ang), y + n * Math.sin(this.turn.ang));
    // Trail: turning points plus the ship, like Play.
    const head = { x: s.x, y: s.y }, pts = this.pts, m = pts.length;
    if (m >= 2) {
      const a = pts[m - 2], b = pts[m - 1];
      if (Math.abs((b.x - a.x) * (head.y - b.y) - (b.y - a.y) * (head.x - b.x)) < 1e-6) pts[m - 1] = head; else pts.push(head);
    } else pts.push(head);
    const len = 4.5, tailX = s.x - len;
    while (pts.length > 2 && pts[1].x < tailX) pts.shift();
    this.trail.draw(pts.map((p) => ({ x: this.view.px(p.x), y: this.view.py(p.y) })), this.view.px(tailX), len * PX);
    // Camera: the ship a third in from the left; height follows it smoothly inside the world.
    const z = this.zoom, viewH = this.h / z, worldH = this.view.H * PX;
    let ty = y;
    ty = viewH >= worldH ? worldH / 2 : Math.max(viewH / 2, Math.min(worldH - viewH / 2, ty));
    this.camY += (ty - this.camY) * (1 - Math.exp(-dt * 4));
    // The camera eases (a warp glides it ahead during the pause).
    const target = x + (this.w / z) * 0.17;
    if (this.camX < 0) this.camX = target;
    this.camX += (target - this.camX) * (1 - Math.exp(-dt * (this.run.warpT > 0 ? 4 : 40)));
    const camX = this.camX;
    this.view.update((camX - this.w / z / 2) / PX - 1, (camX + this.w / z / 2) / PX + 1, dt);
    this.wc.setScale(z).setPosition(this.w / 2 - camX * z, this.h / 2 - this.camY * z);
    // Draw: background, world, then round the corners.
    const rt = this.rt;
    rt.clear();
    rt.fill(0x12063c);
    rt.draw(this.bg);
    rt.draw(this.wc);
    rt.erase(this.corners);
    rt.render();
  }

  /** 1.1: a burst where something happened (in world units). */
  private flash(x: number, y: number, tint: number, size: number) {
    const sc = this.sc, ADD = Phaser.BlendModes.ADD;
    const f = sc.add.image(this.view.px(x), this.view.py(y), ATLAS, 'fx_flare').setBlendMode(ADD).setTint(tint).setScale(0.2);
    const r = sc.add.image(f.x, f.y, ATLAS, 'fx_ring').setBlendMode(ADD).setTint(tint).setScale(0.3);
    this.fx.add([r, f]);
    sc.tweens.add({ targets: f, scale: size, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => f.destroy() });
    sc.tweens.add({ targets: r, scale: size * 1.2, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }
  private ringFx(g: Ring) {
    const tint = { reverse: 0xff6fe0, boost: 0xffc83d, steep: 0xff6a5a, bonus: 0xffd34a, checkpoint: 0x7dff6a, warpIn: 0xb48cff, warpOut: 0x40e8ff }[g.kind];
    this.flash(g.x, g.y, tint, g.kind === 'bonus' ? 1.4 : 1);
    if (g.kind === 'bonus') {
      const t = this.sc.add.text(this.view.px(g.x), this.view.py(g.y) - 60, '+5', { fontFamily: 'Baloo 2', fontSize: '72px', fontStyle: '800', color: '#ffe27a', stroke: '#5a2a00', strokeThickness: 9 }).setOrigin(0.5);
      this.fx.add(t);
      this.sc.tweens.add({ targets: t, y: t.y - 80, alpha: 0, delay: 350, duration: 500, onComplete: () => t.destroy() });
    }
  }

  destroy() {
    this.wc?.destroy();
    this.view?.destroy();
    this.bg.destroy();
    for (const c of this.corners) c.destroy();
    this.rt.destroy();
  }
}
