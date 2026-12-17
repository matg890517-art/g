import Phaser from "phaser";
import { panel, text, Button } from "./ui";
import { store } from "./save";
import { platform } from "../platform/platform";
import { UI } from "./art";
import { sfx } from "./audio";
import { ads, adMiss } from "./ads";
import { coinAdState, coinAdText } from "../logic/coin-ad";
import { loginRows } from "../logic/coins-layout";

export interface Popup {
  root: Phaser.GameObjects.Container;
  /** Inner content container centred on the panel. */
  body: Phaser.GameObjects.Container;
  pw: number;
  ph: number;
  close: () => void;
}

/** Size unit for popups: about 1/20 of the short screen side. */
export function popupUnit(scene: Phaser.Scene): number {
  const { width: w, height: h } = scene.scale;
  return Math.min(w / 12, h / 18, Math.min(w, h) / 9);
}

export function openPopup(scene: Phaser.Scene, title: string, pwU: number, phU: number, onClose?: () => void): Popup {
  const { width: w, height: h } = scene.scale;
  const u = popupUnit(scene);
  const root = scene.add.container(0, 0).setDepth(1000);
  // Stay on screen where the camera scrolls (the level map).
  const follow = () => root.setPosition(scene.cameras.main.scrollX, scene.cameras.main.scrollY);
  follow();
  scene.events.on("postupdate", follow);
  root.once("destroy", () => scene.events.off("postupdate", follow));
  const dim = scene.add.rectangle(0, 0, w, h, 0x0b1a2a, 0.55).setOrigin(0).setInteractive();
  root.add(dim);
  const pw = pwU * u, ph = phU * u;
  const pan = panel(scene, w / 2, h / 2 + u * 0.3, pw, ph, title);
  root.add(pan);
  const body = scene.add.container(w / 2, h / 2 + u * 0.3);
  root.add(body);
  pan.setScale(0.8);
  body.setScale(0.8);
  scene.tweens.add({ targets: [pan, body], scale: 1, duration: 180, ease: "Back.Out" });
  const close = () => {
    root.destroy();
    onClose?.();
  };
  return { root, body, pw, ph, close };
}

/**
 * Coins popup: the Coin ad where DareHop shows ads, and the packages DareHop sells for this game (never hardcoded
 * prices), or Log in for guests. `noAds`: opened from an editor test. `onClose`: the player closed it.
 */
export function openCoinsPopup(scene: Phaser.Scene, onChange?: () => void, opts: { noAds?: boolean; onClose?: () => void } = {}): Popup {
  const u = popupUnit(scene);
  const ad = ads.on && !opts.noAds;
  const guest = platform.canLogin && !opts.noAds ? loginRows(ad) : null;
  const p = openPopup(scene, "Coins", 8.4, guest?.height ?? (ad ? 12.6 : 10), opts.onClose);
  const balance = text(scene, 0, -p.ph / 2 + u * 1.6, `${store.coins}`, u * 0.9);
  const coin = scene.add.image(-balance.width / 2 - u * 0.6, balance.y, "coin").setDisplaySize(u * 0.8, u * 0.8);
  p.body.add([coin, balance]);
  const showBalance = () => { balance.setText(`${store.coins}`); coin.x = -balance.width / 2 - u * 0.6; };
  if (ad) addCoinAd(scene, p, u, () => { showBalance(); onChange?.(); });
  const note = text(scene, 0, p.ph / 2 - u * 2.4, "", u * 0.36, "#5b6475", 600).setWordWrapWidth(p.pw * 0.84);
  p.body.add(note);
  const close = new Button(scene, 0, p.ph / 2 - u * 1.1, u * 3.4, u * 1.05, "Close", () => p.close(), { color: UI.blue });
  p.body.add(close);

  if (guest) {
    note.setText("Log in to buy Coin packs. You also earn Coins by winning levels.");
    addLogin(scene, p, u, guest);
    return p;
  }
  note.setText("Loading…");
  void platform.packages().then((packs) => {
    if (!p.root.active) return;
    if (!packs.length) {
      note.setText(platform.info.signedIn
        ? "Coin packs are not on sale for this game yet. Win levels to earn Coins."
        : "Sign in to DareHop to buy Coin packs. You also earn Coins by winning levels.");
      return;
    }
    note.setText("You also earn Coins by winning levels.");
    const top = -p.ph / 2 + u * (ad ? 5.1 : 2.9);
    packs.slice(0, 4).forEach((pk, i) => {
      const y = top + i * u * 1.35;
      const b = new Button(scene, 0, y, p.pw * 0.84, u * 1.15, `${pk.title}: ${pk.coins.toLocaleString()} for ${pk.credits} Credits`, async () => {
        b.setDisabled(true);
        const total = await platform.buy(pk.id);
        if (!p.root.active) return;
        b.setDisabled(false);
        if (total !== null) {
          sfx.play("coin");
          showBalance();
          store.save();
          onChange?.();
        }
      }, { color: UI.orange, textSize: u * 0.38 });
      p.body.add(b);
    });
  });
  return p;
}

