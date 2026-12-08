/** Home, Select Level and Shop (designs 02, 03, 04), landscape and portrait. */
import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { CHAPTERS, LEVEL_COUNT } from '../engine/constants';
import { buyShip, cardState, currentLevel, equipShip, shopState } from '../engine/rules';
import { SHIPS, shipDef, type ShipId } from '../engine/ships';
import { platform } from '../platform';
import { ATLAS, button, coinPill, darkPill, hslice, iconButton, img, nslice, ribbon, roundButton, shipImg, solidOf, textW, txt } from '../ui/kit';
import { LivePreview } from '../render/livepreview';
import { howToPopup, settingsPopup } from '../ui/popups';
import { coinsPopup } from '../ui/coins';
import { test } from '../testtools';
import { addBg, designRoot, fadeIn, frameOf, type Frame } from './common';

type View = 'home' | 'select' | 'shop';
type C = Phaser.GameObjects.Container;

export class MenuScene extends Phaser.Scene {
  private view: View = 'home';
  private root: C | null = null;
  private popup: 'settings' | 'howto' | 'coins' | null = null;
  coin: ReturnType<typeof coinPill> | null = null;
  private relayout = () => this.build();
  private previewFn: ((t: number, dt: number) => void) | null = null;
  /** Level Select page (18 levels each); null = the page of the current level. */
  private selPage: number | null = null;
  private livePreview: LivePreview | null = null;

  constructor() { super('menu'); }

  init(data: { view?: View; popup?: 'settings' | 'howto' }) {
    this.view = data.view ?? 'home';
    this.popup = data.popup ?? null;
    this.selPage = null;
  }

  create() {
    // 1.2: DareHop's balance came back (a save, a Coin package) → the coin pill.
    const onCoins = (c: number) => this.coin?.set(c);
    this.game.events.on('coins', onCoins);
    this.events.once('shutdown', () => this.game.events.off('coins', onCoins));
    audio.setTrack('menu');
    platform.setPlaying(false);
    this.build();
    this.game.events.on('relayout', this.relayout);
    this.events.once('shutdown', () => {
      this.game.events.off('relayout', this.relayout);
      if (this.previewFn) { this.events.off('update', this.previewFn); this.previewFn = null; }
      this.livePreview?.destroy(); this.livePreview = null;
    });
  }

  private go(v: View) { this.view = v; this.popup = null; this.build(); }

  private build() {
    if (this.previewFn) { this.events.off('update', this.previewFn); this.previewFn = null; }
    this.livePreview?.destroy(); this.livePreview = null;
    this.tweens.killAll();
    this.root?.destroy();
    const f = frameOf(this);
    this.root = this.add.container(0, 0);
    addBg(this, f, this.root);
    const d = designRoot(this, f, this.root);
    if (this.view === 'home') this.home(f, d);
    else if (this.view === 'select') this.select(f, d);
    else this.shop(f, d);
    fadeIn(this, d);
    if (this.popup === 'settings') this.openSettings(f);
    if (this.popup === 'howto') this.openHowTo(f);
    if (this.popup === 'coins') this.openCoins(f);
  }

  private openSettings(f: Frame) { this.popup = 'settings'; settingsPopup(this, f, this.root!, () => { this.popup = null; }); }
  private openHowTo(f: Frame) { this.popup = 'howto'; howToPopup(this, f, this.root!, () => { this.popup = null; }); }
  /** 1.2: Coin packs; closing redraws the screen (the Shop's prices may be affordable now). */
  private openCoins(f: Frame) { this.popup = 'coins'; coinsPopup(this, f, this.root!, () => { this.popup = null; this.build(); }); }

