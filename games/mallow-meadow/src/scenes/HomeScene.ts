import { sound } from "../audio/sound";
import { fmt, store } from "../state/store";
import { button, coinPill, iconButton, text } from "../ui/widgets";
import { BaseScene } from "./BaseScene";
import { openPopup } from "./PopupScene";

/**
 * Screen 02 — Home: logo, large central Play, coin counter, settings, Map shortcut.
 * No premium currency, lives, ads, piggy bank, wheel, daily rewards or events.
 */
export class HomeScene extends BaseScene {
  private coinText?: Phaser.GameObjects.Text;
  private refresh = () => this.coinText?.setText(fmt(store.p.coins));

  constructor() { super("Home"); }

  create() {
    sound.setTrack("menu");
    this.build();
    store.coinListeners.add(this.refresh);
    this.events.once("shutdown", () => store.coinListeners.delete(this.refresh));
  }

  build() {
    const P = this.portrait;
    this.bg("bg-home");
    const pill = coinPill(this, P ? 183 : 182, P ? 100 : 86, P ? 86 : 86, fmt(store.p.coins), () => openPopup(this, { kind: "shop" }));
    this.coinText = pill.t;
    iconButton(this, P ? 990 : 1824, P ? 100 : 86, "ui-btn-settings", P ? 108 : 106, () => openPopup(this, { kind: "settings" }));
    const logo = this.add.image(P ? 540 : 960, P ? 557 : 317, "logo");
    logo.setScale((P ? 865 : 806) / logo.width);
    const play = button(this, P ? 540 : 960, P ? 1176 : 662, "primary", P ? 716 : 634, P ? 300 : 210, "Play", () => this.play(), { fontSize: P ? 140 : 112 });
    this.tweens.add({ targets: play, scale: 1.03, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    const mx = P ? 131 : 131, my = P ? 1726 : 941;
    iconButton(this, mx, my, "ui-btn-map", 173, () => this.scene.start("Map"));
    text(this, mx, my + 70, "Map", { size: 40, weight: 700, color: "#ffffff", stroke: "#6347a6", strokeW: 6 });
  }

  private play() {
    this.scene.start("Map", { openLevel: store.p.unlocked });
  }
}
