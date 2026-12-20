/** Garage: browse the 4 tanks, see stats and booster, buy with coins, select. Kit art (+ recoloured kit parts). */
import Phaser from "phaser";
import { BOOSTERS, PLAYER_TANKS } from "../data/tanks";
import { SW } from "../debug/switches";
import { store } from "../game/app";
import { platform } from "../platform/platform";
import { adBusy, adsOn, coinsOffered, loginOn } from "../game/ads";
import { addLogin } from "../ui/login";
import { addWatchCoins } from "../ui/watchCoins";
import { button, C, dim, iconButton, panel, popIn, text, uiScale } from "../ui/kit";
import { ICON, size } from "../art/art";
import { tankPicture } from "../art/tankRig";
import { sfx } from "../audio/sfx";

export class GarageScene extends Phaser.Scene {
  private idx = 0;
  private openCoins = false;
  /** The Get Coins popup is open. */
  private coinsShown = false;
  constructor() {
    super("garage");
  }
  init(data: { coins?: boolean }): void {
    this.idx = Math.max(0, PLAYER_TANKS.findIndex((t) => t.id === store.data.tank));
    this.openCoins = !!data?.coins;
  }
  create(): void {
    platform.gameplayStop();
    this.build();
    this.scale.on("resize", this.onResize, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.onResize, this));
    this.input.keyboard?.on("keydown-LEFT", () => this.browse(-1));
    this.input.keyboard?.on("keydown-RIGHT", () => this.browse(1));
    this.input.keyboard?.on("keydown-ESC", () => {
      if (adBusy()) return;
      if (this.coinsShown) this.build(); // closes Get Coins
      else this.scene.start("map");
    });
    if (this.openCoins && coinsOffered()) this.coins();
  }

  /** Turning the phone (also during an ad) keeps the Get Coins popup open. */
  private onResize(): void {
    const shown = this.coinsShown;
    this.build();
    if (shown) this.coins();
  }

  private browse(d: number): void {
    if (adBusy() || this.coinsShown) return;
    this.idx = (this.idx + d + PLAYER_TANKS.length) % PLAYER_TANKS.length;
    this.build();
  }

  private build(): void {
    this.coinsShown = false;
    this.tweens.killAll();
    this.children.removeAll(true);
    const W = this.scale.width;
    const H = this.scale.height;
    const sc = uiScale(this);
    const portrait = H > W;
    // workshop: dusk sky through a wide door, dirt floor
    const sk = size("world/sky_night");
    this.add.image(W / 2, H / 2, "world/sky_night").setScale(Math.max(W / sk.w, H / sk.h)).setTint(0x9aa6d0);
    const floorY = portrait ? H * 0.44 : H * 0.66;
    const ds = size("world/dirt_fill");
    this.add.tileSprite(0, floorY, W, H - floorY, "world/dirt_fill").setOrigin(0, 0).setTileScale(0.7).setTint(0x9a8070);
    this.add.rectangle(0, floorY, W, 8 * sc, 0x1a2240).setOrigin(0, 0.5);
    void ds;

    text(this, W / 2, 44 * sc, "Garage", { size: Math.round(44 * sc), color: "#ffe066" });
    iconButton(this, 44 * sc, 44 * sc, "ui/back_badge", () => this.scene.start("map"), 30 * sc);
    this.add.image(W - 150 * sc, 44 * sc, "ui/coin").setDisplaySize(34 * sc, 35 * sc);
    text(this, W - 104 * sc, 44 * sc, `${store.coins}`, { size: Math.round(26 * sc), color: "#ffe066" });
    if (coinsOffered()) iconButton(this, W - 40 * sc, 44 * sc, "+", () => this.coins(), 18 * sc);

    const t = PLAYER_TANKS[this.idx];
    const owned = store.data.tanks.includes(t.id) || SW.unlock;
    const selected = store.data.tank === t.id;
    const tx = portrait ? W / 2 : W * 0.28;
    const ppm = Math.min(64, (portrait ? W * 0.5 : W * 0.24) / t.spec.w);
    const ty = floorY - (t.spec.h / 2 + t.spec.wheelR * 1.6) * ppm;
    tankPicture(this, t.id, t.spec, tx, ty, ppm, !owned);
    if (!owned) {
      this.add.image(tx, ty - t.spec.h * ppm * 1.7, "ui/padlock").setDisplaySize(46 * sc, 56 * sc);
    }
    iconButton(this, tx - (portrait ? W * 0.4 : W * 0.2), ty, "ui/arrow_left_badge", () => this.browse(-1), 30 * sc);
    iconButton(this, tx + (portrait ? W * 0.4 : W * 0.2), ty, "ui/arrow_right_badge", () => this.browse(1), 30 * sc);

    // info card
    const cx = portrait ? W / 2 : W * 0.73;
    const cy = portrait ? H * 0.72 : H * 0.48;
    const card = panel(this, 420, 470, t.name, owned ? "green" : "grey");
    card.setPosition(cx, cy).setScale(Math.min(sc, portrait ? (H * 0.5) / 470 : (H * 0.8) / 470));
    card.add(text(this, 0, -126, t.blurb, { size: 21, color: C.inkS, stroke: 0, wrap: 360 }));
    const bars: [string, number][] = [
      ["Armor", t.bars.armor],
      ["Damage", t.bars.damage],
      ["Speed", t.bars.speed],
    ];
    const bg2 = this.add.graphics();
    card.add(bg2);
    bars.forEach(([name, v], i) => {
      const y = -74 + i * 44;
      card.add(text(this, -170, y, name, { size: 22, color: C.inkS, stroke: 0 }).setOrigin(0, 0.5));
      for (let k = 0; k < 5; k++) {
        bg2.fillStyle(C.ink, 1).fillRoundedRect(-40 + k * 40, y - 11, 34, 22, 7);
        bg2.fillStyle(k < v ? C.orange : 0xe3dcc8, 1).fillRoundedRect(-37 + k * 40, y - 8, 28, 16, 5);
        if (k < v) bg2.fillStyle(0xffffff, 0.35).fillRoundedRect(-34 + k * 40, y - 6, 22, 5, 2);
      }
    });
    const bo = BOOSTERS[t.booster];
    card.add(this.add.image(-118, 74, ICON[t.booster]).setDisplaySize(46, 46));
    card.add(text(this, -86, 64, `Booster: ${bo.name}`, { size: 22, color: C.inkS, stroke: 0 }).setOrigin(0, 0.5));
    card.add(text(this, -86, 92, `${bo.text} · every ${bo.cooldown} s`, { size: 16, color: "#5d6475", stroke: 0, wrap: 300 }).setOrigin(0, 0.5));
    let btn;
    if (selected) btn = button(this, 0, 168, { w: 270, label: "Selected", disabled: true }, () => undefined);
    else if (owned)
      btn = button(this, 0, 168, { w: 270, label: "Select" }, () => {
        store.data.tank = t.id;
        void store.save();
        this.build();
      });
    else {
      const can = store.coins >= t.price;
      btn = button(this, 0, 168, { w: 270, label: `Buy · ${t.price}`, icon: "ui/coin", color: "gold", disabled: !can }, () => {
        if (store.buyTank(t.id)) {
          sfx.play("coin");
          platform.event("tank_buy", { id: t.id, price: t.price });
          void store.save();
          this.build();
        }
      });
    }
    card.add(btn);
    if (!owned && store.coins < t.price) card.add(text(this, 0, 216, `Earn coins by clearing levels`, { size: 18, color: "#5d6475", stroke: 0 }));
  }

  private coins(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const sc = uiScale(this);
    const d = dim(this);
    const ad = adsOn();
    const off = ad ? 50 : 0; // the Coin ad stands above the packages
    this.coinsShown = true;
    const root = panel(this, 460, 440 + off * 2, "Get Coins", "gold").setScale(sc).setPosition(W / 2, H / 2);
    const close = () => {
      d.destroy();
      root.destroy(true);
      this.build();
    };
    root.add(iconButton(this, 200, -190 - off, "ui/close_badge", close, 26));
    if (ad) addWatchCoins(this, root, -142, () => undefined); // the balance behind is redrawn on close
    if (loginOn()) {
      addLogin(this, root, ad ? -50 : -100, 390, close);
      popIn(this, root, sc);
      return;
    }
    const status = text(this, 0, 150 + off, "Loading…", { size: 20, color: "#1a2240", stroke: 0 });
    root.add(status);
    popIn(this, root, sc);
    void platform.getPackages().then((pk) => {
      if (!root.active) return;
      status.setText(pk.length ? "" : "Coin packs are not available right now.");
      pk.slice(0, 4).forEach((p, i) =>
        root.add(
          button(this, 0, -90 + off + i * 66, { w: 360, h: 56, label: `${p.title} · ${p.coins}`, icon: "ui/coin", color: "gold", size: 20 }, async () => {
            const total = await platform.buyPackage(p.id);
            if (total !== null) {
              store.setServerBalance(total);
              sfx.play("coin");
              close();
            }
          }),
        ),
      );
    });
  }
}
