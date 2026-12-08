// The Coins popup: balance, and DareHop Coin packages when this game may sell them.
// Prices are never in the game: the list is whatever economy.getPackages() returns.
import Phaser from "phaser";
import { app } from "../game/app";
import { audio } from "../game/audio";
import { platform } from "../shell/platform";
import { button, popup, panelOf, text, UI } from "../ui/ui";

export function openCoins(scene: Phaser.Scene, onClose: () => void, needed?: number) {
  const p = popup(scene, 520, 420, "Coins");
  const P = panelOf(p);
  const bal = text(scene, 0, -100, `You have ${app.coins} Coins`, 22, UI.gold);
  P.add(bal);
  if (needed) P.add(text(scene, 0, -68, `This needs ${needed} Coins.`, 17, UI.dim, "500"));
  const close = () => { p.destroy(); (scene as unknown as { openPopup: unknown }).openPopup = null; onClose(); };
  (scene as unknown as { openPopup: unknown }).openPopup = p;
  const msg = text(scene, 0, 0, "", 17, UI.dim, "500").setWordWrapWidth(440);
  P.add(msg);
  if (!platform.canBuy) {
    msg.setText(platform.hasDareHopCoins
      ? "Earn Coins by clearing levels (+20) and collecting stars (+5 each)."
      : "Earn Coins by clearing levels (+20) and collecting stars (+5 each).\nSign in to DareHop to keep Coins on your account.");
  } else {
    msg.setText("Loading…");
    void platform.getPackages().then((packs) => {
      if (!p.active) return;
      msg.setText(packs.length ? "" : "No Coin packages right now. Earn Coins by playing.");
      packs.slice(0, 4).forEach((pk, i) => {
        P.add(button(scene, 0, -30 + i * 56, 380, 48, `${pk.title} · ${pk.coins.toLocaleString()} Coins`, async () => {
          const r = await platform.buy(pk.id);
          if (r.ok && typeof r.coinsTotal === "number") { app.boughtCoins(r.coinsTotal); audio.play("coins"); bal.setText(`You have ${app.coins} Coins`); }
        }, UI.orange, 17));
      });
    });
  }
  P.add(button(scene, 0, 170, 180, 44, "Back", close, UI.grey, 18));
  return p;
}
