/** "Watch ad · +25 Coins" for the Get Coins popups (garage and battle), with its countdown. */
import type Phaser from "phaser";
import { coinAdState, coinAdTexts } from "../core/coinAd";
import { store } from "../game/app";
import { watchCoinAd } from "../game/ads";
import { sfx } from "../audio/sfx";
import { button, C, text } from "./kit";

/** Adds the button at `y` of a popup and its line under it. `onPaid` runs after Coins were added. */
export function addWatchCoins(s: Phaser.Scene, root: Phaser.GameObjects.Container, y: number, onPaid: () => void): void {
  const now = () => coinAdState(store.data, new Date());
  const first = now();
  const b = button(s, 0, y, { w: 340, h: 56, label: coinAdTexts(first).label, color: C.orange, size: 22, disabled: !first.ready }, async () => {
    const r = await watchCoinAd(s);
    if (!r) return;
    if (r.coins > 0) sfx.play("coin");
    if (!root.active) return; // the screen was rebuilt meanwhile
    show();
    note.setText(r.note);
    if (r.coins > 0) onPaid();
  });
  const note = text(s, 0, y + 42, coinAdTexts(first).note, { size: 18, color: C.inkS, stroke: 0 });
  root.add([b, note]);
  const show = () => {
    const st = now();
    b.setLabel(coinAdTexts(st).label);
    b.setDisabled(!st.ready);
  };
  // only the countdown needs the timer
  const timer = s.time.addEvent({
    delay: 500,
    loop: true,
    callback: () => {
      if (!b.isDisabled()) return;
      show();
      if (!b.isDisabled()) note.setText(coinAdTexts(now()).note);
    },
  });
  root.once("destroy", () => timer.remove());
}
