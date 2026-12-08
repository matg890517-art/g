// The board (requirements doc "Board"): 15x15 cells of 64 px in board space (960 x 960), built from
// the board sheet: plain cells, coloured start squares with arrows, stars, home columns, entry
// arrows, the four bases and the centre triangles. Tokens live in their own layer, sorted by depth.

import Phaser from 'phaser';
import {
  FINISH, IN_BASE, LAST_LOOP_STEP, PATHS, SEATS, STAR_STEP, cellKey, type Seat,
} from '../rules/board';
import { COLOUR_KEYS } from '../rules/board';

export const CELL = 64;
export const BOARD = CELL * 15;

/** Centre of a cell in board space. */
export const cellXY = (c: number, r: number) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 });

/** Base origin (top-left cell) per seat. */
const BASE_ORIGIN: [number, number][] = [[0, 9], [0, 0], [9, 0], [9, 9]];
/**
 * Slot circles of the base art, as fractions of the base size (measured from base_*.png). The doc's slot
 * cells (BASE_SLOTS) share the same centre but sit closer together than the art's circles.
 */
const SLOT_FR: [number, number][] = [[0.306, 0.3], [0.7, 0.3], [0.306, 0.695], [0.7, 0.695]];

/** Rotation that turns a right-pointing arrow along each colour's direction. */
const ARROW_ANGLE = (seat: Seat) => seat * 90 - 90;

export class BoardView extends Phaser.GameObjects.Container {
  private cells: Phaser.GameObjects.Container;
  readonly tokens: Phaser.GameObjects.Container;
  readonly fx: Phaser.GameObjects.Container;
  /** Board-space positions of every base slot (seat, slot). */
  readonly slots: { x: number; y: number }[][];

  /** `used` = seats in this match; the bases of the others are drawn faded (2 and 3 players). */
  constructor(scene: Phaser.Scene, used: readonly Seat[] = SEATS) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.cells = scene.add.container(0, 0);
    this.tokens = scene.add.container(0, 0);
    this.fx = scene.add.container(0, 0);

    const pad = 18;
    const frame = scene.add.nineslice(BOARD / 2, BOARD / 2, 'board_frame', undefined, BOARD + pad * 2, BOARD + pad * 2, 40, 40, 40, 40);
    const plate = scene.add.graphics();
    plate.fillStyle(0xffffff, 1).fillRoundedRect(-pad + 6, -pad + 6, BOARD + pad * 2 - 12, BOARD + pad * 2 - 12, 30);
    const shadow = scene.add.graphics();
    shadow.fillStyle(0x0a2a55, 0.28).fillRoundedRect(-pad, -pad + 14, BOARD + pad * 2, BOARD + pad * 2, 36);
    const statics = scene.add.container(0, 0, [shadow, plate, frame, this.cells]);

    // Every square of the loop, then the special ones on top.
    const special = new Map<string, Phaser.GameObjects.Image>();
    const put = (c: number, r: number, key: string, angle = 0) => {
      const { x, y } = cellXY(c, r);
      const img = scene.add.image(x, y, key).setDisplaySize(CELL - 2, CELL - 2).setAngle(angle);
      const k = `${c},${r}`;
      special.get(k)?.destroy();
      special.set(k, img);
      this.cells.add(img);
      return img;
    };
    for (let s = 0; s <= LAST_LOOP_STEP; s++) {
      for (const seat of SEATS) {
        const [c, r] = PATHS[seat][s];
        if (!special.has(`${c},${r}`)) put(c, r, 'cell_plain');
      }
    }
    for (const seat of SEATS) {
      const col = COLOUR_KEYS[seat];
      for (let s = 51; s < FINISH; s++) put(PATHS[seat][s][0], PATHS[seat][s][1], `home_${col}`);
      put(PATHS[seat][0][0], PATHS[seat][0][1], `start_${col}`, ARROW_ANGLE(seat));
      put(PATHS[seat][STAR_STEP][0], PATHS[seat][STAR_STEP][1], 'cell_star_safe');
      put(PATHS[seat][LAST_LOOP_STEP][0], PATHS[seat][LAST_LOOP_STEP][1], 'cell_entry_arrow', ARROW_ANGLE(seat));
      // Base
      const [bc, br] = BASE_ORIGIN[seat];
      const base = scene.add.image(bc * CELL + CELL * 3, br * CELL + CELL * 3, `base_${col}`).setDisplaySize(CELL * 6 - 6, CELL * 6 - 6);
      if (!used.includes(seat)) base.setAlpha(0.28);
      this.cells.add(base);
    }
    const centre = scene.add.image(BOARD / 2, BOARD / 2, 'centre_triangles').setDisplaySize(CELL * 3, CELL * 3);
    this.cells.add(centre);

    // The board never changes: bake it into one texture (one draw call instead of ~240 sprites).
    const M = 40;
    const rt = scene.add.renderTexture(-M, -M, BOARD + M * 2, BOARD + M * 2).setOrigin(0);
    rt.draw(statics, M, M);
    rt.render();
    statics.destroy();
    this.add([rt, this.tokens, this.fx]);

    this.slots = SEATS.map((seat) => {
      const [bc, br] = BASE_ORIGIN[seat];
      return SLOT_FR.map(([fx, fy]) => ({ x: bc * CELL + 3 + fx * (CELL * 6 - 6), y: br * CELL + 3 + fy * (CELL * 6 - 6) }));
    });
  }

  /** Board-space point of a token's step (base slot, path cell, or spot in its centre triangle). */
  spot(seat: Seat, token: number, step: number): { x: number; y: number } {
    if (step === IN_BASE) return this.slots[seat][token];
    if (step >= FINISH) return finishSpot(seat, token);
    const [c, r] = PATHS[seat][step];
    return cellXY(c, r);
  }

  key(seat: Seat, step: number) {
    if (step === IN_BASE || step >= FINISH) return null;
    return cellKey(PATHS[seat][step]);
  }
}

/** Four spots inside each colour's centre triangle (Red bottom, Green left, Yellow top, Blue right). */
function finishSpot(seat: Seat, token: number) {
  const cx = BOARD / 2;
  const cy = BOARD / 2;
  const along = (token - 1.5) * 26; // spread across the triangle
  const depth = CELL * 0.95;          // from the centre towards the colour's side
  switch (seat) {
    case 0: return { x: cx + along, y: cy + depth };
    case 1: return { x: cx - depth, y: cy + along };
    case 2: return { x: cx - along, y: cy - depth };
    default: return { x: cx + depth, y: cy - along };
  }
}
