// Popups (requirements doc: Pause, Confirm, How to Play, Settings; designs 06-10). They run in their
// own scene on top of every screen; while one is open the screen below is paused (its timers,
// tweens and computer moves stop) and receives no input.

import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { PAGES, picture } from '../game/howto';
import { platform } from '../platform/darehop';
import { INK, INK_NAVY, text } from '../ui/theme';
import { button, buttonBg, dots, frame, pressable, ribbon, roundButton, roundRect, toggle } from '../ui/widgets';
import type { Game } from './Game';

const MAIN = ['Home', 'Setup', 'Decide', 'Game', 'Result'];

interface Popup {
  root: Phaser.GameObjects.Container;
  build(land: boolean): void;
}

let instance: Overlay;
export const overlay = () => instance;

export class Overlay extends Phaser.Scene {
  private stack: Popup[] = [];
  private dim!: Phaser.GameObjects.Rectangle;
  private under: string | null = null;

  constructor() { super('Overlay'); }

  create() {
    instance = this;
    this.dim = this.add.rectangle(0, 0, 10, 10, 0x0b1e3d, 0.55).setOrigin(0).setVisible(false);
    this.scale.on('resize', () => this.relayout());
    this.relayout();
  }

  private get land() { return this.scale.width >= this.scale.height; }

  isOpen() { return this.stack.length > 0; }

  private relayout() {
    this.dim.setSize(this.scale.width, this.scale.height);
    if (this.dim.input) this.dim.removeInteractive();
    if (this.stack.length) this.dim.setInteractive();
    for (const p of this.stack) p.build(this.land);
  }

  private push(p: Popup) {
    if (!this.stack.length) {
      this.under = MAIN.find((k) => this.scene.isActive(k)) ?? null;
      if (this.under) this.scene.pause(this.under);
      this.dim.setVisible(true).setAlpha(0).setInteractive();
      this.tweens.add({ targets: this.dim, alpha: 1, duration: 150 });
    } else {
      this.stack[this.stack.length - 1].root.setVisible(false);
    }
    this.scene.bringToTop();
    this.stack.push(p);
    p.build(this.land);
    p.root.setScale(0.85).setAlpha(0);
    this.tweens.add({ targets: p.root, scale: 1, alpha: 1, duration: 160, ease: 'Back.Out' });
  }

  private pop(p: Popup) {
    const i = this.stack.indexOf(p);
    if (i < 0) return;
    this.stack.splice(i, 1);
    p.root.destroy();
    if (this.stack.length) {
      this.stack[this.stack.length - 1].root.setVisible(true);
      return;
    }
    this.dim.setVisible(false).removeInteractive();
    if (this.under && this.scene.isPaused(this.under)) this.scene.resume(this.under);
    this.under = null;
  }

  /** Closes every popup without resuming the screen below (it is being left). */
  private closeAll() {
    for (const p of this.stack) p.root.destroy();
    this.stack = [];
    this.dim.setVisible(false).removeInteractive();
    if (this.under && this.scene.isPaused(this.under)) this.scene.resume(this.under);
    this.under = null;
  }

  /** The common frame: cream panel, red title ribbon, round close button. */
  private shell(root: Phaser.GameObjects.Container, w: number, h: number, title: string, onClose: () => void, ribbonW = 640, ribbonH = 140) {
    root.removeAll(true);
    root.setPosition(this.scale.width / 2, this.scale.height / 2);
    const block = this.add.zone(0, 0, w, h).setInteractive(); // swallow taps on the panel
    root.add([block, frame(this, 0, 0, w, h)]);
    root.add(ribbon(this, 0, -h / 2 - 8, ribbonW, ribbonH, title, Math.round(ribbonH * 0.42)));
    // The close button goes on last (drawn on top), centred 26 px inside the frame's visible corner
    // (the visible edge is 4 px in) so it overhangs the top and right edges by an even 30 px.
    // shell() is called first, so callers add their content and then call closeOnTop() to keep it last.
    root.setData('close', roundButton(this, w / 2 - 30, -h / 2 + 30, 112, 'red', 'icon_close', onClose, 0.46));
  }

