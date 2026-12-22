import Phaser from "phaser";
import type { PlayScene, RunEnd } from "./PlayScene";
import { ABILITIES, HERO, STAGES } from "../../core/data";
import { BACK_H, loginLayout, PACK_GAP, PACK_H, SHOP_PACKS, shopLayout } from "../../core/shopLayout";
import { COL } from "../draw";
import { button, coinIcon, dimmer, isTouch, panel, txt, type Button } from "../ui";
import { touch, mouse, clearTouch, takeTap, clearTaps } from "../controls";
import { platform } from "../platform";
import { sfx } from "../audio";
import { SW } from "../switches";
import { adBusy, adsOn, adWaitMs, BREAK_AD_MIN_SECONDS, runAd } from "../ads";
import { nextAdText, noteRewardAd } from "../../core/coinAd";
import { addWatchCoins } from "../watchCoins";
import { addLogin, LOGIN_TEXT } from "../loginRow";
import { art } from "../art";
import { GEAR, gearDef } from "../../core/gear";

type PopupKind = "none" | "cards" | "revive" | "pause" | "result" | "shop" | "reload";

const ABILITY_COLORS: Record<string, number> = {
  lifesteal: 0xb3271c, toughskin: 0x5aa469, ironfists: 0x1d1b22, weapons: 0x8c8f99, thrower: 0x9c6a3a, guardup: 0x3a6ea5, quick: 0xe08a1e, lucky: 0xf2b632,
  twin: 0x2f6b4f, scholar: 0x6b4fa0,
};

/** The ad get-up button. */
const AD_GET_UP = "Watch ad · Get up";

export class HudScene extends Phaser.Scene {
  play!: PlayScene;
  private hpBar!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private lvText!: Phaser.GameObjects.Text;
  private xpText!: Phaser.GameObjects.Text;
  private coinText!: Phaser.GameObjects.Text;
  private tipText!: Phaser.GameObjects.Text;
  private tipBg!: Phaser.GameObjects.Graphics;
  private bossBar!: Phaser.GameObjects.Graphics;
  private bossText!: Phaser.GameObjects.Text;
  private chips!: Phaser.GameObjects.Graphics;
  private chipKey = "";
  private chipImgs: Phaser.GameObjects.Image[] = [];
  private muteBtn!: Button;
  private popup: Phaser.GameObjects.Container | null = null;
  private popupKind: PopupKind = "none";
  private prevPopup: PopupKind = "none";
  private touchUi = false;
  private stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
  private btnPointers = new Map<number, keyof typeof touch>();
  private stickG!: Phaser.GameObjects.Graphics;
  private touchButtons: { key: keyof typeof touch; x: number; y: number; r: number; label: string }[] = [];
  private touchG!: Phaser.GameObjects.Graphics;
  private touchLabels: Phaser.GameObjects.Text[] = [];
  private ended: RunEnd | null = null;
  private reloadOffered = false;
  /** The reload question came while the player had the game paused. */
  private reloadOverPause = false;
  /** Why the last ad gave no get-up (shown in the get-up popup). */
  private reviveNote = "";

  constructor() {
    super("hud");
  }

  init(data: { play: PlayScene }) {
    this.play = data.play;
    this.popupKind = "none";
    this.ended = null;
    this.reloadOffered = false;
    this.reloadOverPause = false;
    this.reviveNote = "";
  }

