import { sound } from "../audio/sound";
import { platform } from "../platform/darehop";
import { store } from "../state/store";
import { grantStarterBoosters } from "../state/progress";
import { TESTER_COINS, testerCoins, testerLevel } from "../tester";
import { wallet } from "../state/wallet";
import { showReloadNotice } from "../ui/notice";
import { LEVEL_COUNT } from "../engine/levels";
import { text } from "../ui/widgets";
import { BaseScene } from "./BaseScene";
import { loadAnimations } from "./anims";
import { preloadSvgFx } from "./fxkit";

/** Screen 01 — Loading: logo, greenhouse, candy motifs, progress bar, "Loading..." label. No menu controls. */
export class LoadingScene extends BaseScene {
  private progress = 0;
  private fill?: Phaser.GameObjects.NineSlice;
  private fillW = 0;
  private done = false;

  constructor() { super("Loading"); }

  preload() {
    this.build();
    this.load.setPath("art/");
    for (const o of ["landscape", "portrait"]) {
      this.load.image(`bg-map-${o}`, `bg-map-${o}.webp`);
      this.load.image(`bg-gameplay-${o}`, `bg-gameplay-${o}.webp`);
      this.load.image(`bg-gameplay-soft-${o}`, `bg-gameplay-${o}-soft.webp`);
    }
    this.load.multiatlas("fx", "fx.json");
    preloadSvgFx(this);
    this.load.json("art-data", "art-data.json");
    this.load.on("progress", (v: number) => { this.setProgress(v * 0.8); platform.loading(0.15 + v * 0.7); });
  }

  build() {
    this.bg("bg-home");
    const P = this.portrait;
    const logo = this.add.image(P ? 540 : 954, P ? 528 : 326, "logo");
    logo.setScale((P ? 770 : 770) / logo.width);
    // A small selection of original candy motifs around the logo.
    const m = P
      ? [["candy-red-flower", 138, 769, 200], ["candy-yellow-star", 250, 996, 190], ["candy-blue-drop", 970, 730, 215], ["candy-pink-heart", 898, 984, 200]]
      : [["candy-red-flower", 461, 374, 210], ["candy-yellow-star", 624, 614, 190], ["candy-blue-drop", 1425, 259, 190], ["candy-pink-heart", 1382, 576, 190]];
    m.forEach(([f, x, y, s], i) => {
      const img = this.add.image(x as number, y as number, "cells", f as string);
      img.setScale((s as number) / 110);
      this.tweens.add({ targets: img, y: (y as number) - 12, duration: 1400 + i * 170, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    });
    // Progress bar: track + mint fill (3-slice rasters), label in code.
    const bw = P ? 711 : 787, bh = P ? 144 : 125, bx = P ? 544 : 960, by = P ? 1461 : 864;
    const ts = bh / 96;
    this.add.nineslice(bx, by, "ui", "ui-loading-track", bw / ts, 96, 54, 54, 0, 0).setScale(ts);
    const innerW = bw - bh * 0.28, fillH = bh * 0.7;
    this.fillW = innerW;
    this.fill = this.add.nineslice(bx - innerW / 2, by - bh * 0.03, "ui", "ui-loading-fill", 100, 88, 50, 50, 0, 0).setOrigin(0, 0.5).setScale(fillH / 88);
    this.setProgress(this.progress);
    text(this, bx + 10, P ? 1591 : 983, "Loading...", { size: P ? 50 : 46, weight: 600, color: "#6b2140" });
  }

  private setProgress(v: number) {
    this.progress = Math.max(this.progress, v);
    if (!this.fill) return;
    const s = this.fill.scaleX;
    this.fill.width = Math.max(100, (this.fillW * this.progress) / s);
  }

  async create() {
    loadAnimations(this);
    sound.prefetch("menu");
    await platform.init();
    platform.on("pause", () => sound.setPlatformPaused(true));
    platform.on("resume", () => sound.setPlatformPaused(false));
    platform.on("mute", () => store.applyAudio());
    store.set(await platform.load());
    // Coins: DareHop Coins for a signed-in player when the game has the grant, else coins in the save.
    await wallet.init(platform.sdk, platform.info, store.p);
    if (wallet.deltaFor(store.p.coins) !== 0) store.commit(); // moves the save's coins into DareHop once
    platform.event("coins_source", { source: wallet.source, reason: wallet.reason });
    platform.on("player", () => showReloadNotice(this.game));
    if (grantStarterBoosters(store.p)) store.commit();
    if (testerCoins() && wallet.source === "browser" && store.p.coins < TESTER_COINS) { store.p.coins = TESTER_COINS; store.commit(); }
    this.setProgress(1);
    platform.loading(1);
    platform.event("game_loaded", { environment: platform.environment });
    // First tap anywhere unlocks audio (browser rule).
    this.input.once("pointerdown", () => sound.unlock());
    window.addEventListener("pointerdown", () => sound.unlock(), { once: true });
    // Test hook: ?mm_hold_loading keeps this screen up so it can be checked and captured.
    if (new URLSearchParams(location.search).has("mm_hold_loading")) return;
    this.time.delayedCall(450, () => {
      if (this.done) return;
      this.done = true;
      const jump = testerLevel();
      if (jump) this.scene.start("Map", { openLevel: Math.min(LEVEL_COUNT, jump) });
      else this.scene.start("Home");
    });
  }
}
