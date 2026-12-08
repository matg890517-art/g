import Phaser from "phaser";
import { panel, text, Button } from "./ui";
import { store } from "./save";
import { platform } from "../platform/platform";
import { UI } from "./art";
import { sfx } from "./audio";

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

/** Coins popup: the packages DareHop sells for this game (never hardcoded prices). */
export function openCoinsPopup(scene: Phaser.Scene, onChange?: () => void): void {
  const u = popupUnit(scene);
  const p = openPopup(scene, "Coins", 8.4, 10);
  const balance = text(scene, 0, -p.ph / 2 + u * 1.6, `${store.coins}`, u * 0.9);
  const coin = scene.add.image(-balance.width / 2 - u * 0.6, balance.y, "coin").setDisplaySize(u * 0.8, u * 0.8);
  p.body.add([coin, balance]);
  const note = text(scene, 0, p.ph / 2 - u * 2.4, "", u * 0.36, "#5b6475", 600).setWordWrapWidth(p.pw * 0.84);
  p.body.add(note);
  const close = new Button(scene, 0, p.ph / 2 - u * 1.1, u * 3.4, u * 1.05, "Close", () => p.close(), { color: UI.blue });
  p.body.add(close);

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
    const top = -p.ph / 2 + u * 2.9;
    packs.slice(0, 4).forEach((pk, i) => {
      const y = top + i * u * 1.35;
      const b = new Button(scene, 0, y, p.pw * 0.84, u * 1.15, `${pk.title}: ${pk.coins.toLocaleString()} for ${pk.credits} Credits`, async () => {
        b.setDisabled(true);
        const total = await platform.buy(pk.id);
        if (!p.root.active) return;
        b.setDisabled(false);
        if (total !== null) {
          sfx.play("coin");
          balance.setText(`${store.coins}`);
          store.save();
          onChange?.();
        }
      }, { color: UI.orange, textSize: u * 0.38 });
      p.body.add(b);
    });
  });
}