  create() {
    this.touchUi = isTouch();
    this.input.addPointer(3);
    this.input.mouse?.disableContextMenu();
    this.build();
    this.scale.on("resize", this.rebuild, this);
    this.play.events.on("status", this.onStatus, this);
    this.play.events.on("ended", this.onEnded, this);
    const onPause = () => this.hostPause(true);
    const onResume = () => this.hostPause(false);
    const onMute = () => this.applyMute();
    const onPlayer = (reload: boolean) => { if (reload) this.offerReload(); };
    platform.onPause.push(onPause);
    platform.onResume.push(onResume);
    platform.onMute.push(onMute);
    platform.onPlayer.push(onPlayer);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.rebuild, this);
      this.play.events.off("status", this.onStatus, this);
      this.play.events.off("ended", this.onEnded, this);
      platform.onPause = platform.onPause.filter((f) => f !== onPause);
      platform.onResume = platform.onResume.filter((f) => f !== onResume);
      platform.onMute = platform.onMute.filter((f) => f !== onMute);
      platform.onPlayer = platform.onPlayer.filter((f) => f !== onPlayer);
      clearTouch();
      mouse.attack = false;
    });

    this.hostPause(platform.paused); // DareHop may have paused or resumed while the stage loaded

    // mouse: left click = attack, right click = grab (only when not over a button)
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      sfx.unlock();
      if (over.length > 0 || this.popupKind !== "none") return;
      if (p.wasTouch || this.touchUi) {
        this.touchUi = true;
        this.touchDown(p);
        return;
      }
      if (p.rightButtonDown()) { touch.grab = true; this.time.delayedCall(60, () => (touch.grab = false)); }
      else mouse.attack = true;
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => { if (p.id === this.stick.id) this.stickMove(p); });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => this.pointerUp(p));
    this.input.on("pointerupoutside", (p: Phaser.Input.Pointer) => this.pointerUp(p));
    this.applyMute();
  }

  private pointerUp(p: Phaser.Input.Pointer) {
    if (!p.wasTouch) mouse.attack = false;
    if (p.id === this.stick.id) {
      this.stick.id = -1;
      touch.left = touch.right = touch.up = touch.down = false;
    }
    const k = this.btnPointers.get(p.id);
    if (k) { touch[k] = false; this.btnPointers.delete(p.id); }
  }

  // ---------------------------------------------------------------- layout

  private rebuild() {
    const kind = this.popupKind, under = this.prevPopup;
    this.children.removeAll(true);
    this.popup = null;
    this.popupKind = "none";
    this.build();
    if (kind !== "none") this.openPopup(kind);
    this.prevPopup = under; // Back from the shop still finds the get-up popup after the phone was turned
  }

  private build() {
    const W = this.scale.width, H = this.scale.height;
    const portrait = H > W;
    const sc = Math.max(0.7, Math.min(1.25, Math.min(W, H) / 560));
    // top-left: health and level
    this.hpBar = this.add.graphics();
    this.hpText = txt(this, 24 * sc + 8, 26 * sc, "", 18 * sc, "#ffffff", "800").setOrigin(0, 0.5);
    this.lvText = txt(this, 0, 0, "", 18 * sc, "#1d1b22", "800").setOrigin(0.5);
    this.xpText = txt(this, 0, 0, "", 11 * sc, "#ffffff", "800").setOrigin(0.5).setStroke("#1d1b22", 3).setDepth(1);
    this.chips = this.add.graphics();
    this.chipKey = "";
    this.chipImgs = [];
    // top-right: coins, pause, mute
    const bs = 46 * sc;
    const pauseBtn = button(this, W - 14 - bs / 2, 12 + bs / 2, bs, bs, "II", () => this.openPopup("pause"), { size: 22 * sc });
    this.muteBtn = button(this, W - 24 - bs * 1.5, 12 + bs / 2, bs, bs, "♪", () => this.toggleMute(), { size: 24 * sc });
    void pauseBtn;
    const cx = W - 34 - bs * 2 - 70 * sc;
    if (art.pickups) this.add.image(cx, 12 + bs / 2, "coin").setDisplaySize(26 * sc, 26 * sc);
    else coinIcon(this, cx, 12 + bs / 2, 11 * sc);
    this.coinText = txt(this, cx + 16 * sc, 12 + bs / 2, "0", 22 * sc, "#1d1b22", "800").setOrigin(0, 0.5).setStroke("#efe6d2", 5);
    // stage name
    const st = this.play.sim.stage;
    if (!portrait) txt(this, W / 2, 26 * sc, `${st.id}. ${st.name}`, 20 * sc, "#1d1b22", "800").setOrigin(0.5).setStroke("#efe6d2", 5);
    // boss bar
    this.bossBar = this.add.graphics();
    this.bossText = txt(this, W / 2, 0, "", 18 * sc, "#ffffff", "800").setOrigin(0.5);
    // tip banner
    this.tipBg = this.add.graphics();
    this.tipText = txt(this, W / 2, portrait ? H * 0.12 + 40 : H - 46, "", 19 * sc, "#1d1b22", "700").setOrigin(0.5);
    this.tipText.setWordWrapWidth(Math.min(W - 40, 720));
    // autoplay badge
    if (SW.autoplay || SW.god || SW.speed > 1) {
      txt(this, 12, H - 18, [SW.autoplay ? "AUTOPLAY" : "", SW.god ? "GOD" : "", SW.speed > 1 ? `×${SW.speed}` : "", SW.seed !== null ? `seed ${SW.seed}` : ""].filter(Boolean).join(" · "), 14, "#d6402f", "800").setOrigin(0, 0.5);
    }
    // touch controls
    this.stickG = this.add.graphics();
    this.touchG = this.add.graphics();
    this.touchLabels = [];
    this.touchButtons = [];
    const r = Math.min(W, H) * (portrait ? 0.095 : 0.085);
    const bx = W - r * 1.4, by = H - r * 1.4;
    // ✊ punch, 🦶 kick (a dive kick in the air) side by side under the thumb; ⤒ jump and ✋ lift / throw above them
    this.touchButtons.push({ key: "attack", x: bx, y: by, r: r * 1.1, label: "✊" });
    this.touchButtons.push({ key: "kick", x: bx - r * 2.3, y: by + r * 0.1, r: r * 1.0, label: "🦶" });
    this.touchButtons.push({ key: "up", x: bx - r * 1.95, y: by - r * 1.95, r: r * 0.85, label: "⤒" });
    this.touchButtons.push({ key: "grab", x: bx + r * 0.2, y: by - r * 2.45, r: r * 0.85, label: "✋" });
    for (const b of this.touchButtons) this.touchLabels.push(txt(this, b.x, b.y, b.label, b.r * 0.8, "#1d1b22", "700").setOrigin(0.5));
    this.updateHud();
  }

  private sc(): number {
    return Math.max(0.7, Math.min(1.25, Math.min(this.scale.width, this.scale.height) / 560));
  }

  // ---------------------------------------------------------------- per frame

  update() {
    this.updateHud();
    this.keys();
  }

  private updateHud() {
    const sim = this.play.sim;
    const h = sim.hero;
    const W = this.scale.width, H = this.scale.height;
    const sc = this.sc();
    // health bar
    const bw = Math.min(300, W * 0.36) * sc / Math.max(sc, 1), bh = 26 * sc;
    const x0 = 16, y0 = 13 * sc;
    const g = this.hpBar;
    g.clear();
    g.fillStyle(COL.ink, 1);
    g.fillRoundedRect(x0 + 3, y0 + 4, bw, bh, 10);
    g.fillStyle(0x6d6a63, 1);
    g.fillRoundedRect(x0, y0, bw, bh, 10);
    const f = Math.max(0, h.hp / h.hpMax);
    if (f > 0) { g.fillStyle(f < 0.3 ? 0xff5a3c : COL.red, 1); g.fillRoundedRect(x0, y0, Math.max(14, bw * f), bh, 10); }
    g.lineStyle(3, COL.ink, 1);
    g.strokeRoundedRect(x0, y0, bw, bh, 10);
    this.hpText.setText(`${Math.max(0, Math.ceil(h.hp))} / ${h.hpMax}`).setPosition(x0 + 12, y0 + bh / 2);
    // xp bar with level badge
    const xy = y0 + bh + 10 * sc;
    const lr = 15 * sc;
    g.fillStyle(COL.ink, 1);
    g.fillRoundedRect(x0 + lr * 2 + 6, xy + 3, bw - lr * 2 - 6, 12 * sc, 6);
    g.fillStyle(0xcfc6b2, 1);
    g.fillRoundedRect(x0 + lr * 2 + 4, xy, bw - lr * 2 - 6, 12 * sc, 6);
    g.fillStyle(COL.blue, 1);
    g.fillRoundedRect(x0 + lr * 2 + 4, xy, Math.max(8, (bw - lr * 2 - 6) * sim.xpProgress()), 12 * sc, 6);
    g.lineStyle(2.5, COL.ink, 1);
    g.strokeRoundedRect(x0 + lr * 2 + 4, xy, bw - lr * 2 - 6, 12 * sc, 6);
    g.fillStyle(COL.gold, 1);
    g.fillCircle(x0 + lr, xy + 6 * sc, lr);
    g.lineStyle(3, COL.ink, 1);
    g.strokeCircle(x0 + lr, xy + 6 * sc, lr);
    this.lvText.setText(String(sim.level)).setPosition(x0 + lr, xy + 6 * sc);
    const lv = sim.level - 1;
    const lo = lv === 0 ? 0 : HERO.xpLevels[lv - 1] ?? 0;
    const hi = HERO.xpLevels[lv];
    this.xpText.setText(hi ? `${sim.xp - lo} / ${hi - lo}` : "max").setPosition(x0 + lr * 2 + 4 + (bw - lr * 2 - 6) / 2, xy + 6 * sc);
    // ability chips
    const key = JSON.stringify(sim.abilities);
    if (key !== this.chipKey) {
      this.chipKey = key;
      this.chips.clear();
      this.chipImgs.forEach((i) => i.destroy());
      this.chipImgs = [];
      let cx = x0 + 10;
      const cy = xy + 34 * sc;
      for (const a of ABILITIES) {
        const n = sim.abilities[a.id] ?? 0;
        if (!n) continue;
        if (art.icons) {
          this.chipImgs.push(this.add.image(cx, cy, `ab-${a.id}`).setDisplaySize(24 * sc, 24 * sc));
        } else {
          this.chips.fillStyle(ABILITY_COLORS[a.id] ?? COL.ink, 1);
          this.chips.fillCircle(cx, cy, 10 * sc);
          this.chips.lineStyle(2, COL.ink, 1);
          this.chips.strokeCircle(cx, cy, 10 * sc);
        }
        for (let i = 0; i < n; i++) { this.chips.fillStyle(COL.ink, 1); this.chips.fillCircle(cx - 6 * sc + i * 6 * sc, cy + 15 * sc, 2.2 * sc); }
        cx += 26 * sc;
      }
    }
    this.coinText.setText(String(platform.coins() + (this.ended ? 0 : sim.runCoins)));
    // boss bar
    const boss = sim.boss();
    this.bossBar.clear();
    if (boss && (boss.alive || boss.deadT < 1.5)) {
      const portrait = H > W;
      const w = Math.min(W * 0.6, 520), y = portrait ? 120 * sc : 58 * sc, x = W / 2 - w / 2, hh = 18 * sc;
      this.bossBar.fillStyle(COL.ink, 1);
      this.bossBar.fillRoundedRect(x - 3, y - 3, w + 6, hh + 6, 8);
      this.bossBar.fillStyle(0x7a3a2a, 1);
      this.bossBar.fillRoundedRect(x, y, Math.max(0, w * (boss.hp / boss.hpMax)), hh, 6);
      this.bossText.setText(boss.def!.name).setPosition(W / 2, y + hh / 2).setVisible(true);
    } else this.bossText.setVisible(false);
    // tip
    const hx = sim.feet(h).x;
    const tip = sim.stage.tips.find((t) => hx >= t.at && hx < t.until);
    const tt = tip ? (this.touchUi ? tip.touch : tip.desk) : "";
    this.tipText.setText(tt);
    this.tipBg.clear();
    if (tt && this.popupKind === "none") {
      const b = this.tipText.getBounds();
      this.tipBg.fillStyle(COL.paper, 0.92);
      this.tipBg.fillRoundedRect(b.x - 14, b.y - 6, b.width + 28, b.height + 12, 12);
      this.tipBg.lineStyle(2.5, COL.ink, 1);
      this.tipBg.strokeRoundedRect(b.x - 14, b.y - 6, b.width + 28, b.height + 12, 12);
      this.tipText.setVisible(true);
    } else this.tipText.setVisible(false);
    // touch controls
    this.touchG.clear();
    this.stickG.clear();
    const showTouch = this.touchUi && this.popupKind === "none";
    for (const [i, b] of this.touchButtons.entries()) {
      this.touchLabels[i].setVisible(showTouch);
      if (!showTouch) continue;
      const on = touch[b.key];
      this.touchG.fillStyle(COL.ink, 0.25);
      this.touchG.fillCircle(b.x + 3, b.y + 4, b.r);
      this.touchG.fillStyle(on ? 0xfff6e0 : COL.paper, 0.85);
      this.touchG.fillCircle(b.x, b.y, b.r);
      this.touchG.lineStyle(3, COL.ink, 0.9);
      this.touchG.strokeCircle(b.x, b.y, b.r);
    }
    if (showTouch) {
      const sr = Math.min(W, H) * 0.11;
      const ox = this.stick.id >= 0 ? this.stick.ox : sr * 1.5;
      const oy = this.stick.id >= 0 ? this.stick.oy : H - sr * 1.5;
      this.stickG.fillStyle(COL.ink, 0.12);
      this.stickG.fillCircle(ox, oy, sr);
      this.stickG.lineStyle(3, COL.ink, 0.5);
      this.stickG.strokeCircle(ox, oy, sr);
      const kx = this.stick.id >= 0 ? Phaser.Math.Clamp(this.stick.x - ox, -sr, sr) : 0;
      const ky = this.stick.id >= 0 ? Phaser.Math.Clamp(this.stick.y - oy, -sr, sr) : 0;
      this.stickG.fillStyle(COL.paper, 0.9);
      this.stickG.fillCircle(ox + kx, oy + ky, sr * 0.45);
      this.stickG.lineStyle(3, COL.ink, 0.9);
      this.stickG.strokeCircle(ox + kx, oy + ky, sr * 0.45);
    }
  }

  // ---------------------------------------------------------------- touch

  private touchDown(p: Phaser.Input.Pointer) {
    for (const b of this.touchButtons) {
      if (Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y) <= b.r * 1.15) {
        touch[b.key] = true;
        this.btnPointers.set(p.id, b.key);
        return;
      }
    }
    if (p.x < this.scale.width * 0.5 && this.stick.id < 0) {
      this.stick = { id: p.id, ox: p.x, oy: p.y, x: p.x, y: p.y };
    }
  }

  private stickMove(p: Phaser.Input.Pointer) {
    this.stick.x = p.x;
    this.stick.y = p.y;
    const sr = Math.min(this.scale.width, this.scale.height) * 0.11;
    const dx = p.x - this.stick.ox, dy = p.y - this.stick.oy;
    touch.left = dx < -sr * 0.25;
    touch.right = dx > sr * 0.25;
    touch.down = dy > sr * 0.45;
    // pushing the stick up also jumps
    touch.up = dy < -sr * 0.6 || this.btnPointers.size > 0 && [...this.btnPointers.values()].includes("up");
  }

  // ---------------------------------------------------------------- keys for popups

  private keys() {
    if (adBusy()) { clearTaps(); return; }
    const press = (code: string) => takeTap(code);
    const esc = press("Escape") || press("KeyP");
    const n1 = press("Digit1"), n2 = press("Digit2"), n3 = press("Digit3");
    const enter = press("Enter");
    if (this.popupKind === "none" && esc && !this.ended && this.play.sim.status === "play") this.openPopup("pause");
    else if (this.popupKind === "pause" && esc) this.closePopup();
    else if (this.popupKind === "cards") {
      // (taps on 1–3 before the cards open are dropped below)
      if (n1) this.pick(0); else if (n2) this.pick(1); else if (n3) this.pick(2);
    } else if (this.popupKind === "revive" && enter) this.tryRevive();
    clearTaps();
  }

  // ---------------------------------------------------------------- status

  private onStatus(st: string) {
    if (st === "cards") this.openPopup("cards");
    else if (st === "dead") this.openPopup("revive");
    else if (st === "play" && (this.popupKind === "cards" || this.popupKind === "revive")) this.closePopup();
  }

  private onEnded(e: RunEnd) {
    this.ended = e;
    this.openPopup("result");
  }

  private hostPause(p: boolean) {
    this.play.hostPaused = p;
    sfx.setPaused(p);
    if (p) { clearTouch(); mouse.attack = false; }
    if (this.play.sim.status === "play" && !this.play.paused && !this.play.ended) p ? platform.gameplayStop() : platform.gameplayStart();
  }

  private applyMute() {
    sfx.muted = platform.hostMuted || platform.save.muted;
    this.muteBtn?.label.setText(sfx.muted ? "×" : "♪");
  }

  private toggleMute() {
    platform.save.muted = !platform.save.muted;
    platform.persist();
    this.applyMute();
  }

  // ---------------------------------------------------------------- popups

  private closePopup() {
    this.popup?.destroy(true);
    this.popup = null;
    const was = this.popupKind;
    this.popupKind = "none";
    if (was === "reload") { this.afterReload(); return; }
    if (was === "pause") this.play.setPaused(false);
    if (was === "shop" && this.prevPopup !== "none") this.openPopup(this.prevPopup);
  }

  /** The player signed in: asked once per stage, over whatever is on screen. */
  private offerReload() {
    if (this.reloadOffered) return;
    this.reloadOffered = true;
    this.reloadOverPause = this.popupKind === "pause";
    this.openPopup("reload");
  }

  /** "Later": back to what the run waits for (result, cards, get-up or pause), else the fight goes on. */
  private afterReload() {
    const st = this.play.sim.status;
    if (this.reloadOverPause && !this.ended && st === "play") { this.openPopup("pause"); return; }
    this.play.setPaused(false);
    if (this.ended) this.openPopup("result");
    else if (st === "cards") this.openPopup("cards");
    else if (st === "dead") this.openPopup("revive");
  }

  openPopup(kind: PopupKind) {
    if (kind === "pause" && (this.play.ended || this.play.sim.status !== "play")) return;
    if (kind === "shop") this.prevPopup = this.popupKind;
    this.popup?.destroy(true);
    this.popup = null;
    this.popupKind = kind;
    clearTouch();
    mouse.attack = false;
    this.stick.id = -1;
    if (kind === "none") return;
    if (kind === "pause" || kind === "reload") this.play.setPaused(true);
    const W = this.scale.width, H = this.scale.height;
    const c = this.add.container(0, 0).setDepth(100);
    this.popup = c;
    c.add(dimmer(this, W, H, kind === "cards" ? 0.45 : 0.55));
    const sc = this.sc();
    if (kind === "cards") this.buildCards(c, W, H, sc);
    else if (kind === "revive") this.buildRevive(c, W, H, sc);
    else if (kind === "pause") this.buildPause(c, W, H, sc);
    else if (kind === "result") this.buildResult(c, W, H, sc);
    else if (kind === "shop") this.buildShop(c, W, H, sc);
    else if (kind === "reload") this.buildReload(c, W, H, sc);
  }

  private pick(i: number) {
    if (this.play.sim.status !== "cards") return;
    this.play.pickCard(i);
    if (this.play.sim.status === "cards") this.openPopup("cards");
    else this.closePopup();
  }

  private buildCards(c: Phaser.GameObjects.Container, W: number, H: number, sc: number) {
    const sim = this.play.sim;
    const portrait = H > W;
    c.add(txt(this, W / 2, portrait ? H * 0.14 : H * 0.15, `Level ${sim.level - sim.pendingLevels + 1}!  Pick one`, 34 * sc, "#efe6d2", "800").setOrigin(0.5));
    const n = sim.cards.length;
    const cw = portrait ? Math.min(W - 40, 420) : Math.min(250 * sc, (W - 80) / 3);
    const ch = portrait ? Math.min(140 * sc, (H * 0.68) / 3 - 14) : Math.min(300 * sc, H * 0.6);
    sim.cards.forEach((a, i) => {
      const x = portrait ? W / 2 : W / 2 + (i - (n - 1) / 2) * (cw + 20);
      const y = portrait ? H * 0.26 + i * (ch + 14) + ch / 2 : H * 0.55;
      const card = this.add.container(x, y);
      const g = this.add.graphics();
      g.fillStyle(COL.ink, 1); g.fillRoundedRect(-cw / 2 + 5, -ch / 2 + 6, cw, ch, 18);
      g.fillStyle(COL.paper, 1); g.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
      g.lineStyle(4, COL.ink, 1); g.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
      const col = ABILITY_COLORS[a.id] ?? COL.ink;
      const ix = portrait ? -cw / 2 + 50 * sc : 0, iy = portrait ? -12 * sc : -ch / 2 + 56 * sc;
      card.add(g);
      if (art.icons) {
        card.add(this.add.image(ix, iy, `ab-${a.id}`).setDisplaySize(76 * sc, 76 * sc));
      } else {
        g.fillStyle(col, 1); g.fillCircle(ix, iy, 32 * sc);
        g.lineStyle(4, COL.ink, 1); g.strokeCircle(ix, iy, 32 * sc);
      }
      const have = sim.abilities[a.id] ?? 0;
      const tx = portrait ? -cw / 2 + 100 * sc : 0;
      const nm = txt(this, tx, portrait ? -22 * sc : iy + 56 * sc, a.name, 24 * sc, "#1d1b22", "800").setOrigin(portrait ? 0 : 0.5, 0.5);
      const ds = txt(this, tx, portrait ? 14 * sc : iy + 100 * sc, a.text, 17 * sc, "#4a4550", "600").setOrigin(portrait ? 0 : 0.5, portrait ? 0.5 : 0);
      ds.setWordWrapWidth(portrait ? cw - 120 * sc : cw - 30);
      const lv = txt(this, cw / 2 - 14 * sc, -ch / 2 + 16 * sc, have ? `${"●".repeat(have)}${"○".repeat(a.max - have)}` : "new", 16 * sc, "#d6402f", "800").setOrigin(1, 0.5);
      const shortcutY = ch / 2 - 19 * sc;
      g.fillStyle(COL.ink, 1);
      g.fillRoundedRect(ix - 40 * sc, shortcutY - 13 * sc, 80 * sc, 26 * sc, 7 * sc);
      const shortcut = txt(this, ix, shortcutY, `Press ${i + 1}`, 17 * sc, "#fffaf0", "800").setOrigin(0.5);
      card.add([nm, ds, lv, shortcut]);
      card.setSize(cw, ch);
      card.setInteractive({ useHandCursor: true });
      card.on("pointerdown", (_p: any, _x: any, _y: any, ev: Phaser.Types.Input.EventData) => { ev?.stopPropagation?.(); this.pick(i); });
      card.on("pointerover", () => card.setScale(1.04));
      card.on("pointerout", () => card.setScale(1));
      c.add(card);
    });
  }

  private buildRevive(c: Phaser.GameObjects.Container, W: number, H: number, sc: number) {
    // The ad get-up takes the Coin one's place while it is on offer: never an ad and a Coin price for the same get-up.
    const ad = this.play.reviveAdOffered();
    const pw = Math.min(W - 30, 460 * sc), ph = 330 * sc;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, H / 2 - ph / 2 + 50 * sc, "You're down!", 38 * sc, "#d6402f", "800").setOrigin(0.5));
    const cost = this.play.reviveCost();
    const coins = platform.coins();
    c.add(txt(this, W / 2, H / 2 - ph / 2 + 100 * sc, this.reviveNote ? this.reviveNote : cost === 0 ? "One free get-up this run." : ad ? "Watch a short ad to get up." : `You have ${coins} Coins.`, 20 * sc, "#4a4550", "600").setOrigin(0.5));
    const bw = Math.min(pw - 40, 340 * sc), bh = 58 * sc;
    if (ad) {
      const b = button(this, W / 2, H / 2 + 10 * sc, bw, bh, AD_GET_UP, () => void this.adRevive(), { fill: 0xfde7a8 });
      c.add(b);
      // one wait for all reward ads: "Next ad in m:ss", greyed, until 2 minutes after the last one watched to the end
      const show = () => { const ms = adWaitMs(); b.label.setText(ms ? nextAdText(ms) : AD_GET_UP); b.setEnabled(ms === 0); };
      show();
      const timer = this.time.addEvent({ delay: 500, loop: true, callback: () => { if (!adBusy()) show(); } });
      c.once("destroy", () => timer.remove());
    }
    const label = cost === 0 ? "Get up (free)" : `Get up · ${cost} Coins`;
    const b = ad ? null : button(this, W / 2, H / 2 + 10 * sc, bw, bh, label, () => this.tryRevive(), { fill: 0xfde7a8 });
    if (b) c.add(b);
    if (b && cost > coins) {
      b.setEnabled(false);
      if (platform.canBuy || adsOn() || platform.canLogin) c.add(button(this, W / 2, H / 2 + 76 * sc, bw, bh * 0.85, "Get Coins", () => this.openPopup("shop")));
    }
    c.add(button(this, W / 2, H / 2 + ph / 2 - 48 * sc, bw, bh * 0.85, "End run (keep loot)", () => { this.closePopup(); this.play.giveUp(); }));
  }

  private tryRevive() {
    if (this.play.revive()) this.closePopup();
  }

  /** "Watch ad · Get up": only for an ad watched to the end, once per stage. */
  private async adRevive() {
    const play = this.play, sim = play.sim;
    if (!play.reviveAdOffered() || adWaitMs() > 0) return;
    const r = await runAd(this, () => platform.adRewarded("get_up"));
    if (!r) return;
    noteRewardAd(platform.save, r, Date.now()); // only an ad watched to the end starts the 2-minute wait
    platform.persist();
    platform.event("ad_reward", { placement: "get_up", stage: play.stageIndex + 1, status: r.status });
    // the run this ad was for must still be waiting for its get-up
    if (play.sim !== sim || sim.status !== "dead") return;
    if (!r.rewarded) {
      this.reviveNote = r.shown ? "The ad was closed early, so no get-up." : "No ad right now. Try again in a moment.";
      if (this.popupKind === "revive") this.openPopup("revive");
      return;
    }
    this.reviveNote = "";
    play.reviveByAd();
    this.closePopup();
  }

  /**
   * From the result to the next run: a natural pause, so DareHop may play a break ad first (it paces them). Coins, gear
   * and the save are done by then. Not after a very short run; the game goes on whatever the answer is.
   */
  private async goOn(stage: number) {
    const play = this.play, sim = play.sim;
    if (adsOn() && sim.time >= BREAK_AD_MIN_SECONDS) {
      const r = await runAd(this, () => platform.adBreak("stage_end"));
      if (!r) return;
      if (r.shown) platform.event("ad_break", { placement: "stage_end", stage: play.stageIndex + 1, status: r.status });
      if (play.sim !== sim) return;
    }
    play.restartAt(stage);
  }

  private buildPause(c: Phaser.GameObjects.Container, W: number, H: number, sc: number) {
    const pw = Math.min(W - 30, 420 * sc), ph = 400 * sc;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, H / 2 - ph / 2 + 48 * sc, "Paused", 38 * sc, "#1d1b22", "800").setOrigin(0.5));
    const bw = Math.min(pw - 40, 300 * sc), bh = 56 * sc;
    let y = H / 2 - ph / 2 + 118 * sc;
    c.add(button(this, W / 2, y, bw, bh, "Resume", () => this.closePopup(), { fill: 0xfde7a8 })); y += bh + 14 * sc;
    c.add(button(this, W / 2, y, bw, bh, "Restart stage", () => { this.play.setPaused(false); this.play.restartMidRun(); })); y += bh + 14 * sc;
    c.add(button(this, W / 2, y, bw, bh, "Stage map", () => { this.play.setPaused(false); this.play.toMenu(); })); y += bh + 14 * sc;
    const snd = button(this, W / 2, y, bw, bh, platform.save.muted ? "Sound: off" : "Sound: on", () => { this.toggleMute(); snd.label.setText(platform.save.muted ? "Sound: off" : "Sound: on"); });
    c.add(snd);
  }

  private buildResult(c: Phaser.GameObjects.Container, W: number, H: number, sc: number) {
    const e = this.ended!;
    const n = this.play.stageIndex + 1;
    const last = n >= STAGES.length;
    const pw = Math.min(W - 30, 480 * sc), ph = Math.min(H - 16, (e.gear ? 466 : 430) * sc);
    c.add(panel(this, W / 2, H / 2, pw, ph));
    const title = e.won ? (last ? "The Warlord falls!" : "Stage cleared!") : "Run over";
    c.add(txt(this, W / 2, H / 2 - ph / 2 + 52 * sc, title, 38 * sc, e.won ? "#1d1b22" : "#d6402f", "800").setOrigin(0.5));
    let y = H / 2 - ph / 2 + 108 * sc;
    if (art.pickups) c.add(this.add.image(W / 2 - 90 * sc, y, "coin").setDisplaySize(28 * sc, 28 * sc));
    else coinIcon(this, W / 2 - 90 * sc, y, 12 * sc).setDepth(101);
    const coinsLine = e.won ? `+${e.coins + e.bonus} Coins` : `+${e.coins} Coins kept`;
    c.add(txt(this, W / 2 - 70 * sc, y, coinsLine, 26 * sc, "#1d1b22", "800").setOrigin(0, 0.5));
    y += 36 * sc;
    if (e.bonus) { c.add(txt(this, W / 2, y, `includes ${e.bonus} for ${e.firstClear ? "the first clear" : "clearing"}`, 17 * sc, "#4a4550", "600").setOrigin(0.5)); y += 30 * sc; }
    c.add(txt(this, W / 2, y, `Knockouts ${e.kills}  ·  Level ${e.level}`, 20 * sc, "#4a4550", "700").setOrigin(0.5));
    y += 30 * sc;
    if (e.gear) {
      const def = gearDef(e.gear.id), r = GEAR.rarities[e.gear.r];
      const line = e.gearScrap ? `Found ${r.name} ${def?.name} · bag full, +${e.gearScrap} Coins` : `New gear: ${r.name} ${def?.name}`;
      c.add(txt(this, W / 2, y, line, 19 * sc, r.color, "800").setOrigin(0.5));
      y += 28 * sc;
    }
    const bw = Math.min(pw - 40, 320 * sc), bh = 54 * sc;
    let by = H / 2 + ph / 2 - 40 * sc - bh / 2 - (bh + 12 * sc) * 2;
    const add = (label: string, fn: () => void, fill?: number) => { c.add(button(this, W / 2, by, bw, bh, label, fn, { fill })); by += bh + 12 * sc; };
    if (e.won) {
      if (!last) add("Next stage", () => void this.goOn(n), 0xfde7a8);
      else add("Play the hall again", () => void this.goOn(this.play.stageIndex), 0xfde7a8);
      add("Stage map", () => this.play.toMenu());
      if (!last) add("Play again", () => void this.goOn(this.play.stageIndex));
    } else {
      add("Try again", () => void this.goOn(this.play.stageIndex), 0xfde7a8);
      add("Stage map", () => this.play.toMenu());
      if (e.canSkip) add("Skip this stage (free)", () => this.play.skipStage());
    }
  }

  private buildShop(c: Phaser.GameObjects.Container, W: number, H: number, sc: number) {
    buildShop(this, c, W, H, sc, () => this.closePopup(), () => this.play.bankRun());
  }

  private buildReload(c: Phaser.GameObjects.Container, W: number, H: number, sc: number) {
    const pw = Math.min(W - 30, 460 * sc), ph = 260 * sc;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    const t = txt(this, W / 2, H / 2 - 60 * sc, "You signed in. Reload to load your account's progress?", 22 * sc, "#1d1b22", "700").setOrigin(0.5);
    t.setWordWrapWidth(pw - 50);
    c.add(t);
    c.add(button(this, W / 2 - 90 * sc, H / 2 + 60 * sc, 160 * sc, 52 * sc, "Reload", () => location.reload(), { fill: 0xfde7a8 }));
    c.add(button(this, W / 2 + 90 * sc, H / 2 + 60 * sc, 160 * sc, 52 * sc, "Later", () => this.closePopup()));
  }
}

