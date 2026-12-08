/**
 * 1.2 Coins window (owner: "the connection with darehop (coin pack enable)"). Shows the balance and
 * where the coins are kept, and the Coin packages DareHop sells for this game (prices are set in
 * the developer console; the game only sends a package id and DareHop shows its own dialog).
 * Every outcome is said in words.
 */
import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { type CoinPack, type CoinsError, platform } from '../platform';
import type { Frame } from '../scenes/common';
import { button, hslice, img, txt } from './kit';
import { popup } from './popups';

type C = Phaser.GameObjects.Container;

const MSG: Record<CoinsError, string> = {
  guest: 'Sign in to DareHop to buy Coin packs. Coins you earn by playing still count.',
  no_grant: 'Coin packs are not on sale for this game yet.',
  outside: 'Coin packs can be bought when you play on DareHop.',
  empty: 'No Coin packs are on sale for this game yet.',
  slow: 'DareHop is slow to answer. Try again in a moment.',
  network: "Couldn't reach DareHop. Check your connection and try again.",
  cancelled: 'Nothing was bought.',
  insufficient_credits: 'Not enough Credits for this pack. Get Credits on DareHop first.',
  wallet_locked: 'Your DareHop wallet is locked right now. Try again later.',
  package_not_found: 'That pack is no longer on sale. The list was refreshed.',
  error: 'Something went wrong. Try again.',
};
const RETRY: CoinsError[] = ['slow', 'network', 'error'];

const fmt = (n: number) => n.toLocaleString('en-US');

/** Opens the Coins window. onClose runs when it closes (after a purchase too). */
export function coinsPopup(sc: Phaser.Scene, f: Frame, parent: C, onClose: () => void) {
  const L = f.L;
  const R = L ? { x: 500, y: 214, w: 920, h: 660 } : { x: 70, y: 560, w: 940, h: 900 };
  let closed = false;
  const { layer, d } = popup(sc, f, parent, R, { color: 'violet', label: 'Coins', icon: 'icon_coin', w: L ? 380 : 380, h: L ? 100 : 92, y: R.y + 4 },
    { x: R.x + R.w - 18, y: R.y + 26, d: 92, fn: () => close() });
  const close = () => { if (closed) return; closed = true; layer.destroy(); onClose(); };
  const cx = R.x + R.w / 2;

  // Balance and where it's kept.
  const balY = R.y + (L ? 118 : 120);
  const bal = sc.add.container(cx, balY);
  d.add(bal);
  const drawBal = () => {
    bal.removeAll(true);
    const coin = img(sc, bal, 0, 0, 'icon_coin', undefined, L ? 58 : 62);
    const t = txt(sc, bal, 0, 0, fmt(app.save.coins), L ? 54 : 58, { color: '#ffe27a' });
    const w = coin.displayWidth + 16 + t.width - 16;
    coin.setX(-w / 2 + coin.displayWidth / 2);
    t.setOrigin(0, 0.5).setX(-w / 2 + coin.displayWidth + 16 - 6);
  };
  drawBal();
  const where = app.coinsAt === 'darehop' ? 'Your coins are kept on your DareHop account.' : platform.signedIn || !platform.coinsBlock() ? 'Your coins are kept in this game.' : 'Your coins are kept in this game on this device.';
  txt(sc, d, cx, balY + (L ? 52 : 58), where, L ? 26 : 30, { semi: true, color: '#cfc8ff' });
  const onCoins = () => drawBal();
  sc.game.events.on('coins', onCoins);
  layer.once('destroy', () => sc.game.events.off('coins', onCoins));

  // The packs area (redrawn for each state).
  const area = sc.add.container(0, 0);
  d.add(area);
  const top = balY + (L ? 100 : 112), bottom = R.y + R.h - (L ? 40 : 46);
  let busy = false;

  const message = (text: string, retry: boolean) => {
    area.removeAll(true);
    txt(sc, area, cx, top + (bottom - top) * (retry ? 0.36 : 0.45), text, L ? 34 : 38, { semi: true, color: '#e6e0ff', wrap: R.w - 120, align: 'center' });
    if (retry) button(sc, area, { x: cx, y: top + (bottom - top) * 0.7, w: 300, h: 110, color: 'cyan', label: 'Retry', onClick: () => void load() });
  };

  const showPacks = (packs: CoinPack[], note?: string) => {
    area.removeAll(true);
    const list = packs.slice(0, 4);
    const cols = 1; // one pack per row: room for the coins, the name and the price
    const rows = Math.ceil(list.length / cols);
    const gap = L ? 22 : 24;
    const noteH = note ? (L ? 54 : 60) : 0;
    const w = (R.w - 80 - (cols - 1) * gap) / cols;
    const h = Math.min(L ? 150 : 150, (bottom - top - noteH - (rows - 1) * gap) / rows);
    list.forEach((p, k) => {
      const x = R.x + 40 + (k % cols) * (w + gap) + w / 2, y = top + noteH + Math.floor(k / cols) * (h + gap) + h / 2;
      hslice(sc, area, 'settings_row_panel', x, y, w, h, 80);
      img(sc, area, x - w / 2 + h * 0.5, y, 'icon_coin', undefined, h * 0.5);
      const tx = x - w / 2 + h * 0.9;
      txt(sc, area, tx, y - h * 0.15, `${fmt(p.coins)} Coins`, h * 0.28, { ox: 0, color: '#ffe27a', maxW: w * 0.5 });
      if (p.title) txt(sc, area, tx, y + h * 0.2, p.title, h * 0.19, { ox: 0, semi: true, color: '#cfc8ff', maxW: w * 0.5 });
      const bw = Math.min(w * 0.36, 260), bh = h * 0.66;
      button(sc, area, { x: x + w / 2 - bw / 2 - 18, y, w: bw, h: bh, color: 'cyan', label: `${fmt(p.credits)} Credits`, size: bh * 0.34, onClick: () => void buy(p) });
    });
    if (note) txt(sc, area, cx, top + noteH / 2 - 6, note, L ? 28 : 32, { semi: true, color: '#ffd36a', wrap: R.w - 100, align: 'center' });
  };

  let packs: CoinPack[] = [];
  const load = async () => {
    message('Loading Coin packs…', false);
    const r = await platform.packages();
    if (closed) return;
    if ('error' in r) { message(MSG[r.error], RETRY.includes(r.error)); return; }
    packs = r.packs;
    showPacks(packs);
  };

  const buy = async (p: CoinPack) => {
    if (busy) return;
    busy = true;
    const r = await platform.buy(p.id);
    busy = false;
    if (closed) return;
    if ('error' in r) {
      if (r.error === 'package_not_found') { await load(); if (!closed && packs.length) showPacks(packs, MSG.package_not_found); return; }
      if (r.error === 'cancelled') { showPacks(packs); return; }
      showPacks(packs, MSG[r.error]);
      return;
    }
    app.store.bought(r.total);
    platform.event('coin_pack', { id: p.id, coins: r.coins });
    audio.play('buy');
    showPacks(packs, `+${fmt(r.coins)} Coins!`);
  };

  void load();
  return layer;
}