const LOGIN_NOTE = "Your progress and coins go with you. If your account already has a Puffling Pop save, that one is used.";
const LOADING = "Loading your account…";

/** Guests: "Log in" and the line under it. After a login DareHop starts the game again, signed in. */
function addLogin(scene: Phaser.Scene, p: Popup, u: number, at: { login: number; note: number }): void {
  const note = text(scene, 0, -p.ph / 2 + u * at.note, platform.loginOpen ? LOADING : LOGIN_NOTE, u * 0.36, "#5b6475", 600).setOrigin(0.5, 0).setWordWrapWidth(p.pw * 0.84);
  const show = (message: string | null) => {
    if (!p.root.active) return;
    note.setText(message === null ? LOADING : message || LOGIN_NOTE);
    b.setDisabled(platform.loginOpen);
  };
  const b = new Button(scene, 0, -p.ph / 2 + u * at.login, p.pw * 0.84, u * 1.1, "Log in", async () => {
    b.setDisabled(true);
    const r = await ads.logIn();
    show(r && r.done ? null : r?.message ?? "");
  }, { color: UI.blue, textSize: u * 0.46, disabled: platform.loginOpen });
  p.body.add([b, note]);
  if (platform.loginOpen) void ads.login.then(show);
}

/** "Watch ad: +25 coins": ready, counting down to the next one, or used up for today. */
function addCoinAd(scene: Phaser.Scene, p: Popup, u: number, onCoins: () => void): void {
  const note = text(scene, 0, -p.ph / 2 + u * 3.9, "", u * 0.34, "#5b6475", 600);
  const b = new Button(scene, 0, -p.ph / 2 + u * 3.0, p.pw * 0.84, u * 1.2, "Watch ad", async () => {
    const r = await ads.coins();
    if (!r || !p.root.active) return;
    show();
    if (!r.rewarded) { note.setText(adMiss(r, "coins")); return; }
    if (!r.coins) return;
    sfx.play("coin");
    note.setText(`+${r.coins} coins! ${note.text}`);
    onCoins();
  }, { color: UI.green, icon: "play", textSize: u * 0.46 });
  p.body.add([b, note]);
  let ready: boolean | null = null;
  const show = () => {
    const st = coinAdState(store.p, new Date());
    const { label, note: line } = coinAdText(st);
    b.setLabel(label);
    // The line under the button is left alone while it only counts down (it may say "+25 coins!").
    if (st.ready !== ready) { ready = st.ready; b.setDisabled(!st.ready); note.setText(line); }
  };
  show();
  // Only the countdown needs the timer; it ends with the popup.
  const timer = scene.time.addEvent({ delay: 500, loop: true, callback: () => { if (b.disabled) show(); } });
  p.root.once("destroy", () => timer.remove());
}
