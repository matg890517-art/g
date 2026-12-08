import Phaser from 'phaser';
import type { GameState } from '../rules/engine';
import { FlowerFx } from './flowerFx';
import { BugHead, HEAD_UNITS } from './BugHead';

/** Board art pitch in the locked design. tray.png pixels are drawn at this pitch. */
const DESIGN_PITCH = 114.8;
/**
 * tray.png (984x926, rebuilt by tools/clean-art.py): its tan hole is x 76-893, y 48-850 with 18 px round corners
 * inside a 15 px lip. TRAY_GRID is where the grid sits: 4 px inside the hole on every side. TRAY_SLICE are the
 * 9-slice corner sizes: big enough to hold each round corner and its lip whole, so stretching never bends them.
 */
const TRAY_GRID = { l: 80, r: 94, t: 52, b: 79 };
const TRAY_SLICE = { l: 100, r: 114, t: 72, b: 99 };
/**
 * The head (since 1.3.5) is BugHead: the face drawn as SVG parts, animated (antennae, blinking, happy, sad). It sits
 * on the green head tile (current_block), its antennae rising into the cell above. 1.3.0-1.3.4 used ui/mascot.png,
 * a picture of the head with its own green block.
 */
const VARIANTS: Record<string, string[]> = {
  wall: ['wall_block', 'wall_block_1', 'wall_block_2', 'wall_block_3', 'wall_block_4', 'wall_block_5', 'wall_block_6'],
  body: ['body_block', 'body_block_1', 'body_block_2', 'body_block_3', 'body_block_4', 'body_block_5', 'body_block_6'],
  floor: ['floor_tile', 'floor_tile_1', 'floor_tile_2', 'floor_tile_3', 'floor_tile_4', 'floor_tile_5'],
};

/**
 * One square sprite per cell on an integer pixel grid, every tile drawn at exactly the cell size.
 * Every tile (wall, body, floor, start, current) is the same tight rounded pillow (inset 1px, radius 18/160) with
 * a soft warm shadow baked inside its own square. ONE warm bed colour lies under the whole grid, so mid-edges are
 * a thin line and each 4-way shows a small warm diamond (bed + the four pillows' shadows), as in the locked
 * design. No per-type grout, no connector parts.
 */
export class BoardView {
  root: Phaser.GameObjects.Container;
  private cells: Phaser.GameObjects.Image[][] = [];
  private head!: BugHead;
  private cell = 64;
  private ox = 0;
  private oy = 0;
  /** Flower effects when the bug moves, stops and wins. */
  readonly fx: FlowerFx;

  /** `animatedHead`: false for still boards (none yet; every board animates). */
  constructor(private scene: Phaser.Scene, private animatedHead = true) {
    this.root = scene.add.container(0, 0);
    this.fx = new FlowerFx(scene);
  }

  static cellSize(w: number, h: number, maxW: number, maxH: number, cap = 150) {
    return Math.max(24, Math.floor(Math.min(cap, maxW / w, maxH / h)));
  }

