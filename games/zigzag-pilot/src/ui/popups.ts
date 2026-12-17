/**
 * Popups shared by Home and the in-level screens: Settings and How to Play (designs 13, 14),
 * plus the common popup frame used by Pause, Crash, Level Complete, Practice Complete and the
 * Endless result.
 */
import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { platform } from '../platform';
import type { Frame } from '../scenes/common';
import { darkPill, dim, hslice, img, nslice, ribbon, roundButton, txt } from './kit';
import { LivePreview } from '../render/livepreview';
import type { ClipId } from '../render/demos';
import { BOOST_S, REVERSE_S, STEEP_S } from '../engine/constants';
import { VERSION, tapCounter, test } from '../testtools';

type C = Phaser.GameObjects.Container;
export interface Rect { x: number; y: number; w: number; h: number }

/** Dim layer + popup frame + title ribbon (+ close button). Coordinates in design space. */
export function popup(sc: Phaser.Scene, f: Frame, parent: C, r: Rect, title: { color: 'coral' | 'cyan' | 'violet'; label: string; icon?: string; w: number; h: number; y: number },
  onClose?: { x: number; y: number; d: number; fn: () => void }) {
  const layer = sc.add.container(0, 0);
  dim(sc, layer, f.W, f.H);
  const d = sc.add.container(f.ox, f.oy);
  layer.add(d);
  nslice(sc, d, 'popup_frame', r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, 70, f.L ? 1 : 1);
  ribbon(sc, d, title.color, r.x + r.w / 2, title.y, title.w, title.h, title.label, title.icon);
  if (onClose) roundButton(sc, d, onClose.x, onClose.y, onClose.d, 'round_icon_button_coral', 'icon_close_x', onClose.fn);
  parent.add(layer);
  if (platform.paused) return { layer, d }; // drawn at once: DareHop's pause stops the tweens
  layer.setAlpha(0);
  sc.tweens.add({ targets: layer, alpha: 1, duration: 140 });
  d.setScale(0.96);
  d.setPosition(f.ox + (f.bw * 0.04) / 2, f.oy + (f.bh * 0.04) / 2);
  sc.tweens.add({ targets: d, scale: 1, x: f.ox, y: f.oy, duration: 180, ease: 'Back.Out' });
  return { layer, d };
}

