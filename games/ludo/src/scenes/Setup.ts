// Setup (design 03_setup): player count 2 / 3 / 4 and one card per seat in use with its colour, an
// editable name (max 12 characters) and a Human / Computer switch. In Play vs Computer your seat is
// Human and the rest are Computer, not switchable. Start saves the setup and goes on.

import Phaser from 'phaser';
import { app, type SetupPrefs } from '../app';
import { COLOUR_KEYS, type Seat } from '../rules/board';
import { DEFAULT_LOCAL_NAMES, DEFAULT_VS_NAMES, SEATS_FOR, type Mode, type PlayerCount } from '../rules/engine';
import { FONT, INK_NAVY, SEAT_HEX, SEAT_LIGHT, text } from '../ui/theme';
import { button, frame, pillBg, pressable, ribbon, roundButton, roundRect } from '../ui/widgets';
import { BaseScene } from './BaseScene';
import { overlay } from './Overlay';

export class Setup extends BaseScene {
  private mode: Mode = 'vs';
  private prefs!: SetupPrefs;
  private panel!: Phaser.GameObjects.NineSlice;
  private title!: Phaser.GameObjects.Container;
  private back!: Phaser.GameObjects.Container;
  private start!: Phaser.GameObjects.Container;
  private top!: Phaser.GameObjects.Container;
  private rows: Phaser.GameObjects.Container[] = [];
  private nameInput: HTMLInputElement | null = null;

  constructor() { super('Setup'); }

