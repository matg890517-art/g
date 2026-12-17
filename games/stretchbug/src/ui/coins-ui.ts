import Phaser from 'phaser';
import { PRICE, REWARD, packsError, wallet } from '../coins';
import { adBusy, watchForCoins } from '../ads';
import { coinAdLabel, coinAdState } from '../coin-ad-limit';
import { platform } from '../platform/darehop';
import { getProgress, saveForLogin } from '../save';
import { tester } from '../tester';
import { musicDuck, sfx } from '../audio';
import { FONT, NAVY } from './theme';
import { button, label, slice } from './widgets';

export const fmtCoins = (n: number) => Math.max(0, Math.floor(n)).toLocaleString('en-US');

/** Fits an image to `size` px on its longer side. */
function fit(img: Phaser.GameObjects.Image, size: number) {
  return img.setScale(size / Math.max(img.width, img.height));
}

/**
 * The Coin balance pill (coin + number) used on Home, Level Select and Play. Tapping it opens the Coins popup.
 * Follows the wallet live and shows a "+N" / "-N" float when the balance changes.
 */
export function coinPill(scene: Phaser.Scene, x: number, y: number, onClick: () => void, w = 270, h = 96) {
  const c = scene.add.container(x, y);
  c.add(slice(scene, 0, 0, 'hud_panel_wide', w, h));
  const icon = fit(scene.add.image(-w / 2 + h * 0.55, -2, 'icon_coin'), h * 0.74);
  c.add(icon);
  const txt = scene.add.text(-w / 2 + h * 1.02, -4, fmtCoins(wallet.balance), {
    fontFamily: FONT, fontSize: `${Math.round(h * 0.46)}px`, color: NAVY, fontStyle: '800',
  }).setOrigin(0, 0.5);
  c.add(txt);
  const hit = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  hit.on('pointerup', () => { sfx.click(); onClick(); });
  c.add(hit);
  let shown = wallet.balance;
  const off = wallet.onChange(() => {
    if (!txt.active) return;
    const now = wallet.balance;
    const diff = now - shown;
    shown = now;
    txt.setText(fmtCoins(now));
    if (diff !== 0) {
      scene.tweens.add({ targets: icon, scale: icon.scale * 1.25, yoyo: true, duration: 140 });
      const f = scene.add.text(x + w / 2 - 20, y - h / 2, `${diff > 0 ? '+' : '−'}${fmtCoins(Math.abs(diff))}`, {
        fontFamily: FONT, fontSize: '42px', color: diff > 0 ? '#2f7d12' : '#a2273a', fontStyle: '800',
      }).setOrigin(0.5).setStroke('#fff8e6', 8).setDepth(60);
      scene.tweens.add({ targets: f, y: f.y - 60, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => f.destroy() });
    }
  });
  scene.events.once('shutdown', off);
  c.once('destroy', off);
  return c;
}

/** A small Coin price tag (coin + number) for the top-right corner of a button. */
export function priceTag(scene: Phaser.Scene, x: number, y: number, price: number) {
  const c = scene.add.container(x, y);
  c.add(slice(scene, 0, 0, 'hud_panel_wide', 128, 58));
  c.add(fit(scene.add.image(-34, -1, 'icon_coin'), 44));
  c.add(scene.add.text(-8, -3, String(price), {
    fontFamily: FONT, fontSize: '36px', color: NAVY, fontStyle: '800',
  }).setOrigin(0, 0.5));
  return c;
}

/**
 * The Coins popup: balance, how to earn, prices, and DareHop's Coin packages (or why they can't be bought here).
 * `reason` explains why it opened (e.g. not enough Coins for a Hint). Blocks input below it.
 */