  /** Adds the close button made by shell() as the popup's last child, so it draws over everything. */
  private closeOnTop(root: Phaser.GameObjects.Container) {
    const btn = root.getData('close') as Phaser.GameObjects.Container | undefined;
    if (btn) root.add(btn);
  }

  // ------------------------------------------------------------------ Pause

  openPause(game: Game) {
    app.gameplay(false);
    const root = this.add.container(0, 0);
    const p: Popup = {
      root,
      build: (land) => {
        const w = land ? 980 : 900;
        const h = land ? 800 : 1040;
        this.shell(root, w, h, 'Paused', resume);
        const bw = land ? 630 : 660;
        const bh = land ? 112 : 132;
        const gap = land ? 136 : 168;
        const y0 = -2 * gap + (land ? 25 : 30);
        const items: [string, 'green' | 'blue' | 'red', string, () => void][] = [
          ['Resume', 'green', 'icon_play', resume],
          ['Restart', 'blue', 'icon_restart', () => {
            void this.openConfirm('Restart?', 'Restart this match?').then((yes) => { if (yes) { this.closeAll(); game.restartMatch(); } });
          }],
          ['How to Play', 'blue', 'icon_book', () => void this.openHowTo()],
          ['Settings', 'blue', 'icon_gear', () => this.openSettings({ localMatch: game.s.mode === 'local' })],
          ['Home', 'red', 'icon_home', () => {
            void this.openConfirm('Leave match?', 'Leave this match?\nYou can continue it later from Home.').then((yes) => { if (yes) { this.closeAll(); game.leaveMatch(); } });
          }],
        ];
        items.forEach(([label, colour, icon, fn], i) => root.add(button(this, 0, y0 + i * gap, { w: bw, h: bh, colour, label, icon, onClick: fn, fontSize: Math.round(bh * 0.44) })));
        this.closeOnTop(root);
      },
    };
    const resume = () => { this.pop(p); app.gameplay(true); };
    this.push(p);
  }

  // ------------------------------------------------------------------ Confirm

  openConfirm(title: string, message: string): Promise<boolean> {
    return new Promise((resolve) => {
      const root = this.add.container(0, 0);
      const done = (yes: boolean) => { this.pop(p); resolve(yes); };
      const p: Popup = {
        root,
        build: (land) => {
          const w = land ? 1130 : 940;
          const h = land ? 600 : 680;
          this.shell(root, w, h, title, () => done(false), land ? 780 : 720, 150);
          root.add(text(this, 0, land ? -90 : -110, message, land ? 46 : 46, { color: INK, wrap: w - 140, lineSpacing: 2 }));
          const bw = land ? 450 : 380;
          const bh = land ? 150 : 140;
          const by = land ? 145 : 165;
          const dx = land ? 250 : 210;
          root.add(button(this, -dx, by, { w: bw, h: bh, colour: 'red', label: 'No', onClick: () => done(false), fontSize: 62 }));
          root.add(button(this, dx, by, { w: bw, h: bh, colour: 'green', label: 'Yes', onClick: () => done(true), fontSize: 62 }));
          this.closeOnTop(root);
        },
      };
      this.push(p);
    });
  }

  // ------------------------------------------------------------------ Settings