/**
 * The Coins popup of the menu and of a stage: the Coin ad (where DareHop shows ads) above the packages; a guest gets
 * "Log in to use Coins" and Log in in their place (the game's only Log in, owner's rule 2026-12-19). `bank` puts the run's Coins in the save before a login and returns the undo.
 */
export function buildShop(scene: Phaser.Scene, c: Phaser.GameObjects.Container, W: number, H: number, scale: number, back: () => void, bank?: () => () => void) {
  const ad = adsOn();
  const guest = platform.canLogin ? loginLayout(ad) : null;
  const at = guest ?? shopLayout(ad);
  const sc = Math.min(scale, (H - 12) / at.height); // fits a low phone screen too
  const pw = Math.min(W - 30, 480 * sc), ph = at.height * sc, T = H / 2 - ph / 2;
  c.add(panel(scene, W / 2, H / 2, pw, ph));
  c.add(txt(scene, W / 2, T + at.title * sc, "Coins", 36 * sc, "#1d1b22", "800").setOrigin(0.5));
  const info = txt(scene, W / 2, T + at.info * sc, "Loading…", 18 * sc, "#4a4550", "600").setOrigin(0.5);
  info.setWordWrapWidth(pw - 50);
  c.add(info);
  if (ad) addWatchCoins(scene, c, W / 2, T + at.ad * sc, pw, sc, () => info.setText(`You have ${platform.coins()} Coins`));
  c.add(button(scene, W / 2, T + at.back * sc, 200 * sc, BACK_H * sc, "Back", back));
  if (guest) {
    info.setText(LOGIN_TEXT);
    addLogin(scene, c, W / 2, T + guest.login * sc, T + guest.note * sc, pw, sc, bank);
  } else fillShop(scene, c, info, W / 2, T + shopLayout(ad).packs * sc, pw, sc, () => {});
}