// ---------------- Settings ----------------
export function settingsPopup(sc: Phaser.Scene, f: Frame, parent: C, onClose: () => void) {
  const L = f.L;
  const R = L ? { x: 576, y: 344, w: 768, h: 448 } : { x: 92, y: 703, w: 896, h: 555 };
  const { layer, d } = popup(sc, f, parent, R, { color: 'coral', label: 'Settings', icon: 'icon_settings_gear', w: L ? 416 : 412, h: L ? 100 : 92, y: L ? 338 : 700 },
    { x: L ? 1326 : 959, y: L ? 362 : 728, d: L ? 92 : 92, fn: () => { layer.destroy(); onClose(); } });
  const rows: { label: string; on: () => boolean; set: (v: boolean) => void; icons: [string, string] }[] = [
    { label: 'Sound', on: () => app.save.sound, set: (v) => { app.save.sound = v; }, icons: ['icon_sound_on', 'icon_sound_off'] },
    { label: 'Music', on: () => app.save.music, set: (v) => { app.save.music = v; }, icons: ['icon_music_on', 'icon_music_off'] },
  ];
  rows.forEach((row, k) => {
    const y = L ? 512 + k * 156 : 902 + k * 185, x0 = L ? 624 : 142, w = L ? 672 : 796, h = L ? 120 : 142;
    hslice(sc, d, 'settings_row_panel', x0 + w / 2, y, w, h, 80);
    const icon = img(sc, d, x0 + (L ? 66 : 70), y, row.icons[row.on() ? 0 : 1], undefined, L ? 50 : 56);
    txt(sc, d, x0 + (L ? 116 : 130), y, row.label, L ? 46 : 50, { ox: 0 });
    const tg = sc.add.container(x0 + w - (L ? 112 : 130), y);
    const tw = L ? 170 : 206, th = tw * 0.52;
    const im = img(sc, tg, 0, 0, row.on() ? 'toggle_on' : 'toggle_off', tw, th);
    const lab = txt(sc, tg, row.on() ? -tw * 0.18 : tw * 0.17, 0, row.on() ? 'ON' : 'OFF', th * 0.36, { shadow: false });
    tg.setSize(tw + 40, th + 30).setInteractive(new Phaser.Geom.Rectangle(0, 0, tw + 40, th + 30), Phaser.Geom.Rectangle.Contains);
    tg.on('pointerup', () => {
      row.set(!row.on());
      const on = row.on();
      im.setFrame(on ? 'toggle_on' : 'toggle_off').setDisplaySize(tw, th);
      lab.setText(on ? 'ON' : 'OFF').setX(on ? -tw * 0.18 : tw * 0.17);
      icon.setFrame(row.icons[on ? 0 : 1]);
      app.applyAudio();
      app.persist();
      audio.play('click');
    });
    d.add(tg);
  });
  // 1.2: version number. Tapping it 5 times quickly turns TEST MODE on or off (test link only;
  // never on DareHop for real players).
  const vy = R.y + R.h - (L ? 30 : 36);
  const label = () => `v${VERSION}${test.mode ? '  ·  TEST MODE' : ''}`;
  const vt = txt(sc, d, R.x + R.w / 2, vy, label(), L ? 24 : 28, { semi: true, color: test.mode ? '#ffd84a' : '#9c94d8', shadow: false });
  const taps = tapCounter();
  vt.setInteractive().on('pointerup', () => {
    if (!taps(sc.time.now) || !test.toggle()) return;
    audio.play('click');
    if (vt.active) vt.setText(label()).setColor(test.mode ? '#ffd84a' : '#9c94d8');
  });
  return layer;
}

// ---------------- How to Play ----------------
/**
 * 1.1 (owner: "update the how to play for real game play"): every page plays a short live clip of
 * the real game (render/demos + LivePreview), with a HOLD / RELEASE light for the finger.
 */
const PAGES: [ClipId, string, string][] = [
  ['fly', 'Hold to go up, release to go down', 'Hold: the ship climbs at 45°. Let go: it dives.'],
  ['slide', 'Slide on floors and ceilings', 'Touching a flat floor or ceiling is safe.'],
  ['hazards', 'Avoid spikes, gears and mines', 'Spikes, thorn wheels, gears, neon mines and walls end the run.'],
  ['finish', 'Reach the portal', 'Fly into the portal at the end to clear the level.'],
  ['reverse', 'Reverse ring', `For ${REVERSE_S} seconds: hold goes down, release goes up.`],
  ['boost', 'Boost ring', `For ${BOOST_S} seconds the game runs faster.`],
  ['steep', 'Steep ring', `For ${STEEP_S} seconds: sharper climbs and dives.`],
  ['coin', 'Big coins', '+5 coins each (each coin pays once per level).'],
  ['checkpoint', 'Checkpoint ring', 'Crash after it: continue there once, free. Other times: Revive with coins.'],
  ['warp', 'Warp', 'In at the violet ring, out at the cyan one a moment later.'],
];

