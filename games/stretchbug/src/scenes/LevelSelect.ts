import Phaser from 'phaser';
import { FlowerFx } from '../game/flowerFx';
import { BugHead, HEAD_UNITS } from '../game/BugHead';
import { tester } from '../tester';
import { app } from '../app';
import { getProgress } from '../save';
import { PACK_COUNT, PACK_SIZE, levelInPack, levelsOfPack, packOf } from '../rules/levels';
import { FONT, NAVY } from '../ui/theme';
import { addBg, button, iconButton, label, slice } from '../ui/widgets';
import { adBusy } from '../ads';
import { coinPill, openCoinShop } from '../ui/coins-ui';

/** Level Select with one page per pack (tabs Pack 1 / 2 / 3). A pack opens once the level before it is cleared. */
export class LevelSelect extends Phaser.Scene {
  constructor() { super('LevelSelect'); }
  create(data: { pack?: number; enter?: -1 | 1 }) {
    tester.applySpeed(this);
    app.resume = null;   // picking a level starts it fresh
    const land = this.scale.width >= this.scale.height;
    addBg(this, land);
    FlowerFx.ambient(this, 520);
    const W = this.scale.width;
    const top = land ? 92 : 130;
    const prog = getProgress();
    let pack = data?.pack ?? packOf(Math.min(Math.max(1, app.levelId), PACK_COUNT * PACK_SIZE));
    // coming back after clearing a whole pack: open on the next pack (if it is open)
    if (data?.pack === undefined && pack < PACK_COUNT && levelsOfPack(pack).every((L) => (prog.complete[String(L.id)] ?? 0) > 0)
      && pack * PACK_SIZE + 1 <= prog.unlocked) pack++;
    iconButton(this, 100, top, 'icon_back', () => this.scene.start('Home'), 140);
    iconButton(this, W - 100, top, 'icon_gear', () => this.scene.start('Settings', { from: 'LevelSelect' }), 140);
    slice(this, W / 2, top, 'hud_panel_wide', 520, 120);
    label(this, W / 2, top - 4, 'Level Select', 56);
    if (land) coinPill(this, W - 330, top, () => openCoinShop(this), 270, 96);
    else coinPill(this, W / 2, 398, () => openCoinShop(this), 270, 84);

    // pack pager: < Pack N of M >  (tabs could not hold more than 3 packs). Locked packs can be viewed; their levels show locks.
    const tabY = land ? 232 : 290;
    let leaving = false;
    const go = (p: number, fromDrag = false) => {
      if (leaving || p < 1 || p > PACK_COUNT || p === pack) return;
      leaving = true;
      const dir = p > pack ? 1 : -1;
      // the page slides out the way it was pushed, the next page slides in from the other side
      this.tweens.add({
        targets: page, x: -dir * W, duration: fromDrag ? 180 : 220, ease: 'Cubic.easeIn',
        onComplete: () => this.scene.restart({ pack: p, enter: dir }),
      });
    };
    const open = tester.on || (pack - 1) * PACK_SIZE + 1 <= prog.unlocked;
    const pillW = land ? 520 : 560;
    const arrowX = pillW / 2 + 90;
    button(this, {
      x: W / 2, y: tabY, w: pillW, h: 104,
      texture: open ? 'btn_pill_lime_normal' : 'btn_pill_cream_normal', pressed: open ? 'btn_pill_lime_pressed' : 'btn_pill_cream_pressed',
      icon: open ? undefined : 'icon_lock', text: `Pack ${pack} of ${PACK_COUNT}`, textSize: 44, onClick: () => {},
    });
    const prev = iconButton(this, W / 2 - arrowX, tabY, 'icon_back', () => go(pack - 1), 130);
    const next = iconButton(this, W / 2 + arrowX, tabY, 'icon_next', () => go(pack + 1), 130);
    if (pack <= 1) prev.setAlpha(0.35);
    if (pack >= PACK_COUNT) next.setAlpha(0.35);
    this.input.keyboard?.on('keydown-LEFT', () => { if (!adBusy()) go(pack - 1); });
    this.input.keyboard?.on('keydown-RIGHT', () => { if (!adBusy()) go(pack + 1); });

    const levels = levelsOfPack(pack);
    const page = this.add.container(0, 0);   // the grid and star tally; drag it sideways to change pack
    const cols = land ? 5 : 3;
    const cell = land ? 170 : 210;
    const gapX = land ? 60 : 70;
    const pitchY = cell + (land ? 84 : 100);
    const rows = Math.ceil(levels.length / cols);
    const gridW = cols * cell + (cols - 1) * gapX;
    const gridH = rows * pitchY - (pitchY - cell);
    const cy = land ? 640 : 1090;
    page.add(slice(this, W / 2, cy + 20, 'popup_frame', gridW + 160, gridH + 170));
    const ox = W / 2 - gridW / 2 + cell / 2;
    const oy = cy - gridH / 2 + cell / 2;

    // stars collected in this pack, under the grid
    const got = levels.reduce((n, L) => n + (prog.complete[String(L.id)] ?? 0), 0);
    const tallyY = cy + 20 + (gridH + 170) / 2 + (land ? 52 : 64);
    const star = this.add.image(W / 2 - 70, tallyY, 'icon_star');
    star.setScale(64 / Math.max(star.width, star.height));
    page.add([star, this.add.text(W / 2 - 24, tallyY + 2, `${got} / ${levels.length * 3}`, {
      fontFamily: FONT, fontSize: '46px', color: NAVY, fontStyle: '800',
    }).setOrigin(0, 0.5).setStroke('#fff8e6', 8)]);

    levels.forEach((L, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const rowCount = Math.min(cols, levels.length - row * cols);
      const x = ox + col * (cell + gapX) + ((cols - rowCount) * (cell + gapX)) / 2;
      const y = oy + row * pitchY;
      const unlocked = tester.on || L.id <= prog.unlocked;
      const stars = prog.complete[String(L.id)] ?? 0;
      const tex = !unlocked ? 'level_cell_locked' : stars > 0 ? 'level_cell_cleared' : 'level_cell_current';
      const img = tex === 'level_cell_current' ? slice(this, x, y, tex, cell, cell) : this.add.image(x, y, tex).setDisplaySize(cell, cell);
      page.add(img);
      if (tex === 'level_cell_current' && L.id === prog.unlocked) {   // "you are here": the bug, still, peeking over the corner of the next level
        const hd = new BugHead(this, x + cell * 0.4, y - cell * 0.36, false);
        hd.setScale((cell * 0.5) / HEAD_UNITS).setAngle(12);
        page.add(hd);
      }
      if (unlocked) {
        const t = this.add.text(x, y - 4, String(levelInPack(L.id)), {
          fontFamily: FONT, fontSize: `${Math.round(cell * 0.4)}px`, color: stars ? '#ffffff' : NAVY, fontStyle: '800',
        }).setOrigin(0.5);
        if (stars) t.setStroke('#3f7d0c', 10);
        page.add(t);
        for (let s = 0; s < 3; s++) {
          const sk = s < stars ? 'icon_star' : 'icon_star_empty';
          const st = this.add.image(x + (s - 1) * cell * 0.3, y + cell / 2 + 30 - (s === 1 ? 6 : 0), sk);
          st.setScale((cell * 0.27) / Math.max(st.width, st.height));
          page.add(st);
        }
        img.setInteractive({ useHandCursor: true }).on('pointerup', (ptr: Phaser.Input.Pointer) => {
          if (leaving || Math.abs(ptr.x - ptr.downX) > 16) return;   // a drag, not a tap
          app.levelId = L.id;
          this.scene.start('Play');
        });
      }
    });

    // enter: slide in from the side the player pushed towards
    if (data?.enter) {
      page.x = data.enter * W;
      this.tweens.add({ targets: page, x: 0, duration: 260, ease: 'Cubic.easeOut' });
    }

    // drag the page left/right to change pack (also works with a mouse)
    const gridTop = tabY + 70;
    let dragging = false;
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => { dragging = !leaving && ptr.y > gridTop; });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!dragging || !ptr.isDown) return;
      let dx = ptr.x - ptr.downX;
      if ((dx > 0 && pack <= 1) || (dx < 0 && pack >= PACK_COUNT)) dx *= 0.25;   // no page there: resist
      page.x = dx;
    });
    const release = (ptr: Phaser.Input.Pointer) => {
      if (!dragging) return;
      dragging = false;
      const dx = ptr.x - ptr.downX;
      const fast = Math.abs(dx) > 40 && ptr.upTime - ptr.downTime < 250;
      if (dx < -160 || (fast && dx < 0)) { if (pack < PACK_COUNT) { go(pack + 1, true); return; } }
      if (dx > 160 || (fast && dx > 0)) { if (pack > 1) { go(pack - 1, true); return; } }
      this.tweens.add({ targets: page, x: 0, duration: 200, ease: 'Cubic.easeOut' });
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }
}