  /** `localMatch`: opened from a Local (pass-and-play) match, where Autoplay doesn't apply. */
  openSettings(opts: { localMatch?: boolean } = {}) {
    const root = this.add.container(0, 0);
    const p: Popup = {
      root,
      build: (land) => {
        const w = land ? 1030 : 920;
        const h = land ? 740 : 800;
        this.shell(root, w, h, 'Settings', () => this.pop(p), 640, 150);
        type Key = 'sound' | 'music' | 'autoplay';
        const rows: [string, Key][] = [['Sound', 'sound'], ['Music', 'music'], ['Autoplay', 'autoplay']];
        const iconKey = (key: Key, on: boolean) =>
          key === 'sound' ? (on ? 'icon_sound_on' : 'icon_sound_off') : key === 'music' ? (on ? 'icon_music_on' : 'icon_music_off') : 'icon_robot';
        rows.forEach(([label, key], i) => {
          const y = (land ? -140 : -165) + i * (land ? 165 : 185);
          const rw = w - 140;
          const off = key === 'autoplay' && !!opts.localMatch;
          const row = this.add.container(0, y);
          row.add(roundRect(this, rw, land ? 140 : 155, 34, 0xffffff, 0.55));
          const on = app.settings[key];
          const icon = this.add.image(-rw / 2 + 90, 0, iconKey(key, on));
          icon.setScale(84 / icon.height);
          if (key !== 'autoplay') icon.setTint(0x3a3a3a);
          const t = text(this, -rw / 2 + 170, off ? -22 : -4, label, 56, { color: INK });
          t.setOrigin(0, 0.5);
          row.add([icon, t]);
          if (off) {
            const note = text(this, -rw / 2 + 172, 34, 'vs Computer only', 34, { color: '#6b5a4a', weight: 600 });
            note.setOrigin(0, 0.5);
            row.add(note);
          }
          const tg = toggle(this, rw / 2 - 130, 0, 100, on, (v) => {
            if (key === 'autoplay') { app.setAutoplay(v); return; }
            app.settings[key] = v;
            icon.setTexture(iconKey(key, v));
            icon.setScale(84 / icon.height);
            app.saveSettings();
          });
          if (off) { tg.setData('disabled', true); tg.disableInteractive(); }
          row.add(tg);
          // Local match: the Autoplay row is greyed out (it only rolls for you in vs Computer).
          if (off) row.setAlpha(0.45);
          root.add(row);
        });
        this.closeOnTop(root);
      },
    };
    this.push(p);
  }

  // ------------------------------------------------------------------ How to Play