  layout(cx: number, cy: number, maxW: number, maxH: number, state: GameState, cap = 150) {
    this.root.removeAll(true);
    this.cells = [];
    const { h, w } = state.board;
    const cell = BoardView.cellSize(w, h, maxW, maxH, cap);
    this.cell = cell;
    const bw = w * cell;
    const bh = h * cell;
    this.ox = Math.round(cx - bw / 2);
    this.oy = Math.round(cy - bh / 2);
    // Mossy stone tray from the art pack, 9-sliced to the board and scaled with the cell size.
    const s = cell / DESIGN_PITCH;
    const tray = this.scene.add.nineslice(this.ox - TRAY_GRID.l * s, this.oy - TRAY_GRID.t * s, 'tray', undefined,
      bw / s + TRAY_GRID.l + TRAY_GRID.r, bh / s + TRAY_GRID.t + TRAY_GRID.b, TRAY_SLICE.l, TRAY_SLICE.r, TRAY_SLICE.t, TRAY_SLICE.b);
    tray.setOrigin(0, 0).setScale(s);
    this.root.add(tray);

    // ONE warm bed under the whole grid (stays just clear of the outer rounded corners, which show the tray lip).
    const m = Math.round((cell * 6) / 160);
    const bed = this.scene.add.image(this.ox + m, this.oy + m, 'grout_bed').setOrigin(0, 0).setDisplaySize(bw - 2 * m, bh - 2 * m);
    this.root.add(bed);
    for (let r = 0; r < h; r++) {
      this.cells[r] = [];
      for (let c = 0; c < w; c++) {
        const img = this.scene.add.image(this.ox + c * cell, this.oy + r * cell, 'floor_tile').setOrigin(0, 0);
        this.root.add(img);
        this.cells[r][c] = img;
      }
    }
    this.head = new BugHead(this.scene, 0, 0, this.animatedHead);
    this.root.add(this.head);
    this.refresh(state);
  }

  private keyFor(kind: 'wall' | 'body' | 'floor', r: number, c: number) {
    const v = VARIANTS[kind];
    return v[((r * 7 + c * 13 + r * c) >>> 0) % v.length];
  }

  private setCell(img: Phaser.GameObjects.Image, key: string, _isFloor: boolean) {
    img.setTexture(key);
    img.setDisplaySize(this.cell, this.cell);
  }

  private paint(state: GameState, r: number, c: number, headHere: boolean) {
    const img = this.cells[r][c];
    if (state.board.kind[r][c] === 'wall') return this.setCell(img, this.keyFor('wall', r, c), false);
    const isStart = r === state.board.start.r && c === state.board.start.c;
    if (headHere) return this.setCell(img, 'current_block', false);
    if (state.filled[r][c] && isStart) return this.setCell(img, 'start_block', false);
    if (state.filled[r][c]) return this.setCell(img, this.keyFor('body', r, c), false);
    this.setCell(img, this.keyFor('floor', r, c), true);
  }

  refresh(state: GameState) {
    for (let r = 0; r < state.board.h; r++) {
      for (let c = 0; c < state.board.w; c++) this.paint(state, r, c, r === state.head.r && c === state.head.c);
    }
    const p = this.cellCenter(state.head.r, state.head.c);
    this.head.setPosition(p.x, p.y).setScale(this.cell / HEAD_UNITS);
    this.root.bringToTop(this.head);
  }

  /** Centre of the board in root-container coordinates. */
  get center() {
    return { x: this.ox + (this.cells[0]?.length ?? 0) * this.cell / 2, y: this.oy + this.cells.length * this.cell / 2 };
  }
  get cellSize() { return this.cell; }
  get headSprite() { return this.head; }

  /** Petals out of the head toward a blocked direction. */
  bumpFx(dx: number, dy: number) {
    this.fx.puff(this.head.x, this.head.y, this.cell, dx, dy);
  }