export function howToPopup(sc: Phaser.Scene, f: Frame, parent: C, onClose: () => void, startPage = 0) {
  platform.event('how_to_play_open');
  if (!app.save.howToSeen) { app.save.howToSeen = true; app.persist(); }
  const L = f.L;
  const R = L ? { x: 304, y: 164, w: 1312, h: 820 } : { x: 64, y: 362, w: 952, h: 1279 };
  const { layer, d } = popup(sc, f, parent, R, { color: 'cyan', label: 'How to Play', icon: 'icon_book', w: L ? 472 : 497, h: L ? 96 : 100, y: L ? 160 : 355 },
    { x: L ? 1600 : 987, y: L ? 180 : 373, d: L ? 92 : 92, fn: () => { layer.destroy(); onClose(); } });
  let page = Math.min(startPage, PAGES.length - 1);
  let body: C | null = null;
  let clip: LivePreview | null = null;
  let light: { on: Phaser.GameObjects.Text; off: Phaser.GameObjects.Text; dot: Phaser.GameObjects.Arc } | null = null;
  const tick = (_: number, dt: number) => {
    if (!clip) return;
    clip.update(dt);
    if (light) { light.on.setVisible(clip.held); light.off.setVisible(!clip.held); light.dot.setFillStyle(clip.held ? 0x5ff4ff : 0x4a4380); }
  };
  sc.events.on('update', tick);
  layer.once('destroy', () => { sc.events.off('update', tick); clip?.destroy(); clip = null; });
  const show = () => {
    clip?.destroy();
    clip = null;
    body?.destroy();
    body = sc.add.container(0, 0);
    d.add(body);
    const pic: Rect = L ? { x: 464, y: 244, w: 992, h: 436 } : { x: 121, y: 448, w: 838, h: 611 };
    // Live clip of the real game inside our neon border (like the Home preview).
    const inset = 6;
    clip = new LivePreview(sc, body, pic.x + inset, pic.y + inset, pic.w - inset * 2, pic.h - inset * 2, app.save.equipped, PAGES[page][0]);
    clip.rt.setOrigin(0, 0);
    nslice(sc, body, 'preview_border', pic.x + pic.w / 2, pic.y + pic.h / 2, pic.w, pic.h, 70);
    // The finger: HOLD lights up while the clip holds, RELEASE while it lets go.
    const lw = L ? 230 : 240, lh = L ? 62 : 66, lx = pic.x + 28 + lw / 2, ly = pic.y + pic.h - 28 - lh / 2;
    darkPill(sc, body, lx, ly, lw, lh, 'cyan');
    const dot = sc.add.circle(lx - lw / 2 + lh * 0.55, ly, lh * 0.2, 0x4a4380);
    body.add(dot);
    const on = txt(sc, body, lx + lh * 0.2, ly, 'HOLD', lh * 0.5, { semi: true, color: '#7ff4ff' });
    const off = txt(sc, body, lx + lh * 0.2, ly, 'RELEASE', lh * 0.5, { semi: true, color: '#b9b2e0' });
    light = { on, off, dot };
    const cx = R.x + R.w / 2;
    txt(sc, body, cx, L ? 748 : 1144, PAGES[page][1], L ? 56 : 50, { italic: true, maxW: L ? 1160 : 860 });
    txt(sc, body, cx, L ? 812 : 1222, PAGES[page][2], L ? 34 : 34, { semi: true, color: '#d9d2ff', wrap: L ? 1100 : 820 });
    // Page dots: page_dot_on (cyan pill) for the current page, page_dot_off for the others.
    const dy = L ? 936 : 1549;
    const N = PAGES.length, last = N - 1;
    const dx0 = cx - ((N - 1) / 2) * (L ? 40 : 34);
    for (let k = 0; k < N; k++) {
      const x = dx0 + k * (L ? 40 : 34) + (k > page ? 12 : k < page ? -12 : 0);
      img(sc, body, x, dy, k === page ? 'page_dot_on' : 'page_dot_off', undefined, k === page ? 30 : 22);
    }
    const ay = L ? 462 : 1549, ad = L ? 92 : 100;
    roundButton(sc, body, L ? 382 : 164, ay, ad, 'round_icon_button_violet', page === 0 ? 'icon_back_arrow_dim' : 'icon_back_arrow', () => { page--; show(); }, page === 0, page === 0 ? 0.62 : 0.42);
    roundButton(sc, body, L ? 1538 : 917, ay, ad, 'round_icon_button_violet', page === last ? 'icon_next_arrow_dim' : 'icon_next_arrow', () => { page++; show(); }, page === last, 0.62);
  };
  show();
  return layer;
}