  create(data: { mode: Mode }) {
    this.mode = data.mode;
    const p = app.setup[this.mode];
    this.prefs = { playerCount: p.playerCount, names: p.names.slice(), kinds: p.kinds.slice() };
    if (this.mode === 'vs') this.prefs.kinds = ['human', 'computer', 'computer', 'computer'];
    this.setup();
    this.panel = frame(this, 0, 0, 100, 100);
    this.title = ribbon(this, 0, 0, 720, 145, 'Game Setup', 62);
    this.back = roundButton(this, 0, 0, 118, 'blue', 'icon_back', () => this.leave('Home'), 0.52);
    this.top = this.add.container(0, 0);
    this.start = button(this, 0, 0, { w: 640, h: 150, colour: 'green', label: 'Start', icon: 'icon_play', iconSize: 80, fontSize: 64, onClick: () => void this.begin() });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.closeInput());
    this.ready();
  }

  private leave(key: string, data?: object) {
    this.closeInput();
    this.go(key, data);
  }

  private async begin() {
    this.closeInput();
    app.setup.last = this.mode;
    app.setup[this.mode] = { playerCount: this.prefs.playerCount, names: this.prefs.names.slice(), kinds: this.prefs.kinds.slice() };
    app.saveSetup();
    if (!app.settings.howToSeen) await overlay().openHowTo();
    this.go('Decide', { config: { mode: this.mode, playerCount: this.prefs.playerCount, kinds: this.prefs.kinds, names: this.prefs.names } });
  }

  layout() {
    this.closeInput();
    const { land } = this;
    const n = this.prefs.playerCount;
    this.rows.forEach((r) => r.destroy());
    this.rows = [];
    this.top.removeAll(true);

    const pw = land ? 1520 : 920;
    const rowH = land ? 110 : 286;
    const gap = land ? 126 : 312;
    const headH = land ? 150 : 170;
    const ph = headH + n * gap + (land ? 40 : 24);
    const cx = this.W / 2;
    const top = land ? 180 : 232;
    this.panel.setSize(pw, ph).setPosition(cx, top + ph / 2);
    this.title.setPosition(cx, land ? 82 : 112);
    this.back.setPosition(land ? 110 : 90, land ? 82 : 100);
    this.start.setPosition(cx, land ? Math.min(990, top + ph + 105) : Math.min(1800, top + ph + 120));

    // Players 2 / 3 / 4
    this.top.setPosition(cx, top + (land ? 82 : 92));
    const lw = land ? 480 : 250;
    const lx = land ? -pw / 2 + 50 + lw / 2 : -pw / 2 + 40 + lw / 2;
    if (land) this.top.add(roundRect(this, lw, 92, 34, 0xf6e3c2, 1).setPosition(lx, 0));
    const lab = text(this, lx - lw / 2 + 40, -2, 'Players', land ? 50 : 54, { color: INK_NAVY });
    lab.setOrigin(0, 0.5);
    this.top.add(lab);
    const chipW = land ? 255 : 190;
    const chipH = land ? 104 : 96;
    const chipX = land ? [-80, 217, 514] : [-60, 156, 372];
    ([2, 3, 4] as PlayerCount[]).forEach((count, i) => {
      const sel = count === n;
      const chip = this.add.container(chipX[i] + (land ? 0 : 0), 0);
      const img = this.add.image(0, 0, sel ? 'chip_selected' : 'chip_normal');
      img.setDisplaySize(chipW * (sel ? 1.03 : 1), chipH * (sel ? 132 / 111 : 1));
      chip.add([img, text(this, 0, -4, String(count), land ? 60 : 56, { color: sel ? '#3a2a20' : INK_NAVY })]);
      pressable(this, chip, chipW, chipH, () => { if (this.prefs.playerCount !== count) { this.prefs.playerCount = count; this.layout(); } });
      this.top.add(chip);
    });

    // Seat cards
    SEATS_FOR[n].forEach((seat, i) => {
      const y = top + headH + i * gap + rowH / 2 - (land ? 8 : 0);
      const row = this.add.container(cx, y);
      const rw = pw - (land ? 70 : 60);
      row.add(roundRect(this, rw, rowH, land ? 30 : 36, SEAT_LIGHT[seat], 1, { w: 4, color: SEAT_HEX[seat], alpha: 0.55 }));
      const tok = this.add.image(land ? -rw / 2 + 80 : -rw / 2 + 80, land ? 4 : -48, `token_${COLOUR_KEYS[seat]}`);
      tok.setScale((land ? 92 : 112) / tok.height);
      row.add(tok);

      // Name field
      const fw = land ? 450 : 600;
      const fh = land ? 80 : 92;
      const fx = land ? -rw / 2 + 380 : 40;
      const fy = land ? 0 : -50;
      const field = this.add.container(fx, fy);
      field.add(roundRect(this, fw, fh, fh / 2, 0xffffff, 1, { w: 3, color: 0xd7c7ad }));
      const nm = text(this, -fw / 2 + 30, -2, this.prefs.names[seat], land ? 44 : 48, { color: '#26304f' });
      nm.setOrigin(0, 0.5);
      field.add(nm);
      const pencil = this.add.image(fw / 2 - 42, 0, 'icon_pencil');
      pencil.setScale((fh * 0.55) / pencil.height);
      if (seat % 2) pencil.setTint(0x777777);
      field.add(pencil);
      pressable(this, field, fw, fh, () => this.editName(seat, field, fw, fh, nm));
      row.add(field);

      // Human / Computer
      const pillW = land ? 270 : 340;
      const pillH = land ? 86 : 96;
      const hx = land ? rw / 2 - 470 : -175;
      const cxp = land ? rw / 2 - 170 : 185;
      const py = land ? 0 : 70;
      (['human', 'computer'] as const).forEach((kind) => {
        const sel = this.prefs.kinds[seat] === kind;
        const pill = this.add.container(kind === 'human' ? hx : cxp, py);
        pill.add(pillBg(this, sel ? 'pill_selected' : 'pill_unselected', pillW, pillH));
        const ic = this.add.image(-pillW / 2 + 48, -3, kind === 'human' ? 'icon_human' : 'icon_robot');
        ic.setScale((pillH * 0.62) / ic.height);
        const t = text(this, 26, -5, kind === 'human' ? 'Human' : 'Computer', land ? 38 : 42, { color: INK_NAVY });
        if (t.width > pillW - 100) t.setScale((pillW - 100) / t.width);
        pill.add([ic, t]);
        if (this.mode === 'local') {
          pressable(this, pill, pillW, pillH, () => { if (!sel) { this.prefs.kinds[seat] = kind; this.layout(); } });
        } else if (!sel) pill.setAlpha(0.5);
        row.add(pill);
      });
      this.rows.push(row);
    });
  }

  // -------------------------------------------------------------- name editing (HTML input over the field)

  private editName(seat: Seat, field: Phaser.GameObjects.Container, fw: number, fh: number, label: Phaser.GameObjects.Text) {
    this.closeInput();
    const m = field.getWorldTransformMatrix();
    const rect = this.game.canvas.getBoundingClientRect();
    const sx = rect.width / this.W;
    const sy = rect.height / this.H;
    const el = document.createElement('input');
    el.type = 'text';
    el.maxLength = 12;
    el.value = this.prefs.names[seat];
    el.setAttribute('aria-label', `Name of the ${COLOUR_KEYS[seat]} player`);
    Object.assign(el.style, {
      position: 'fixed',
      left: `${rect.left + (m.tx - fw / 2 + 14) * sx}px`,
      top: `${rect.top + (m.ty - fh / 2 + 6) * sy}px`,
      width: `${(fw - 90) * sx}px`,
      height: `${(fh - 12) * sy}px`,
      font: `800 ${Math.round((this.land ? 44 : 48) * sy)}px ${FONT}`,
      color: '#26304f',
      background: '#ffffff',
      border: 'none',
      outline: 'none',
      borderRadius: `${fh * sy}px`,
      padding: `0 ${16 * sx}px`,
      zIndex: '10',
    } as CSSStyleDeclaration);
    const commit = () => {
      if (this.nameInput !== el) return;
      const defaults = this.mode === 'vs' ? DEFAULT_VS_NAMES : DEFAULT_LOCAL_NAMES;
      const v = el.value.replace(/\s+/g, ' ').trim().slice(0, 12) || defaults[seat];
      this.prefs.names[seat] = v;
      if (label.active) label.setText(v);
      this.nameInput = null;
      el.remove();
    };
    el.addEventListener('blur', commit);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') el.blur(); e.stopPropagation(); });
    document.body.appendChild(el);
    this.nameInput = el;
    label.setText('');
    el.focus();
    el.select();
  }

  private closeInput() {
    if (this.nameInput) this.nameInput.blur();
  }
}