  /**
   * Win celebration ON the board: a pop + sheen ripple runs out from the head through every filled block,
   * sparkles twinkle on the path and the bug hops. Resolves when the ripple has reached the far end.
   */
  celebrate(state: GameState): Promise<void> {
    const { head } = state;
    const filled: { r: number; c: number; d: number }[] = [];
    for (let r = 0; r < state.board.h; r++) for (let c = 0; c < state.board.w; c++) {
      if (state.filled[r][c]) filled.push({ r, c, d: Math.abs(r - head.r) + Math.abs(c - head.c) });
    }
    const step = 70;
    let maxD = 0;
    for (const f of filled) {
      maxD = Math.max(maxD, f.d);
      const img = this.cells[f.r][f.c];
      const p = this.cellCenter(f.r, f.c);
      img.setOrigin(0.5).setPosition(p.x, p.y);
      const s0 = img.scaleX;
      this.scene.tweens.add({ targets: img, scaleX: s0 * 1.16, scaleY: s0 * 1.16, yoyo: true, duration: 150, delay: f.d * step, ease: 'Quad.easeOut' });
      const glow = this.scene.add.image(p.x, p.y, 'glow_soft').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      glow.setDisplaySize(this.cell * 1.5, this.cell * 1.5);
      this.root.add(glow);
      this.scene.tweens.add({ targets: glow, alpha: 0.9, yoyo: true, duration: 170, delay: f.d * step, onComplete: () => glow.destroy() });
      const sp = this.scene.add.image(p.x + (((f.r * 7 + f.c * 3) % 5) - 2) * this.cell * 0.12, p.y - this.cell * 0.18, 'sparkle').setScale(0);
      this.root.add(sp);
      const ss = (this.cell * 0.55) / Math.max(sp.width, sp.height);
      this.scene.tweens.add({ targets: sp, scale: ss, angle: 90, yoyo: true, duration: 260, delay: f.d * step + 60, ease: 'Back.easeOut', onComplete: () => sp.destroy() });
      if ((f.r * 5 + f.c * 3) % 2 === 0) this.scene.time.delayedCall(f.d * step, () => this.fx.bloom(p.x, p.y, this.cell));
    }
    const cols = this.cells[0]?.length ?? 0;
    this.fx.shower(this.ox, this.oy, cols * this.cell, this.cells.length * this.cell, this.cell);
    this.root.bringToTop(this.head);
    this.head.happy(Infinity);   // stays happy on the board behind Level Complete
    const hy = this.head.y; const hs = this.head.scaleY;
    this.scene.tweens.chain({
      targets: this.head,
      tweens: [
        { scaleY: hs * 0.86, duration: 90, ease: 'Quad.easeOut' },
        { y: hy - this.cell * 0.55, scaleY: hs * 1.08, duration: 200, ease: 'Quad.easeOut' },
        { y: hy, scaleY: hs, duration: 200, ease: 'Quad.easeIn' },
        { y: hy - this.cell * 0.3, duration: 150, ease: 'Quad.easeOut' },
        { y: hy, duration: 150, ease: 'Quad.easeIn' },
      ],
    });
    return new Promise((resolve) => this.scene.time.delayedCall(Math.max(800, maxD * step + 320), () => resolve()));
  }

  cellCenter(r: number, c: number) {
    return { x: this.ox + c * this.cell + this.cell / 2, y: this.oy + r * this.cell + this.cell / 2 };
  }

  async animateSlide(path: { r: number; c: number }[], state: GameState, msPer = 80): Promise<void> {
    const from = state.history[state.history.length - 1]?.headBefore ?? null;
    if (path.length) {   // antennae lean back against the movement
      const a = from ?? path[0]; const b = path[path.length - 1];
      this.head.lean(Math.sign(b.c - a.c), Math.sign(b.r - a.r));
    }
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      const { x, y } = this.cellCenter(p.r, p.c);
      // the cell the head is leaving becomes body as the head moves off it
      const prev = i === 0 ? from : path[i - 1];
      if (prev) this.paint(state, prev.r, prev.c, false);
      this.paint(state, p.r, p.c, true);
      this.root.bringToTop(this.head);
      // flowers: one blooms on the block the bug just filled (not the one it started on), petals fly off behind it
      if (prev) {
        const q = this.cellCenter(prev.r, prev.c);
        if (i > 0) this.fx.bloom(q.x, q.y, this.cell);
        this.fx.petals(q.x, q.y, this.cell, Math.sign(p.c - prev.c), Math.sign(p.r - prev.r), 5);
      }
      await new Promise<void>((resolve) => {
        this.scene.tweens.add({ targets: this.head, x, y, duration: msPer, ease: 'Sine.easeOut', onComplete: () => resolve() });
      });
    }
    this.refresh(state);
    const end = path[path.length - 1];
    if (end) { const q = this.cellCenter(end.r, end.c); this.fx.burst(q.x, q.y, this.cell, 10); }
  }
}