export function openCoinShop(scene: Phaser.Scene, opts: { reason?: string; onClose?: () => void } = {}) {
  const W = scene.scale.width, H = scene.scale.height;
  // With a Coin ad row the popup is 110 px taller; it starts higher so it still fits a landscape screen.
  const ad = platform.adsEnabled && !tester.on && !tester.autoplay;
  const extra = ad ? 110 : 0;
  const cx = W / 2, cy = H / 2 - (ad ? 95 : 0);
  const c = scene.add.container(0, 0).setDepth(100);
  const shade = scene.add.image(cx, H / 2, 'dim').setDisplaySize(W + 4, H + 4).setInteractive(); // swallows taps below
  c.add(shade);
  // 1.3.9: taller (same top edge) so three packs and the status line fit inside, below each other
  c.add(slice(scene, cx, cy + 75 + extra / 2, 'popup_frame', 780, 810 + extra));
  c.add(slice(scene, cx, cy - 318, 'hud_panel_wide', 360, 112));
  c.add(label(scene, cx, cy - 322, 'Coins', 56));
  c.add(fit(scene.add.image(cx - 110, cy - 200, 'icon_coin'), 104));
  const bal = label(scene, cx - 40, cy - 204, fmtCoins(wallet.balance), 76).setOrigin(0, 0.5);
  c.add(bal);
  const text = (y: number, t: string, size: number, color = NAVY) => {
    const o = scene.add.text(cx, y, t, {
      fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: '700', align: 'center', wordWrap: { width: 660 },
    }).setOrigin(0.5);
    c.add(o);
    return o;
  };
  let y = cy - 120;
  if (opts.reason) { text(y, opts.reason, 36, '#a2273a').setFontStyle('800'); y += 62; }
  text(y + 12, `Earn Coins by clearing levels:\n1 star ${REWARD[1]}  ·  2 stars ${REWARD[2]}  ·  3 stars ${REWARD[3]}`, 32);
  text(y + 96, `Undo ${PRICE.undo}  ·  Hint ${PRICE.hint} (each step)`, 32);
  const status = text(cy + 420 + extra, '', 32);
  const statusUnder = (bottom: number) => status.setY(Math.max(bottom + 44, cy + 300));   // always below the buttons
  const buyTop = y + 170 + extra;
  let busy = false;   // a purchase is waiting for DareHop

  musicDuck(0.4);
  const close = () => { off(); c.destroy(true); musicDuck(1); opts.onClose?.(); };
  const off = wallet.onChange(() => { if (bal.active) bal.setText(fmtCoins(wallet.balance)); });
  scene.events.once('shutdown', off);
  const x = button(scene, {
    x: cx + 330, y: cy - 290, w: 112, h: 104, texture: 'btn_lime_normal', pressed: 'btn_lime_pressed', icon: 'icon_close',
    onClick: close,
  });
  c.add(x);

  if (ad) {
    const rowY = y + 172;
    const left = label(scene, cx + 100, rowY - 3, '', 30).setOrigin(0, 0.5);
    const watch = button(scene, {
      x: cx - 120, y: rowY, w: 400, h: 86, texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed', icon: 'icon_coin',
      text: ' ', textSize: 32, onClick: async () => {
        if (busy) return;
        const r = await watchForCoins((on) => { scene.input.enabled = !on; });
        if (!r || !c.active) return;   // a turned device closed the popup; the Coins are in the wallet
        if (r.coins) sfx.coin();
        status.setText(r.note);
        refresh();
      },
    });
    c.add([left, watch]);
    let ready: boolean | null = null;
    const refresh = () => {
      const st = coinAdState(getProgress()), l = coinAdLabel(st);
      watch.setText(l.label);
      if (left.text !== l.note) left.setText(l.note);
      if (st.ready !== ready) { ready = st.ready; watch.setEnabled(ready); }
    };
    refresh();
    const tick = scene.time.addEvent({ delay: 500, loop: true, callback: refresh });   // the countdown
    c.once('destroy', () => tick.remove());
  }

  if (platform.canLogin) {
    // Guests: Log in, and what it does, in place of the packs
    text(buyTop + 22, wallet.buyNote, 30);
    c.add(button(scene, {
      x: cx, y: buyTop + 120, w: 340, h: 92, texture: 'btn_pill_cream_normal', pressed: 'btn_pill_cream_pressed',
      text: 'Log in', textSize: 40, onClick: async () => {
        if (busy || adBusy() || platform.loginOpen) return;
        scene.input.enabled = false;
        const r = await platform.login(saveForLogin);
        platform.event('login', { from: 'coins', status: r });
        if (r !== 'done') scene.input.enabled = true;   // after a login DareHop starts the game again: no more taps
        if (status.active) status.setText({ done: 'Loading your account…', cancelled: '', not_saved: "Your game couldn't be saved. Try again.", error: "Login didn't work. Please try again." }[r]);
      },
    }));
    text(buyTop + 232, 'Your progress and coins go with you. If your account already has a Stretchbug save, that one is used.', 28);
    statusUnder(buyTop + 276);
  } else if (!wallet.canBuy) {
    text(buyTop + 60, wallet.buyNote, 32);
  } else {
    // Coin packs from DareHop. Every outcome says what happened (1.3.8): the packs, "none set up", or the reason
    // they didn't load with a Try again button.
    const area: Phaser.GameObjects.GameObject[] = [];
    const clear = () => { for (const o of area.splice(0)) o.destroy(); };
    const show = (t: string, retry: boolean) => {
      clear();
      area.push(text(buyTop + 40, t, 30));
      if (retry) {
        const again = button(scene, {
          x: cx, y: buyTop + 150, w: 340, h: 92, texture: 'btn_pill_lime_normal', pressed: 'btn_pill_lime_pressed',
          text: 'Try again', textSize: 36, onClick: () => void load(),
        });
        c.add(again); area.push(again);
      }
      statusUnder(buyTop + (retry ? 196 : 80));
    };
    const load = async () => {
      clear();
      area.push(text(buyTop + 40, 'Loading Coin packs…', 32));
      const slow = scene.time.delayedCall(10000, () => { if (status.active) status.setText('DareHop is slow to answer…'); });
      const r = await wallet.loadPackages();
      slow.remove();
      if (!c.active) return;
      status.setText('');
      if (!r.ok) { show(packsError(r.code, r.message), r.code !== 'capability_denied' && r.code !== 'not_available'); return; }
      if (!r.packages.length) { show('No Coin packs are on sale for this game yet.', true); return; }
      clear();
      r.packages.slice(0, 3).forEach((p, i) => {
        const b = button(scene, {
          x: cx, y: buyTop + 40 + i * 98, w: 600, h: 88,
          texture: 'btn_pill_lime_normal', pressed: 'btn_pill_lime_pressed', icon: 'icon_coin',
          text: `${fmtCoins(p.coins)} Coins  ·  ${fmtCoins(p.credits)} Credits`, textSize: 34,
          onClick: async () => {
            if (busy) return;
            busy = true; status.setText('Waiting for DareHop…');
            const res = await wallet.buy(p);
            busy = false;
            if (!status.active) return;
            if (res.ok) { sfx.win(); status.setText(`+${fmtCoins(res.coins)} Coins!`); }
            else status.setText(res.code === 'cancelled' ? 'Purchase cancelled.'
              : res.code === 'insufficient_credits' ? 'Not enough DareHop Credits.'
                : res.code === 'package_not_found' ? 'That Coin pack is no longer on sale.'
                  : `Couldn't buy Coins (${res.code}).`);
          },
        });
        c.add(b); area.push(b);
      });
      statusUnder(buyTop + 40 + (Math.min(3, r.packages.length) - 1) * 98 + 44);
    };
    void load();
  }
  return c;
}
