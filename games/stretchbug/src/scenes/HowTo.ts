import Phaser from 'phaser';
import { FONT, NAVY } from '../ui/theme';
import { addBg, button, dim, label, slice } from '../ui/widgets';
import { getProgress, saveProgress } from '../save';
import { BoardView } from '../game/BoardView';
import { Dir, applySlide, freshState, parseLevel } from '../rules/engine';
import { tester } from '../tester';

/**
 * The pictures are drawn live from real board states (they used to be painted PNGs with a cut-off tray and an
 * impossible stuck position). Page 4 is a true stuck: after R, U, L the top-right block can't be reached.
 */
const BOARDS: { rows: string[]; moves: Dir[]; arrow?: { r: number; c: number } }[] = [
  { rows: ['#####', 'S...#', '#####'], moves: [], arrow: { r: 1, c: 2 } },
  { rows: ['#####', 'S...#', '#####'], moves: ['R'] },
  { rows: ['####', '#..#', '#S.#', '####'], moves: ['R', 'U', 'L'] },
  { rows: ['#####', '#...#', '#S.##', '#####'], moves: ['R', 'U', 'L'] },
];

const PAGES = [
  'Swipe or use the arrow keys to slide Stretchbug in a straight line.',
  'The head stops before a wall, the board edge, or its own body.',
  'Every block it slides over turns green. Fill every floor block to win!',
  'Stuck? The level starts again. Undo a slide (10 Coins) before you get boxed in. No Hint or Undo, within 3 tries = 3 stars!',
];

export class HowTo extends Phaser.Scene {
  private page = 0;
  constructor() { super('HowTo'); }
  /** from: 'Play' = opened from Pause (goes back to the level), 'first' = before the very first level, else Home. */
  create(data: { from?: string }) {
    tester.applySpeed(this);
    const from = data?.from ?? 'Home';
    this.page = 0;
    const land = this.scale.width >= this.scale.height;
    addBg(this, land);
    dim(this);
    const W = this.scale.width / 2; const H = this.scale.height / 2;
    const pw = land ? 900 : 860; const ph = land ? 900 : 1180;
    slice(this, W, H + 20, 'popup_frame', pw, ph);
    slice(this, W, H - ph / 2 + 30, 'hud_panel_wide', 480, 116);
    label(this, W, H - ph / 2 + 26, 'How to Play', 54);
    const board = new BoardView(this);
    let extras: Phaser.GameObjects.GameObject[] = [];
    const draw = (i: number) => {
      extras.forEach((o) => o.destroy()); extras = [];
      const b = BOARDS[i];
      const st = freshState(parseLevel(b.rows));
      for (const d of b.moves) applySlide(st, d);
      board.layout(W, H - (land ? 95 : 125), land ? 400 : 470, land ? 300 : 380, st, 110);
      if (b.arrow) {
        const p = board.cellCenter(b.arrow.r, b.arrow.c);
        const a = this.add.image(p.x, p.y, 'howto_arrow').setDepth(5);
        a.setScale((board.cellSize * 0.85) / a.width);
        this.tweens.add({ targets: a, x: p.x + board.cellSize * 0.18, yoyo: true, repeat: -1, duration: 520, ease: 'Sine.easeInOut' });
        extras.push(a);
      }
      if (st.stuck) {   // a worried little wiggle
        const h = board.headSprite;
        h.sad();
        const tw = this.tweens.add({ targets: h, angle: { from: -7, to: 7 }, yoyo: true, repeat: -1, duration: 160, repeatDelay: 900 });
        extras.push({ destroy: () => { tw.stop(); h.setAngle(0); } } as unknown as Phaser.GameObjects.GameObject);
      }
    };
    const body = this.add.text(W, H + (land ? 190 : 240), PAGES[0], {
      fontFamily: FONT, fontSize: land ? '36px' : '40px', color: NAVY, fontStyle: '700',
      wordWrap: { width: pw - 160 }, align: 'center',
    }).setOrigin(0.5);
    const dots: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < PAGES.length; i++) dots.push(this.add.image(W + (i - 1.5) * 44, H + (land ? 270 : 360), 'dot_inactive').setDisplaySize(30, 30));
    const setPage = (n: number) => {
      this.page = (n + PAGES.length) % PAGES.length;
      body.setText(PAGES[this.page]);
      draw(this.page);
      dots.forEach((d, i) => d.setTexture(i === this.page ? 'dot_active' : 'dot_inactive').setDisplaySize(30, 30));
    };
    setPage(0);
    const by = H + ph / 2 - (land ? 90 : 110);
    button(this, { x: W - 220, y: by, w: 150, h: 136, icon: 'icon_back', onClick: () => setPage(this.page - 1) });
    button(this, { x: W + 220, y: by, w: 150, h: 136, icon: 'icon_next', onClick: () => setPage(this.page + 1) });
    button(this, {
      x: W, y: by, w: 150, h: 136, texture: 'btn_lime_normal', pressed: 'btn_lime_pressed', icon: 'icon_close',
      onClick: async () => {
        const p = getProgress(); p.howtoSeen = true; await saveProgress(p);
        this.scene.start(from === 'Play' || from === 'first' ? 'Play' : 'Home');
      },
    });
  }
}