/** Lists the Coin packages DareHop returns (prices are never in the game). */
export function fillShop(scene: Phaser.Scene, c: Phaser.GameObjects.Container, info: Phaser.GameObjects.Text, x: number, y: number, pw: number, sc: number, after: () => void) {
  if (!platform.economy) {
    info.setText(platform.sdk && !platform.signedIn
      ? "Sign in to DareHop to buy Coins. You earn Coins in every stage too."
      : "Coin packs aren't available here. You earn Coins in every stage.");
    return;
  }
  platform.packages().then((list) => {
    if (!c.active) return;
    if (list.length === 0) { info.setText("No Coin packs right now. You earn Coins in every stage."); return; }
    info.setText(`You have ${platform.coins()} Coins`);
    const bw = Math.min(pw - 40, 380 * sc), bh = PACK_H * sc;
    const num = (n: number) => n.toLocaleString("en-US");
    list.slice(0, SHOP_PACKS).forEach((p, i) => {
      const b = button(scene, x, y + i * (bh + PACK_GAP * sc) + bh / 2, bw, bh, `${num(p.coins)} Coins`, async () => {
        enable(false);
        const ok = await platform.buy(p.id);
        if (ok) { info.setText(`You have ${platform.coins()} Coins`); after(); }
        if (c.active) enable(platform.canBuy);
      }, { size: 21 * sc });
      // amount over the pack's name on the left, DareHop's price on the right
      const name = txt(scene, -bw / 2 + 18 * sc, 13 * sc, p.title, 14 * sc, "#4a4550", "600").setOrigin(0, 0.5);
      const price = txt(scene, bw / 2 - 18 * sc, 0, `${num(p.credits)} Credits`, 18 * sc, "#d6402f", "800").setOrigin(1, 0.5);
      b.label.setOrigin(0, 0.5).setPosition(-bw / 2 + 18 * sc, -9 * sc);
      b.add([name, price]);
      const enable = (on: boolean) => {
        b.setEnabled(on);
        name.setAlpha(on ? 1 : 0.5);
        price.setAlpha(on ? 1 : 0.5);
      };
      if (!platform.canBuy) enable(false);
      c.add(b);
    });
  });
}