  /** Coin pill and settings gear, top right. */
  private topRight(f: Frame, d: C, coin: { x: number; y: number; w: number; h: number }, gear: { x: number; y: number; s: number }) {
    this.coin = coinPill(this, d, coin.x, coin.y, coin.w, coin.h, app.save.coins);
    // 1.2: the coin pill opens the Coins window (a small "+" says it can be tapped).
    const pc = this.coin.c;
    const plus = this.add.container(coin.w / 2 - coin.h * 0.1, -coin.h * 0.32);
    plus.add([this.add.circle(0, 0, coin.h * 0.2, 0x31d8ff).setStrokeStyle(3, 0xffffff)]);
    txt(this, plus, 0, -2, '+', coin.h * 0.34, { shadow: false });
    pc.add(plus);
    pc.setSize(coin.w, coin.h).setInteractive(new Phaser.Geom.Rectangle(0, 0, coin.w, coin.h), Phaser.Geom.Rectangle.Contains);
    pc.on('pointerup', () => { audio.play('click'); this.openCoins(f); });
    iconButton(this, d, gear.x, gear.y, gear.s, 'icon_settings_gear', () => this.openSettings(f));
  }

  // ---------------- Home ----------------
  private home(f: Frame, d: C) {
    const L = f.L;
    if (L) this.topRight(f, d, { x: 1588, y: 96, w: 304, h: 88 }, { x: 1830, y: 96, s: 108 });
    else this.topRight(f, d, { x: 760, y: 92, w: 306, h: 86 }, { x: 995, y: 92, s: 92 });
    const logo = this.add.image(L ? 905 : 540, L ? 196 : 312, 'logo');
    logo.setScale((L ? 880 : 790) / logo.width);
    d.add(logo);
    // Equipped Ship card.
    const card = L ? { x: 533, y: 506, w: 554, h: 324 } : { x: 537, y: 611, w: 762, h: 356 };
    nslice(this, d, 'popup_frame', card.x, card.y, card.w - 8, card.h - 8, 70, 0.8);
    nslice(this, d, 'preview_border', card.x, card.y, card.w, card.h, 70);
    hslice(this, d, 'hud_pill', card.x, card.y - card.h / 2 + (L ? 46 : 42), L ? 276 : 270, L ? 56 : 52, 60);
    txt(this, d, card.x, card.y - card.h / 2 + (L ? 46 : 42), 'Equipped Ship', L ? 28 : 27, { semi: true });
    // Engine streaks behind the ship (as in the design): three fanned lines and a glow at the
    // nozzle, bobbing with the ship.
    const sy = card.y + (L ? 34 : 30), hull = L ? 255 : 272;
    const nx = card.x + 10 - hull * 0.34;
    const fx: Phaser.GameObjects.Image[] = [];
    for (const [dy, len, th, al] of [[0, 0.62, 2.6, 0.95], [-hull * 0.07, 0.4, 1.4, 0.6], [hull * 0.07, 0.48, 1.4, 0.6]] as const) {
      fx.push(this.add.image(nx, sy + hull * 0.02 + dy, ATLAS, 'trail_segment').setOrigin(1, 0.5)
        .setBlendMode(Phaser.BlendModes.ADD).setScale((hull * len) / 128, th).setAlpha(al));
    }
    fx.push(this.add.image(nx + hull * 0.03, sy + hull * 0.02, ATLAS, 'trail_head').setBlendMode(Phaser.BlendModes.ADD).setScale(hull / 140).setAlpha(0.8));
    d.add(fx);
    const sh = shipImg(this, d, card.x + 10, sy, shipDef(app.save.equipped).frame, hull);
    this.tweens.add({ targets: [sh, ...fx], y: '-=10', duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    // Short level preview.
    const pv = L ? { x: 1244, y: 506, w: 792, h: 324 } : { x: 540, y: 973, w: 852, h: 300 };
    this.preview(d, pv);
    // Buttons.
    const go = (fn: () => void) => fn;
    const items: [string, 'cyan' | 'purple' | 'coral', string, () => void][] = [
      ['Classic', 'cyan', 'icon_play', go(() => this.go('select'))],
      ['Endless', 'purple', 'icon_infinity_endless', go(() => this.scene.start('play', { mode: 'endless' }))],
      ['Shop', 'coral', 'icon_shop_cart', go(() => this.go('shop'))],
      ['How to Play', 'purple', 'icon_book', go(() => this.openHowTo(f))],
    ];
    items.forEach(([label, color, icon, fn], k) => {
      const x = L ? 350 + k * 405 : (k % 2 ? 771 : 310), y = L ? 826 : (k < 2 ? 1276 : 1514);
      const w = L ? 388 : 430, h = L ? 196 : 222;
      button(this, d, { x, y, w, h, color: k === 3 ? 'purple' : color, label, icon, stack: true, size: L ? 52 : 56, onClick: fn });
    });
  }

  /**
   * 1.0.4: live gameplay preview (render/livepreview): real levels flown by the real physics with
   * the equipped ship, inside our own neon border.
   */
  private preview(d: C, r: { x: number; y: number; w: number; h: number }) {
    const inset = 6;
    const lp = new LivePreview(this, d, r.x - r.w / 2 + inset, r.y - r.h / 2 + inset, r.w - inset * 2, r.h - inset * 2, app.save.equipped);
    lp.rt.setOrigin(0, 0);
    nslice(this, d, 'preview_border', r.x, r.y, r.w, r.h, 70);
    this.livePreview = lp;
    this.previewFn = (_: number, dt: number) => lp.update(dt);
    this.events.on('update', this.previewFn);
  }

  // ---------------- Select Level ----------------
  private topLeft(f: Frame, d: C, back: () => void) {
    const L = f.L;
    iconButton(this, d, L ? 74 : 78, L ? 66 : 92, L ? 88 : 96, 'icon_back_arrow', back);
    const logo = this.add.image(L ? 368 : 533, L ? 66 : 98, 'logo');
    logo.setScale((L ? 300 : 420) / logo.width);
    d.add(logo);
  }

  private select(f: Frame, d: C) {
    const L = f.L;
    this.topLeft(f, d, () => this.go('home'));
    if (L) {
      img(this, d, 560, 66, 'ui_separator_v', undefined, 72);
      hslice(this, d, 'hud_pill', 702, 64, 212, 64, 60);
      img(this, d, 638, 64, 'icon_play', undefined, 26);
      txt(this, d, 720, 64, 'Classic', 34);
      txt(this, d, 1120, 60, 'Select Level', 58, { italic: true });
      img(this, d, 890, 64, 'ui_line_cyan', 110);
      img(this, d, 1350, 64, 'ui_line_magenta', 110);
      this.topRight(f, d, { x: 1620, y: 66, w: 256, h: 76 }, { x: 1842, y: 66, s: 88 });
    } else {
      this.topRight(f, d, { x: 924, y: 86, w: 230, h: 70 }, { x: 0, y: -999, s: 1 });
      // Banner with the ship.
      nslice(this, d, 'message_banner', 537, 309, 832, 178, 60, 1);
      shipImg(this, d, 290, 309, shipDef(app.save.equipped).frame, 190).setAngle(-8);
      txt(this, d, 640, 282, 'Classic', 70, { italic: true });
      txt(this, d, 640, 346, 'Select Level', 38, { italic: true, color: '#cfe8ff' });
    }
    // 1.0.6: 36 levels on pages of 18 (the designs' grid), arrows and page dots under the grid.
    const PER = 18, pages = Math.ceil(LEVEL_COUNT / PER);
    if (this.selPage === null) this.selPage = Math.floor((currentLevel(app.save) - 1) / PER);
    const page = Math.max(0, Math.min(pages - 1, this.selPage));
    const ny = L ? 952 : 1752, ax = L ? 700 : 300, bx = L ? 1220 : 780, ad = L ? 92 : 112;
    const flip = (to: number) => { audio.play('click'); this.selPage = to; this.build(); };
    roundButton(this, d, ax, ny, ad, 'round_icon_button_violet', page === 0 ? 'icon_back_arrow_dim' : 'icon_back_arrow', () => flip(page - 1), page === 0, page === 0 ? 0.62 : 0.42);
    roundButton(this, d, bx, ny, ad, 'round_icon_button_violet', page === pages - 1 ? 'icon_next_arrow_dim' : 'icon_next_arrow', () => flip(page + 1), page === pages - 1, 0.62);
    const mid = (ax + bx) / 2;
    for (let k = 0; k < pages; k++) img(this, d, mid + (k - (pages - 1) / 2) * 44, ny - (L ? 22 : 26), k === page ? 'page_dot_on' : 'page_dot_off', undefined, k === page ? 30 : 22);
    // 1.0.11: each page is a chapter.
    const range = `${page * PER + 1}–${Math.min(LEVEL_COUNT, (page + 1) * PER)}`;
    txt(this, d, mid, ny + (L ? 20 : 24), CHAPTERS[page] ? `${CHAPTERS[page]} · ${range}` : `Levels ${range}`, L ? 28 : 32, { semi: true, color: '#cfe8ff' });
    for (let n = page * PER + 1; n <= Math.min(LEVEL_COUNT, (page + 1) * PER); n++) {
      const k = n - 1 - page * PER;
      const col = L ? k % 6 : k % 3, row = L ? Math.floor(k / 6) : Math.floor(k / 3);
      const w = L ? 244 : 298, h = L ? 208 : 178;
      const x = L ? 282 + col * 272 : 206 + col * 333;
      const y = L ? 272 + row * 246 : 537 + row * 205;
      this.levelCard(d, n, x, y, w, h, L);
    }
  }

  private levelCard(d: C, n: number, x: number, y: number, w: number, h: number, L: boolean) {
    const st0 = cardState(app.save, n);
    // 1.2 test tools (?unlock, TEST MODE): locked levels open; the save is not changed.
    const st = st0 === 'locked' && test.unlock ? 'current' : st0;
    const c = this.add.container(x, y);
    d.add(c);
    const frame = st === 'cleared' ? 'level_card_cleared' : st === 'current' ? 'level_card_current' : 'level_card_locked';
    // 3-slice keeps the corners, the check corner and the pill ends; the middle stretches.
    // 1.0.4: the card art's pill sits higher than in the designs. The card is drawn as a 9-slice at
    // 90 % scale whose plain strip between the title and the pill (source rows 110-135) stretches,
    // which moves the pill down to where the design has it. Positions below come from the card art
    // (source px, measured in the atlas): pill centre at row 169; green tab of a cleared card
    // centred 28.5 px in from the body's right edge and 23.5 px down from its top.
    const sb = solidOf(frame) ?? [43, 43, 244, 212];
    const fr = this.textures.getFrame(ATLAS, frame);
    const cur = st === 'current';
    const k = (h / sb[3]) * 0.86;
    const nw = w / k + (fr.width - sb[2]), nh = h / k + (fr.height - sb[3]);
    // The current card has its pill higher in the design: there the strip below the pill stretches.
    const card = this.add.nineslice(0, 0, ATLAS, frame, nw, nh, 90, 90, cur ? 205 : 110, fr.height - (cur ? 232 : 135)).setScale(k);
    card.setPosition(-(sb[0] + w / (2 * k) - nw / 2) * k, -(sb[1] + h / (2 * k) - nh / 2) * k);
    c.add(card);
    const s = h / 208;
    const py = cur ? -h / 2 + (169 - sb[1]) * k : h / 2 - (sb[1] + sb[3] - 169) * k;
    txt(this, c, 0, cur ? -h * 0.25 : -h * 0.16, `Level ${n}`, 37 * s * (L ? 1 : 1.05));
    if (st === 'cleared') {
      img(this, c, w / 2 - (sb[0] + sb[2] - 252.5) * k, -h / 2 + (66.5 - sb[1]) * k, 'icon_check', undefined, 26 * k);
      const star = img(this, c, 0, py, 'icon_gold_star', undefined, 30 * s);
      const t = txt(this, c, 0, py, '100%', 31 * s, { ox: 0 });
      const gap = 8 * s, total = star.displayWidth + gap + textW(t);
      star.setX(-total / 2 + star.displayWidth / 2);
      t.setX(-total / 2 + star.displayWidth + gap - 6);
    } else if (st === 'current') {
      const ic = img(this, c, 0, py, 'icon_play', undefined, 22 * s);
      const t = txt(this, c, 0, py, 'Play', 33 * s, { ox: 0 });
      const gap = 10 * s, total = ic.displayWidth + gap + textW(t);
      ic.setX(-total / 2 + ic.displayWidth / 2);
      t.setX(-total / 2 + ic.displayWidth + gap - 6);
      txt(this, c, 0, h * 0.27, `Best ${app.save.levels[n - 1].best}%`, 24 * s, { semi: true });
      if (st0 === 'current') this.tweens.add({ targets: c, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else {
      img(this, c, 0, py, 'icon_lock', undefined, 32 * s);
    }
    c.setSize(w, h).setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    c.on('pointerup', () => {
      if (st === 'locked') {
        audio.play('deny');
        this.tweens.add({ targets: c, x: x + 10, duration: 50, yoyo: true, repeat: 2 });
        this.toast('Clear the previous level first');
        return;
      }
      audio.play('click');
      this.scene.start('play', { mode: 'classic', level: n });
    });
  }

  private toast(msg: string) {
    const f = frameOf(this);
    const t = txt(this, this.root, f.W / 2, f.H - (f.L ? 70 : 140), msg, f.L ? 38 : 40, { semi: true });
    const bg = darkPill(this, this.root!, t.x, t.y, t.width + 48, 80, 'violet');
    this.root!.bringToTop(t);
    this.tweens.add({ targets: [t, bg], alpha: 0, delay: 1200, duration: 300, onComplete: () => { t.destroy(); bg.destroy(); } });
  }

  // ---------------- Shop ----------------
  private shop(f: Frame, d: C) {
    const L = f.L;
    this.topLeft(f, d, () => this.go('home'));
    if (L) {
      img(this, d, 560, 66, 'ui_separator_v', undefined, 72);
      ribbon(this, d, 'coral', 958, 76, 412, 96, 'Shop', 'icon_shop_cart', 54);
      this.topRight(f, d, { x: 1614, y: 70, w: 276, h: 80 }, { x: 1838, y: 70, s: 92 });
    } else {
      ribbon(this, d, 'coral', 540, 228, 370, 100, 'Shop', 'icon_shop_cart', 50);
      this.topRight(f, d, { x: 924, y: 92, w: 230, h: 70 }, { x: 0, y: -999, s: 1 });
    }
    const eq = shipDef(app.save.equipped);
    // Hero panel: the equipped ship.
    const hp = L ? { x: 960, y: 326, w: 1280, h: 324 } : { x: 508, y: 480, w: 917, h: 291 };
    nslice(this, d, 'equipped_ship_panel', hp.x, hp.y, hp.w, hp.h, 80, 0.9);
    const hs = shipImg(this, d, hp.x - hp.w * (L ? 0.23 : 0.26), hp.y, eq.frame, L ? 340 : 280);
    this.tweens.add({ targets: hs, y: hs.y - 8, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    const nx = hp.x + hp.w * (L ? 0.3 : 0.27);
    txt(this, d, nx, hp.y - hp.h * 0.26, eq.name, L ? 66 : 56, { italic: true });
    hslice(this, d, 'hud_pill', nx, hp.y - hp.h * 0.02, L ? 276 : 220, L ? 56 : 46, 60);
    txt(this, d, nx, hp.y - hp.h * 0.02, 'Current Ship', L ? 30 : 25, { semi: true });
    button(this, d, { x: nx, y: hp.y + hp.h * 0.26, w: L ? 412 : 300, h: L ? 92 : 64, color: 'cyan', icon: 'icon_check', label: 'Equipped', size: L ? 44 : 32, onClick: () => undefined, sound: false });
    SHIPS.forEach((s, k) => {
      const x = L ? 238 + k * 289 : (k % 2 ? 792 : 288), y = L ? 714 : 803 + Math.floor(k / 2) * 355;
      const w = L ? 276 : 476, h = L ? 348 : 326;
      this.shipCard(d, s.id, x, y, w, h, L);
    });
  }

  private shipCard(d: C, id: ShipId, x: number, y: number, w: number, h: number, L: boolean) {
    const s = shipDef(id), st = shopState(app.save, id);
    const c = this.add.container(x, y);
    d.add(c);
    const frame = st === 'equipped' ? 'ship_card_equipped' : st === 'locked' ? 'ship_card_locked' : 'ship_card_priced';
    nslice(this, c, frame, 0, 0, w, h, 70, 0.75);
    if (st === 'equipped') img(this, c, w / 2 - 28, -h / 2 + 28, 'icon_check', undefined, 24);
    const sh = shipImg(this, c, 0, -h * (L ? 0.18 : 0.15), s.frame, L ? 175 : 200);
    if (st === 'locked') sh.setTint(0xb0a8d8);
    txt(this, c, 0, h * (L ? 0.12 : 0.13), s.name, L ? 40 : 40);
    const by = h * 0.35, bw = w - (L ? 44 : 60), bh = L ? 66 : 70;
    const price = s.price.toLocaleString('en-US');
    const act = () => this.shopAction(id);
    if (st === 'equipped') button(this, c, { x: 0, y: by, w: bw, h: bh, color: 'cyan', icon: 'icon_check', label: 'Equipped', size: 32, onClick: () => undefined, sound: false });
    else if (st === 'owned') button(this, c, { x: 0, y: by, w: bw, h: bh, color: 'purple', label: 'Equip', size: 34, onClick: act });
    else if (st === 'buyable') button(this, c, { x: 0, y: by, w: bw, h: bh, color: 'cyan', icon: 'icon_coin', label: price, size: 36, onClick: act });
    else {
      const b = button(this, c, { x: 0, y: by, w: bw, h: bh, color: 'grey', label: '', onClick: () => { audio.play('deny'); this.toast('Not enough coins'); }, sound: false });
      // Price + Locked, centred and fitted to the button.
      const parts = this.add.container(0, 0);
      const ci = img(this, parts, 0, 0, 'icon_coin', undefined, 28);
      const pt = txt(this, parts, 0, 0, price, 26, { ox: 0 });
      const li = img(this, parts, 0, 0, 'icon_lock', undefined, 22);
      const lt = txt(this, parts, 0, 0, 'Locked', 26, { ox: 0 });
      let x = 0;
      ci.setX(x + 14); x += 32; pt.setX(x - 6); x += pt.width - 16 + 14; li.setX(x + 8); x += 22; lt.setX(x - 2); x += lt.width - 16;
      parts.setX(-x / 2);
      const fit = Math.min(1, (bw - 30) / x);
      parts.setScale(fit).setX((-x / 2) * fit);
      b.add(parts);
    }
  }

  private shopAction(id: ShipId) {
    const st = shopState(app.save, id);
    if (st === 'buyable' && buyShip(app.save, id)) {
      audio.play('buy');
      platform.event('ship_buy', { ship: id, price: shipDef(id).price });
    } else if (st === 'owned' && equipShip(app.save, id)) {
      audio.play('equip');
      platform.event('ship_equip', { ship: id });
    } else return;
    app.persist();
    this.build();
  }
}

export { ATLAS };