  /** Resolves when closed. The first close marks How to Play as seen. */
  openHowTo(): Promise<void> {
    platform.event('how_to_play_open', {});
    return new Promise((resolve) => {
      const root = this.add.container(0, 0);
      let page = 0;
      const close = () => {
        this.pop(p);
        if (!app.settings.howToSeen) { app.settings.howToSeen = true; app.saveSettings(); }
        resolve();
      };
      const go = (n: number) => { page = n; audio.play('tick'); p.build(this.land); };
      const p: Popup = {
        root,
        build: (land) => {
          const w = land ? 1680 : 990;
          const h = land ? 900 : 1620;
          this.shell(root, w, h, 'How to Play', close, land ? 740 : 700, 160);
          const pg = PAGES[page];
          // Page tabs
          for (let i = 0; i < PAGES.length; i++) {
            const sel = i === page;
            const tab = this.add.container(0, 0);
            const tw = land ? 330 : 150;
            const th = land ? 100 : 112;
            tab.add(buttonBg(this, sel ? 'yellow' : 'grey', tw, th));
            const num = this.add.graphics();
            const cx = land ? -tw / 2 + 52 : 0;
            num.fillStyle(sel ? 0xd42a20 : 0x1f63c9, 1).fillCircle(cx, -4, land ? 30 : 36);
            num.lineStyle(4, 0xffffff, 1).strokeCircle(cx, -4, land ? 30 : 36);
            tab.add(num);
            tab.add(text(this, cx, -6, String(i + 1), land ? 36 : 44, { color: '#ffffff' }));
            if (land) {
              const lt = text(this, cx + 42, -6, PAGES[i].tab, 34, { color: INK_NAVY });
              lt.setOrigin(0, 0.5);
              if (lt.width > tw - 110) lt.setScale((tw - 110) / lt.width);
              tab.add(lt);
              tab.setPosition(-w / 2 + 44 + tw / 2, -h / 2 + 150 + i * 122);
            } else {
              tab.setPosition((i - 2) * 172, -h / 2 + 175);
            }
            pressable(this, tab, tw, th, () => { if (page !== i) go(i); });
            root.add(tab);
          }
          // Content card
          const cw = land ? 1240 : 900;
          const ch = land ? 660 : 1150;
          const ccx = land ? w / 2 - 34 - cw / 2 : 0;
          const ccy = land ? -h / 2 + 100 + ch / 2 : -h / 2 + 260 + ch / 2;
          root.add(roundRect(this, cw, ch, 30, 0xfff8ea, 1).setPosition(ccx, ccy));
          // Blue heading
          const head = this.add.container(0, 0);
          const hw = land ? 500 : 640;
          head.add(buttonBg(this, 'blue', hw, 92));
          const hn = this.add.graphics();
          hn.fillStyle(0xffffff, 1).fillCircle(-hw / 2 + 50, -3, 30);
          hn.fillStyle(0x1f63c9, 1).fillCircle(-hw / 2 + 50, -3, 25);
          head.add(hn);
          head.add(text(this, -hw / 2 + 50, -5, String(page + 1), 34, { color: '#ffffff' }));
          const ht = text(this, -hw / 2 + 92, -6, pg.title, 42, { color: '#ffffff', stroke: '#0d4a9a', strokeThickness: 6 });
          ht.setOrigin(0, 0.5);
          if (ht.width > hw - 120) ht.setScale((hw - 120) / ht.width);
          head.add(ht);
          head.setPosition(land ? ccx - cw / 2 + 30 + hw / 2 : 0, land ? ccy - ch / 2 + 75 : ccy - ch / 2 + 75);
          root.add(head);
          // Picture and text
          if (land) {
            // Text column on the left (its own width), picture on the right with a clear gap between.
            const pic = picture(this, page, 560, 520);
            pic.setPosition(ccx + cw / 2 - 310, ccy + 20);
            const body = text(this, ccx - cw / 2 + 40, ccy - 150, pg.body, 40, { color: INK, align: 'left', wrap: 520, lineSpacing: 4 });
            body.setOrigin(0, 0);
            root.add([pic, body]);
          } else {
            const pic = picture(this, page, 760, 640);
            pic.setPosition(0, ccy - 60);
            const body = text(this, 0, ccy + ch / 2 - 175, pg.body, 42, { color: INK, wrap: 820, lineSpacing: 4 });
            root.add([pic, body]);
          }
          // Back / dots / Next
          const by = h / 2 - (land ? 70 : 90);
          const bw = land ? 270 : 250;
          const bh = land ? 100 : 112;
          root.add(button(this, -w / 2 + 60 + bw / 2, by, { w: bw, h: bh, colour: 'grey', label: 'Back', onClick: () => (page > 0 ? go(page - 1) : close()), fontSize: 46 }));
          root.add(dots(this, PAGES.length, page, land ? 15 : 17, land ? 48 : 56).setPosition(land ? 0 : 0, by));
          const last = page === PAGES.length - 1;
          root.add(button(this, w / 2 - 60 - bw / 2, by, { w: bw, h: bh, colour: 'green', label: last ? 'Done' : 'Next', icon: last ? undefined : 'icon_next', onClick: () => (last ? close() : go(page + 1)), fontSize: 46 }));
          const nextBtn = root.list[root.list.length - 1] as Phaser.GameObjects.Container;
          const ic = nextBtn.getData('icon') as Phaser.GameObjects.Image | undefined;
          const lb = nextBtn.getData('label') as Phaser.GameObjects.Text | undefined;
          if (ic && lb) { lb.x = -22; ic.x = lb.x + lb.displayWidth / 2 + 30; ic.setScale(40 / ic.height); }
          this.closeOnTop(root);
        },
      };
      this.push(p);
    });
  }
}
