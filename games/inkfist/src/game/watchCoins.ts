/** "Watch ad · +50 Coins" for the Coins popups (menu and stage), with its countdown. */
import type Phaser from "phaser";
import { coinAdState, coinAdTexts } from "../core/coinAd";
import { watchCoinAd } from "./ads";
import { platform } from "./platform";
import { sfx } from "./audio";
import { button, txt } from "./ui";

/** Room the button and its line take in the popup (× the screen scale). */
export const WATCH_COINS_H = 84;

/** Adds the button (centred at x, y) and the line under it. `onPaid` runs after Coins were added. */
export function addWatchCoins(s: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, pw: number, sc: number, onPaid: () => void): void {
  const now = () => coinAdState(platform.save, new Date());
  let ready = now().ready;
  const b = button(s, x, y, Math.min(pw - 40, 380 * sc), 48 * sc, coinAdTexts(now()).label, async () => {
    const r = await watchCoinAd(s);
    if (!r) return;
    if (r.coins > 0) sfx.coin();
    if (!c.active) return; // the screen was rebuilt meanwhile
    show();
    note.setText(r.note);
    if (r.coins > 0) onPaid();
  }, { size: 20 * sc, fill: 0xfde7a8 });
  const note = txt(s, x, y + 38 * sc, coinAdTexts(now()).note, 16 * sc, "#4a4550", "600").setOrigin(0.5);
  c.add([b, note]);
  const show = () => {
    const st = now();
    b.label.setText(coinAdTexts(st).label);
    if (st.ready !== ready) b.setEnabled(st.ready);
    ready = st.ready;
  };
  if (!ready) b.setEnabled(false);
  // only the countdown needs the timer
  const timer = s.time.addEvent({
    delay: 500,
    loop: true,
    callback: () => {
      if (ready) return;
      show();
      if (ready) note.setText(coinAdTexts(now()).note);
    },
  });
  c.once("destroy", () => timer.remove());
}
