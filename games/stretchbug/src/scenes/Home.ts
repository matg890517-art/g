import Phaser from 'phaser';
import { FlowerFx } from '../game/flowerFx';
import { app } from '../app';
import { startMusic, resumeAudio } from '../audio';
import { getProgress } from '../save';
import { LEVEL_COUNT, levelById } from '../rules/levels';
import { applySlide, freshState, parseLevel } from '../rules/engine';
import { stuckLine } from '../rules/solver';
import { BoardView } from '../game/BoardView';
import { addBg, button, label, slice } from '../ui/widgets';
import { coinPill, openCoinShop } from '../ui/coins-ui';
import { tester } from '../tester';

export class Home extends Phaser.Scene {
  constructor() { super('Home'); }
  create() {
    tester.applySpeed(this);
    resumeAudio();
    startMusic('menu');
    const land = this.scale.width >= this.scale.height;
    app.land = land;
    app.resume = null;   // a level left from Pause > Home is over
    addBg(this, land);
    FlowerFx.ambient(this, 380);
    const W = this.scale.width;
    const wm = this.add.image(W / 2, land ? 175 : 255, 'wordmark_stretchbug');
    wm.setScale((land ? 900 : 940) / wm.width);
    this.tweens.add({ targets: wm, y: wm.y - 8, yoyo: true, repeat: -1, duration: 1600, ease: 'Sine.easeInOut' });

    this.demo(land ? 610 : W / 2, land ? 650 : 790, land ? 520 : 580, land ? 480 : 520);

    const p = getProgress();
    app.levelId = Math.min(p.unlocked, LEVEL_COUNT);
    coinPill(this, land ? W - 190 : W - 170, land ? 70 : 64, () => openCoinShop(this), 300, 96);

    const bx = land ? 1340 : W / 2;
    const y0 = land ? 470 : 1260;
    const gap = land ? 136 : 150;
    const bw = land ? 520 : 620;
    button(this, {
      x: bx, y: y0, w: bw + 40, h: 150,
      texture: 'btn_pill_lime_normal', pressed: 'btn_pill_lime_pressed',
      icon: 'icon_play', text: 'Play', textSize: 60,
      // the very first time, How to Play comes first and leads into the level
      onClick: () => this.scene.start(getProgress().howtoSeen ? 'Play' : 'HowTo', { from: 'first' }),
    });
    const items: [string, string, () => void][] = [
      ['icon_levels', 'Level Select', () => this.scene.start('LevelSelect')],
      ['icon_book', 'How to Play', () => this.scene.start('HowTo')],
      ['icon_gear', 'Settings', () => this.scene.start('Settings', { from: 'Home' })],
    ];
    items.forEach(([icon, text, fn], i) => button(this, {
      x: bx, y: y0 + 40 + gap * (i + 1) - 20, w: bw, h: 116,
      texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed',
      icon, text, textSize: 44, onClick: fn,
    }));
  }

  /**
   * Live demo board (replaces the old static picture): the bug plays real solutions of 7x7 levels in a loop,
   * with the same flower effects as in play. On levels 21, 24 and 27 it first tries a wrong line that ends stuck
   * (a "Stuck!" bubble, then the board resets), so the loop shows 3 stucks and the answer is not just handed over.
   * Levels 6, 7 and 8 have no or only long wrong lines (6 and 7 can't get stuck), so they are solved straight.
   * It takes no input and stops when Home closes.
   */
  private demo(cx: number, cy: number, maxW: number, maxH: number) {
    const ids = [7, 21, 8, 24, 6, 27];
    const STUCK_FIRST = new Set([21, 24, 27]);
    const board = new BoardView(this);
    let alive = true;
    this.events.once('shutdown', () => { alive = false; });
    const wait = (ms: number) => new Promise<void>((r) => this.time.delayedCall(ms, r));
    let k = Math.floor(Math.random() * ids.length);
    const loop = async () => {
      while (alive) {
        const def = levelById(ids[k++ % ids.length]);
        let state = freshState(parseLevel(def.rows));
        board.layout(cx, cy, maxW, maxH, state, 110);
        await wait(900);
        const wrong = STUCK_FIRST.has(def.id) ? stuckLine(def.rows, def.solution) : null;
        if (wrong) {
          for (const d of wrong) {
            if (!alive) return;
            const r = applySlide(state, d);
            if (r.kind === 'moved') await board.animateSlide(r.path, state, 95);
            if (!alive) return;
            await wait(420);
          }
          await this.demoStuck(board, cx, cy);
          if (!alive) return;
          state = freshState(parseLevel(def.rows));   // start over and solve it
          board.root.setAlpha(0);
          board.layout(cx, cy, maxW, maxH, state, 110);
          this.tweens.add({ targets: board.root, alpha: 1, duration: 260 });
          await wait(700);
        }
        for (const d of def.solution) {
          if (!alive) return;
          const r = applySlide(state, d);
          if (r.kind === 'moved') await board.animateSlide(r.path, state, 95);
          if (!alive) return;
          await wait(420);
        }
        if (!alive) return;
        await board.celebrate(state);
        await wait(1700);
      }
    };
    void loop();
  }

  /** Stuck in the demo: the head shakes and puffs petals, a small "Stuck!" bubble pops over the board, then fades. */
  private demoStuck(board: BoardView, cx: number, cy: number) {
    return new Promise<void>((done) => {
      const head = board.headSprite;
      head.sad();
      const a0 = head.angle;
      this.tweens.add({ targets: head, angle: { from: a0 - 10, to: a0 + 10 }, yoyo: true, repeat: 2, duration: 90, onComplete: () => head.setAngle(a0) });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) board.bumpFx(dx, dy);
      const bubble = this.add.container(cx, cy).setDepth(30).setScale(0);
      bubble.add(slice(this, 0, 0, 'stuck_banner', 360, 110));
      bubble.add(label(this, 0, -6, 'Stuck!', 52, '#ffffff').setStroke('#7a1f1f', 8));
      this.tweens.add({ targets: bubble, scale: 1, duration: 260, ease: 'Back.easeOut' });
      this.time.delayedCall(1300, () => {
        this.tweens.add({ targets: bubble, alpha: 0, scale: 0.85, duration: 240, onComplete: () => bubble.destroy() });
        this.tweens.add({ targets: board.root, alpha: 0, duration: 260, onComplete: () => done() });
      });
    });
  }
}
