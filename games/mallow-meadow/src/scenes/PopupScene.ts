import Phaser from "phaser";
import { sound } from "../audio/sound";
import { LEVEL_COUNT, levelById } from "../engine/levels";
import { platform } from "../platform/darehop";
import { adBusy, breakAd, coinAdLabel, coinAdState, movesAdLabel, movesAdOffered, watchForCoins, watchForMoves } from "../state/ads";
import {
  buyBooster, buySecondChance, IN_LEVEL_SLOTS, PRE_GAME_SLOTS, preGameUnlocked, secondChancePrice, useBoosterItem, type BoosterSlot,
} from "../state/progress";
import { fmt, store } from "../state/store";
import { wallet } from "../state/wallet";
import { button, card, coinPill, iconButton, NAVY, panel, pressable, ribbon, text } from "../ui/widgets";
import { BaseScene } from "./BaseScene";
import { objectiveFrame, type GameScene } from "./GameScene";
import { boosterInfo, boosterSlot } from "../ui/booster";
import { tester } from "../tester";
import { confettiRain, starBurst } from "./fxkit";

export type PopupSpec =
  | { kind: "levelStart"; level: number }
  | { kind: "pause" }
  | { kind: "tutorial" }
  | { kind: "complete" }
  | { kind: "outOfMoves" }
  | { kind: "failed" }
  | { kind: "shop"; back?: PopupSpec }
  | { kind: "coins"; back?: PopupSpec }
  | { kind: "settings" };

/** Opens a popup over a scene (the scene underneath is paused, and blurred except for Level Start). */
export function openPopup(from: Phaser.Scene, spec: PopupSpec) {
  const key = from.scene.key === "Popup" ? (from as unknown as PopupScene).fromKey : from.scene.key;
  if (from.scene.isActive("Popup")) { (from.scene.get("Popup") as unknown as PopupScene).show(spec); return; }
  from.scene.launch("Popup", { from: key, spec });
  from.scene.bringToTop("Popup");
}

/** Screens 04 and 06–12. Each popup is built separately for landscape and portrait. */
export class PopupScene extends BaseScene {
  fromKey = "Home";
  spec: PopupSpec = { kind: "settings" };
  private chosen = new Set<BoosterSlot>();
  private coinText?: Phaser.GameObjects.Text;
  private failApplied = false;
  /** Line about an ad that gave nothing (Out of Moves); a rebuild after turning the device makes a new one. */
  private adNote?: Phaser.GameObjects.Text;

  constructor() { super("Popup"); }

  init(data: { from: string; spec: PopupSpec }) {
    this.fromKey = data.from;
    this.spec = data.spec;
    this.chosen = new Set();
    this.failApplied = false;
  }

  private get under(): Phaser.Scene { return this.scene.get(this.fromKey); }
  private get gs(): GameScene | null { return this.fromKey === "Game" ? (this.under as GameScene) : null; }

  create() {
    this.scene.pause(this.fromKey);
    if (this.fromKey === "Game") platform.gameplay(false); // every popup over a level is a break
    this.withBackdrop(() => this.build());
    const refresh = () => this.coinText?.setText(fmt(store.p.coins));
    store.coinListeners.add(refresh);
    this.events.once("shutdown", () => store.coinListeners.delete(refresh));
  }

  /**
   * Blurred, dimmed copy of the screen underneath (designs 06-12). Taken once as a small snapshot and
   * scaled up, so no blur filter runs every frame (keeps phones at 60 fps). Level Start shows the map as is.
   */
  private withBackdrop(done: () => void) {
    const under = this.under;
    under.scene.setVisible(true);
    if (this.spec.kind === "levelStart") { done(); return; }
    this.game.renderer.snapshot((img) => {
      if (!this.scene.isActive()) return;
      const w = Math.round(this.W / 8), h = Math.round(this.H / 8);
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d")!;
      ctx.filter = "blur(1px)";
      ctx.drawImage(img as HTMLImageElement, 0, 0, w, h);
      if (this.textures.exists("mm-backdrop")) this.textures.remove("mm-backdrop");
      this.textures.addCanvas("mm-backdrop", cv);
      under.scene.setVisible(false);
      this.add.image(0, 0, "mm-backdrop").setOrigin(0, 0).setDisplaySize(this.W, this.H).setTint(0x847a8c);
      done();
    });
  }

  relayout() {
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.children.removeAll(true);
    this.cameras.main.setSize(this.W, this.H);
    this.withBackdrop(() => this.build());
  }

  /** Replaces the current popup with another (for example Level Start -> Shop -> back). */
  show(spec: PopupSpec) {
    const hadBackdrop = this.spec.kind !== "levelStart";
    this.spec = spec;
    if (hadBackdrop && spec.kind !== "levelStart") {
      // Keep the same backdrop image, rebuild the popup only.
      const bd = this.children.list.find((o) => (o as Phaser.GameObjects.Image).texture?.key === "mm-backdrop");
      this.tweens.killAll(); this.time.removeAllEvents();
      for (const o of [...this.children.list]) if (o !== bd) o.destroy();
      this.build();
    } else this.relayout();
  }

  close() {
    const gs = this.gs;
    this.under.scene.setVisible(true);
    this.scene.resume(this.fromKey);
    this.scene.stop();
    gs?.resumePlay(); // back to the level: play time goes on (only if the player already played)
  }

  /** While an ad is loading or playing, this popup takes no taps (the scene under it is paused anyway). */
  private adLock = (on: boolean) => { this.input.enabled = !on; };
  /** Ads are offered only where DareHop shows them, and never in tester mode. */
  private get adsOn() { return platform.adsEnabled && !tester(); }

  /** From a result popup to the next attempt: DareHop may play a break ad first; the game goes on whatever the answer. */
  private async afterBreak(go: () => void) {
    const g = this.gs;
    if (await breakAd(g?.levelId, g?.movesMade ?? 0, tester(), this.adLock)) go();
  }

  private goTo(key: string, data?: object) {
    this.scene.stop(this.fromKey);
    this.scene.start(key, data);
  }

  build() {
    const k = this.spec.kind;
    const before = this.children.list.length;
    if (k === "levelStart") this.levelStart(this.spec.level);
    else if (k === "pause") this.pause();
    else if (k === "tutorial") this.tutorial();
    else if (k === "complete") this.complete();
    else if (k === "outOfMoves") this.outOfMoves();
    else if (k === "failed") this.failed();
    else if (k === "shop") this.shop();
    else if (k === "coins") this.coins();
    else this.settings();
    // Pop-in for everything just built (moved into one container centred on the screen).
    const built = this.children.list.slice(before) as unknown as (Phaser.GameObjects.GameObject & { x: number; y: number })[];
    const cx = this.W / 2, cy = this.H / 2;
    // Popup above the confetti (depth 5), confetti above the backdrop.
    const c = this.add.container(cx, cy).setDepth(10);
    for (const o of built) { o.x -= cx; o.y -= cy; c.add(o); }
    c.setScale(0.88).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 200, ease: "Back.easeOut" });
  }

  /* ---------------------------------------------------------- 04 Level Start */

  private levelStart(level: number) {
    const P = this.portrait;
    const L = levelById(level);
    panel(this, P ? 540 : 960, P ? 1037 : 561, P ? 956 : 940, P ? 1153 : 855);
    ribbon(this, P ? 540 : 954, P ? 446 : 115, P ? 730 : 690, `Level ${level}`, P ? 74 : 68);
    iconButton(this, P ? 967 : 1386, P ? 503 : 186, "ui-btn-close", 106, () => this.close());
    const best = store.p.stars[level] ?? 0;
    const sx = P ? [350, 540, 730] : [793, 956, 1119];
    sx.forEach((x, i) => { const s = this.add.image(x, P ? 653 : 259, "ui", i < best ? "ui-star-filled" : "ui-star-empty"); s.setScale((P ? 144 : 125) / 191); });
    card(this, P ? 540 : 958, P ? 956 : 497, P ? 712 : 638, P ? 369 : 292);
    this.objectives(L.objectives.map((o) => ({ frame: objectiveFrame(o), n: o.count })), P ? 540 : 958, P ? 888 : 461, P ? 211 : 182, P ? 306 : 270, P ? 1076 : 599, P ? 64 : 56);
    const xs = P ? [304, 540, 776] : [749, 960, 1162];
    PRE_GAME_SLOTS.forEach((slot, i) => this.preSlot(slot, xs[i], P ? 1263 : 733, P ? 175 : 150, level));
    button(this, P ? 540 : 954, P ? 1476 : 889, "primary", P ? 490 : 422, P ? 173 : 138, "Play", () => this.startLevel(level), { fontSize: P ? 86 : 70 });
  }

  private preSlot(slot: BoosterSlot, x: number, y: number, size: number, level: number) {
    const unlocked = preGameUnlocked(slot, level);
    const owned = store.p.boosters[slot] ?? 0;
    const v = boosterSlot(this, slot, x, y, size, { locked: !unlocked });
    v.setOwned(owned);
    const check = this.add.image(-size * 0.34, -size * 0.32, "ui", "fx-goal-check").setScale((size * 0.36) / 128).setVisible(this.chosen.has(slot));
    v.c.add(check);
    const c = v.c;
    pressable(c, () => {
      if (!unlocked) { this.tweens.add({ targets: c, angle: 6, duration: 50, yoyo: true, repeat: 2 }); return; }
      if (owned <= 0) { this.show({ kind: "shop", back: this.spec }); return; }
      if (this.chosen.has(slot)) this.chosen.delete(slot); else this.chosen.add(slot);
      check.setVisible(this.chosen.has(slot));
    }, { w: size, h: size });
  }

  private startLevel(level: number) {
    const pre = [...this.chosen].filter((s) => useBoosterItem(store.p, s));
    if (pre.length) store.commit();
    this.goTo("Game", { level, preGame: pre });
  }

  private objectives(items: { frame: string; n: number }[], cx: number, iy: number, size: number, gap: number, ty: number, fs: number) {
    const n = items.length;
    const sz = n >= 3 ? size * 0.78 : size;
    const g = n >= 3 ? gap * 0.78 : gap;
    items.forEach((it, i) => {
      const x = cx + (i - (n - 1) / 2) * g;
      this.add.image(x, iy, "cells", it.frame).setScale((sz * 1.28) / 128);
      text(this, x, ty, String(it.n), { size: fs, weight: 600 });
    });
  }

  /* ---------------------------------------------------------------- 06 Pause */

  private pause() {
    const P = this.portrait;
    panel(this, P ? 539 : 958, P ? 996 : 576, P ? 856 : 764, P ? 986 : 864);
    ribbon(this, P ? 540 : 960, P ? 496 : 125, P ? 650 : 595, "Paused", P ? 72 : 64);
    button(this, P ? 540 : 960, P ? 749 : 351, "primary", P ? 615 : 557, P ? 192 : 173, "Resume", () => this.close(), { fontSize: P ? 86 : 80 });
    button(this, P ? 540 : 960, P ? 965 : 545, "blue", P ? 413 : 374, P ? 135 : 125, "Restart", () => this.restart(), { fontSize: P ? 60 : 56, icon: "glyph-restart" });
    button(this, P ? 540 : 960, P ? 1134 : 697, "lavender", P ? 365 : 336, P ? 115 : 100, "Map", () => this.goTo("Map"), { fontSize: P ? 54 : 50, icon: "glyph-map-path" });
    this.audioToggle("music", P ? 398 : 831, P ? 1307 : 858, P ? 192 : 177, P ? 1422 : 950);
    this.audioToggle("sound", P ? 678 : 1081, P ? 1307 : 858, P ? 192 : 177, P ? 1422 : 950);
  }

  private audioToggle(which: "music" | "sound", x: number, y: number, size: number, ly: number) {
    const on = () => (which === "music" ? store.p.music : store.p.sound);
    const img = iconButton(this, x, y, which === "music" ? "ui-btn-music" : "ui-btn-sound", size, () => {
      if (which === "music") store.p.music = !store.p.music; else store.p.sound = !store.p.sound;
      store.applyAudio(); store.commit();
      img.setAlpha(on() ? 1 : 0.45);
    });
    img.setAlpha(on() ? 1 : 0.45);
    text(this, x, ly, which === "music" ? "Music" : "Sound", { size: size * 0.24, weight: 600, color: NAVY });
  }

  private restart() {
    const g = this.gs;
    if (!g) return;
    const level = g.levelId;
    this.scene.stop();
    this.scene.stop("Game");
    this.scene.start("Game", { level });
  }

  /* ------------------------------------------------------------- 07 Tutorial */

  private tutorial() {
    const P = this.portrait;
    panel(this, P ? 540 : 962, P ? 1018 : 595, P ? 964 : 1386, P ? 1595 : 883);
    ribbon(this, P ? 540 : 960, P ? 192 : 125, P ? 807 : 768, "How to Play", P ? 80 : 72);
    const cards = P ? [[541, 563, 794, 366], [541, 959, 794, 350], [541, 1345, 794, 346]] : [[547, 526, 384, 476], [960, 526, 376, 476], [1373, 526, 384, 476]];
    cards.forEach(([x, y, w, h]) => card(this, x, y, w, h));
    const tile = (x: number, y: number, s: number, frame: string, alt = false) => {
      this.add.image(x, y, "cells", alt ? "board-cell-b" : "board-cell-a").setScale(s / 128);
      this.add.image(x, y, "cells", frame).setScale((s * 0.98) / 128);
    };
    const fs = P ? 36 : 31;
    // Card 1: swap.
    {
      const [x, y] = cards[0];
      const s = P ? 155 : 135, d = P ? 145 : 128, ty = P ? y - 45 : y - 40;
      tile(x - d / 2 - 2, ty, s, "candy-blue-drop"); tile(x + d / 2 + 2, ty, s, "candy-pink-heart", true);
      this.add.image(x, ty, "ui", "ui-icon-swap-arrow").setScale((P ? 70 : 60) / 192);
      text(this, x, P ? y + 135 : y + 160, "Swap two adjacent candies.", { size: fs, weight: 600, wrap: P ? 700 : 330 });
    }
    // Card 2: match three.
    {
      const [x, y] = cards[1];
      const s = P ? 175 : 112, ty = P ? y - 21 : y - 40;
      [-1, 0, 1].forEach((i) => {
        tile(x + i * (s * 1.03), ty, s, "candy-yellow-star", i === 0);
        this.add.image(x + i * (s * 1.03), ty, "cells", "fx-select-00").setScale((s * 1.5) / 96 * 0.78);
      });
      text(this, x, P ? y + 129 : y + 160, "Match three or more of the same kind.", { size: fs, weight: 600, wrap: P ? 720 : 330 });
    }
    // Card 3: the three special families.
    {
      const [x, y] = cards[2];
      const specials: [string, string][] = [["special-striped-row", "Striped Candy"], ["special-garden-bomb", "Garden Bomb"], ["special-rainbow-sphere", "Rainbow Sphere"]];
      specials.forEach(([f, name], i) => {
        if (P) {
          const sx = x + (i - 1) * 196;
          tile(sx, y - 38, 165, f);
          text(this, sx, y + 58, name, { size: 24, weight: 600 });
        } else {
          const sy = y - 156 + i * 116;
          tile(x - 120, sy, 98, f);
          text(this, x - 58, sy, name, { size: 26, weight: 600, originX: 0 });
        }
      });
      text(this, x, P ? y + 131 : y + 160, "Special pieces clear more of the board.", { size: fs, weight: 600, wrap: P ? 720 : 330 });
    }
    button(this, P ? 540 : 960, P ? 1653 : 887, "primary", P ? 528 : 538, P ? 163 : 173, "Play", () => {
      store.p.tutorialSeen = true; store.commit(); this.close();
    }, { fontSize: P ? 86 : 90 });
  }

  /* -------------------------------------------------------- 08 Level Complete */

  private complete() {
    const P = this.portrait;
    const g = this.gs;
    const res = g?.result ?? { stars: 1, coins: 0 };
    const conf = this.add.sprite(P ? 540 : 960, P ? 820 : 360, "fx").setScale(2.6);
    conf.play("fx-level-complete-confetti");
    this.time.delayedCall(120, () => confettiRain(this));
    panel(this, P ? 541 : 960, P ? 999 : 581, P ? 870 : 748, P ? 1018 : 854);
    ribbon(this, P ? 540 : 960, P ? 480 : 125, P ? 650 : 595, "Level Complete", P ? 66 : 58);
    const stars = P ? [[321, 734, 182], [540, 682, 190], [757, 740, 182]] : [[768, 326, 160], [954, 300, 175], [1146, 326, 160]];
    stars.forEach(([x, y, s], i) => {
      const img = this.add.image(x, y, "ui", "ui-star-empty").setScale(s / 191);
      if (i < res.stars) {
        this.time.delayedCall(320 + i * 330, () => {
          img.setFrame("ui-star-filled").setScale((s / 191) * 1.35);
          this.tweens.add({ targets: img, scale: s / 191, duration: 260, ease: "Back.easeOut" });
          if (img.parentContainer) starBurst(this, img.x, img.y, s, img.parentContainer, img);
          const f = this.add.sprite(x, y, "ui").setScale((s * 1.6) / 256);
          f.play("fx-star-earned"); f.once("animationcomplete", () => f.destroy());
          sound.play("star", i);
        });
      }
    });
    const cx = P ? 541 : 960, cy = P ? 975 : 552;
    card(this, cx, cy, P ? 398 : 346, P ? 260 : 220);
    // Coin reward: a stack composed from the coin raster, amount in code.
    // Coin reward: a pile composed from the coin raster (back row first), amount in code.
    const cs = (P ? 78 : 66) / 194;
    const pile: [number, number][] = [[-1.1, 0.35], [0, 0.42], [1.1, 0.35], [-0.55, 0.05], [0.55, 0.05], [0, -0.28]];
    pile.forEach(([dx, dy]) => this.add.image(cx - (P ? 40 : 34) + dx * 194 * cs * 0.62, cy - 8 + dy * 194 * cs, "ui", "ui-coin").setScale(cs));
    text(this, cx + (P ? 118 : 102), cy + (P ? 8 : 6), `+${res.coins}`, { size: P ? 58 : 52, weight: 700, color: "#8a5a10", stroke: "#fff3d0", strokeW: 6 });
    button(this, P ? 540 : 960, P ? 1215 : 758, "primary", P ? 538 : 461, P ? 163 : 138, "Next", () => {
      const next = (g?.levelId ?? 1) + 1;
      if (next > LEVEL_COUNT) this.goTo("Map"); // the last level: only the map follows, so no break ad
      else void this.afterBreak(() => this.goTo("Map", { openLevel: next }));
    }, { fontSize: P ? 82 : 72 });
    button(this, P ? 361 : 806, P ? 1397 : 918, "blue", P ? 317 : 269, P ? 119 : 106, "Retry", () => void this.afterBreak(() => this.restart()), { fontSize: P ? 56 : 50, icon: "glyph-restart" });
    button(this, P ? 717 : 1114, P ? 1397 : 918, "lavender", P ? 317 : 269, P ? 119 : 106, "Map", () => this.goTo("Map"), { fontSize: P ? 56 : 50, icon: "glyph-map-path" });
  }

  /* ---------------------------------------------------------- 09 Out of Moves */

  private outOfMoves() {
    const P = this.portrait;
    const price = secondChancePrice(store.p);
    panel(this, P ? 541 : 960, P ? 999 : 581, P ? 870 : 748, P ? 1018 : 854);
    ribbon(this, P ? 540 : 960, P ? 484 : 125, P ? 650 : 595, "Out of Moves", P ? 66 : 58);
    const buy = () => {
      if (store.p.coins < price) { sound.play("invalid"); this.show({ kind: "shop", back: { kind: "outOfMoves" } }); return; }
      const n = buySecondChance(store.p);
      if (!n) return;
      store.commit();
      sound.play("coin");
      platform.event("extra_moves", { level: this.gs?.levelId, price });
      this.close();
      this.gs?.addMoves(n);
    };
    this.coinText = undefined;
    this.adNote = undefined;
    const run = this.gs;
    if (run && movesAdOffered(store.p, run.movesAds, this.adsOn)) { this.outOfMovesWithAd(run); return; }
    button(this, P ? 540 : 960, P ? 765 : 371, "blue", P ? 634 : 557, P ? 211 : 182, "+5 Moves", buy, { fontSize: P ? 92 : 82 });
    // Price: 300 coins, or free for the first second chance of the day (doc rule).
    const g = button(this, P ? 540 : 960, P ? 1070 : 634, "primary", P ? 634 : 557, P ? 240 : 211, price === 0 ? "Free" : fmt(price), buy, { fontSize: P ? 110 : 98, icon: price === 0 ? undefined : "ui-coin", iconSize: P ? 150 : 136 });
    if (store.p.coins < price) g.setAlpha(0.92);
    button(this, P ? 540 : 960, P ? 1326 : 864, "cream", P ? 625 : 547, P ? 158 : 138, "No thanks", () => this.show({ kind: "failed" }), { fontSize: P ? 70 : 62 });
  }

  /**
   * The same popup when +5 moves come from an ad: "Watch ad · +5" in place of the Coin price (never both for the same
   * reward). During the 2-minute wait after a watched ad the button is greyed and shows "Next ad in m:ss".
   */
  private outOfMovesWithAd(run: GameScene) {
    const P = this.portrait;
    const x = P ? 540 : 960, w = P ? 634 : 557;
    const watch = () => void this.adMoves(run);
    button(this, x, P ? 765 : 371, "blue", w, P ? 211 : 182, "+5 Moves", watch, { fontSize: P ? 92 : 82 });
    const ad = button(this, x, P ? 1070 : 634, "lavender", w, P ? 200 : 176, "", watch, { fontSize: P ? 70 : 62 });
    const refresh = () => {
      const l = movesAdLabel(store.p);
      if (ad.label!.text !== l.label) ad.setLabel(l.label);
      ad.setAlpha(l.ready ? 1 : 0.5);
    };
    refresh();
    this.time.addEvent({ delay: 500, loop: true, callback: refresh }); // the countdown; ends with the popup
    button(this, x, P ? 1326 : 864, "cream", P ? 625 : 547, P ? 158 : 138, "No thanks", () => this.show({ kind: "failed" }), { fontSize: P ? 70 : 62 });
    this.adNote = text(this, x, P ? 1450 : 958, "", { size: P ? 36 : 32, weight: 600, color: "#6b2140", wrap: w });
  }

  /** +5 moves only for an ad watched to the end, once per attempt, and only if that attempt still waits for moves. */
  private async adMoves(run: GameScene) {
    const attempt = run.g;
    const waiting = () => this.spec.kind === "outOfMoves" && this.gs === run && run.g === attempt && !run.ended && attempt.movesLeft <= 0;
    const p = store.p, before = p.rewardAdAt;
    const r = await watchForMoves(p, run.levelId, waiting, this.adLock);
    if (p.rewardAdAt !== before) store.commit(); // keeps the 2-minute wait after a watched ad
    if (!r) return;
    if (!r.moves) { if (this.adNote?.active) this.adNote.setText(r.note); return; }
    run.movesAds++;
    sound.play("coin");
    this.close();
    run.addMoves(r.moves);
  }

  /* ---------------------------------------------------------- 10 Level Failed */

  private failed() {
    const P = this.portrait;
    const g = this.gs;
    if (g && !this.failApplied) {
      this.failApplied = true;
      g.ended = true;
      void sound.jingle("fail");
      platform.event("level_failed", { level: g.levelId });
      platform.gameplay(false);
    }
    const puff = this.add.sprite(P ? 540 : 960, P ? 980 : 560, "fx").setScale(2.4);
    puff.play("fx-level-failed");
    panel(this, P ? 541 : 960, P ? 999 : 581, P ? 870 : 748, P ? 1018 : 854);
    ribbon(this, P ? 540 : 960, P ? 480 : 125, P ? 650 : 595, "Level Failed", P ? 66 : 58);
    card(this, P ? 540 : 960, P ? 863 : 451, P ? 726 : 627, P ? 458 : 384);
    const objs = g ? g.g.level.objectives.map((o, i) => ({ frame: objectiveFrame(o), n: g.g.objectiveRemaining(i) })) : [];
    this.objectives(objs, P ? 540 : 960, P ? 830 : 461, P ? 260 : 230, P ? 350 : 304, P ? 1034 : 601, P ? 66 : 60);
    button(this, P ? 540 : 960, P ? 1211 : 758, "primary", P ? 605 : 518, P ? 173 : 154, "Retry", () => void this.afterBreak(() => this.restart()), { fontSize: P ? 86 : 76, icon: "glyph-restart", iconSize: P ? 96 : 86 });
    button(this, P ? 540 : 960, P ? 1388 : 916, "lavender", P ? 432 : 365, P ? 125 : 111, "Map", () => this.goTo("Map"), { fontSize: P ? 60 : 54, icon: "glyph-map-path" });
  }

  /* ------------------------------------------------------------ 11 Booster Shop */

  private shop() {
    const P = this.portrait;
    const back = (this.spec as { back?: PopupSpec }).back;
    panel(this, P ? 540 : 960, P ? 995 : 581, P ? 996 : 1478, P ? 1663 : 912);
    ribbon(this, P ? 540 : 954, P ? 150 : 106, P ? 700 : 730, "Booster Shop", P ? 68 : 66);
    const toCoins = () => this.show({ kind: "coins", back: this.spec });
    const pill = coinPill(this, P ? 231 : 394, P ? 323 : 202, P ? 86 : 77, fmt(store.p.coins), toCoins);
    this.coinText = pill.t;
    // Not in design 11: opens the Coins window (balance, where coins are kept, DareHop Coin packages).
    button(this, P ? 560 : 1440, P ? 323 : 202, "lavender", P ? 300 : 210, P ? 86 : 77, "Get Coins", toCoins, { fontSize: P ? 40 : 34 });
    iconButton(this, P ? 955 : 1613, P ? 250 : 202, "ui-btn-close", 106, () => (back ? this.show(back) : this.close()));
    type Cell = { slot: BoosterSlot; frame: string; x: number; y: number; cw: number; ch: number; ss: number; so: number; bo: number; bw: number; bh: number };
    const cells: Cell[] = [];
    if (P) {
      IN_LEVEL_SLOTS.forEach((slot, i) => cells.push({ slot, frame: `booster-slot-inlevel-${i + 1}`, x: [327, 750][i % 2], y: [625, 1105][Math.floor(i / 2)], cw: 384, ch: 442, ss: 288, so: -58, bo: 150, bw: 298, bh: 92 }));
      PRE_GAME_SLOTS.forEach((slot, i) => cells.push({ slot, frame: `booster-slot-pregame-${i + 1}`, x: [240, 542, 842][i], y: 1595, cw: 290, ch: 365, ss: 221, so: -48, bo: 115, bw: 230, bh: 77 }));
    } else {
      IN_LEVEL_SLOTS.forEach((slot, i) => cells.push({ slot, frame: `booster-slot-inlevel-${i + 1}`, x: [447, 787, 1127, 1465][i], y: 451, cw: 298, ch: 326, ss: 221, so: -44, bo: 106, bw: 230, bh: 73 }));
      PRE_GAME_SLOTS.forEach((slot, i) => cells.push({ slot, frame: `booster-slot-pregame-${i + 1}`, x: [614, 954, 1292][i], y: 816, cw: 298, ch: 326, ss: 221, so: -46, bo: 108, bw: 230, bh: 73 }));
    }
    for (const c of cells) {
      card(this, c.x, c.y, c.cw, c.ch);
      const info = boosterInfo(c.slot);
      // Icon a little higher than in design 11 to make room for the booster's name and effect.
      const iconSize = P ? c.ss * 0.78 : c.ss * 0.62;
      const iconY = P ? c.y + c.so - c.ss * 0.12 : c.y - 82;
      const v = boosterSlot(this, c.slot, c.x, iconY, iconSize);
      const upd = () => v.setOwned(store.p.boosters[c.slot] ?? 0);
      upd();
      const nameY = P ? c.y + c.so + c.ss * 0.36 : c.y + 14;
      text(this, c.x, nameY, info.name, { size: P ? c.bh * 0.44 : 34, weight: 700, color: "#6b2140" });
      text(this, c.x, P ? nameY + c.bh * 0.5 : c.y + 54, info.desc, { size: P ? c.bh * 0.27 : 25, weight: 500, color: "#5a3a2a", wrap: c.cw - 24 });
      button(this, c.x, P ? c.y + c.bo + c.bh * 0.12 : c.y + 122, "primary", c.bw, c.bh, fmt(info.price), () => {
        if (buyBooster(store.p, c.slot)) {
          sound.play("coin");
          platform.event("booster_buy", { slot: c.slot });
          store.commit(); upd();
        } else {
          sound.play("invalid");
          this.tweens.add({ targets: pill.c, x: pill.c.x + 10, duration: 50, yoyo: true, repeat: 2 });
          if (wallet.canBuy) this.time.delayedCall(350, toCoins);
        }
      }, { fontSize: c.bh * 0.52, icon: "ui-coin", iconSize: c.bh * 0.66 });
    }
  }


  /* ------------------------------------------------------------- Coins (not in the designs) */

  /**
   * Drawn in the style of the Settings popup: the balance, where the coins are kept, and the game's
   * DareHop Coin packages. A package is bought in DareHop's own dialog; the game never sees Credits.
   */
  private coins() {
    const P = this.portrait;
    const back = (this.spec as { back?: PopupSpec }).back;
    const packs = wallet.canBuy ? wallet.packages.slice(0, 3) : [];
    const rows = Math.max(2, packs.length), step = P ? 200 : 175, first = P ? 520 : 470;
    const statusAt = first + (rows - 1) * step + (P ? 175 : 155);
    const cx = P ? 540 : 960, cy = P ? 960 : 545, pw = P ? 930 : 1100, ph = statusAt + (P ? 95 : 80), top = cy - ph / 2;
    panel(this, cx, cy, pw, ph);
    ribbon(this, cx, top + 57, P ? 640 : 600, "Coins", P ? 72 : 66);
    iconButton(this, cx + pw / 2 - 65, top + 167, "ui-btn-close", 100, () => (back ? this.show(back) : this.close()));
    const pillY = top + (P ? 235 : 215);
    const ad = this.adsOn;
    const pillX = ad ? cx - 240 : cx; // with a Coin ad, the balance moves left and the ad button stands beside it
    const pill = coinPill(this, pillX, pillY, P ? 96 : 86, fmt(store.p.coins));
    this.coinText = pill.t;
    text(this, cx, top + (P ? 365 : 325) + (ad ? 12 : 0), wallet.note(), { size: P ? 34 : 30, weight: 500, color: NAVY, wrap: pw - 170 });
    const status = text(this, cx, top + statusAt, "", { size: P ? 38 : 34, weight: 600, color: "#6b2140", wrap: pw - 140 });
    let busy = false; // a purchase is waiting for DareHop
    if (ad) {
      const adX = cx + 125, h = P ? 96 : 86;
      const left = text(this, adX, pillY + h / 2 + 20, "", { size: P ? 28 : 25, weight: 500, color: NAVY });
      const watch = button(this, adX, pillY, "lavender", 400, h, "", async () => {
        if (busy) return;
        const r = await watchForCoins(store.p, this.adLock);
        if (!r) return;
        if (r.coins) store.commit(); // first: the coins are the player's even if this window is gone
        if (!watch.active || this.spec.kind !== "coins") return;
        status.setText(r.note);
        if (r.coins) { sound.play("coin"); starBurst(this, pillX, pillY, 160); }
        refresh();
      }, { fontSize: P ? 38 : 36 });
      const refresh = () => {
        const st = coinAdState(store.p), l = coinAdLabel(st);
        if (watch.label!.text !== l.label) watch.setLabel(l.label);
        if (left.text !== l.note) left.setText(l.note);
        watch.setAlpha(st.ready ? 1 : 0.5);
      };
      refresh();
      this.time.addEvent({ delay: 500, loop: true, callback: refresh }); // the countdown; ends with the window
    }
    if (platform.canLogin) {
      // Guests: "Log in to use Coins" and Log in, in place of the packages: the only Log in in the game (owner's rule,
      // like Poki and CrazyGames). It saves first, then opens DareHop's login window; Cancel just leaves the message.
      text(this, cx, top + (P ? 505 : 440), "Log in to use Coins", { size: P ? 50 : 44, weight: 700, color: "#6b2140", wrap: pw - 170 });
      button(this, cx, top + (P ? 650 : 565), "blue", P ? 420 : 380, P ? 116 : 100, "Log in", async () => {
        if (adBusy() || platform.loginOpen) return;
        this.adLock(true);
        const r = await platform.login();
        platform.event("login", { from: "coins", status: r });
        const say = (t: string) => { if (status.active) status.setText(t); };
        if (r === "done") { say("Loading your account…"); return; } // DareHop starts the game again: no more taps
        this.adLock(false);
        say({ cancelled: "", not_saved: "Your game couldn't be saved, so you weren't logged in. Try again.", error: "Login didn't work. Please try again." }[r]);
      }, { fontSize: P ? 56 : 50 });
      return;
    }
    if (!packs.length) {
      const why = wallet.source !== "darehop"
        ? "Coin packages are sold on DareHop to signed-in players."
        : "This game has no coin packages yet.";
      text(this, cx, top + first + step / 2, `${why}\nYou earn coins by clearing levels: 10 for each star, plus a bonus the first time.`, { size: P ? 38 : 34, weight: 500, color: NAVY, wrap: pw - 200 });
      if (wallet.canBuy && !wallet.packages.length) void wallet.loadPackages().then(() => { if (wallet.packages.length && this.spec.kind === "coins") this.show(this.spec); });
      return;
    }
    const cw = P ? 800 : 900, chh = P ? 170 : 150;
    packs.forEach((pk, i) => {
      const y = top + first + i * step;
      card(this, cx, y, cw, chh);
      const coin = this.add.image(cx - cw / 2 + 85, y, "ui", "ui-coin");
      coin.setScale((P ? 96 : 86) / coin.height);
      text(this, cx - cw / 2 + 155, y - (P ? 24 : 20), `${fmt(pk.coins)} Coins`, { size: P ? 52 : 48, weight: 700, color: "#6b2140", originX: 0 });
      text(this, cx - cw / 2 + 155, y + (P ? 34 : 30), pk.title, { size: P ? 30 : 28, weight: 500, color: "#5a3a2a", originX: 0 });
      button(this, cx + cw / 2 - 160, y, "primary", P ? 270 : 260, P ? 110 : 100, `${fmt(pk.credits)} Credits`, async () => {
        if (busy) return;
        busy = true;
        status.setText("Waiting for DareHop…");
        await platform.flush();
        const r = await wallet.buy(pk.id, store.p.coins);
        busy = false;
        if (!this.scene.isActive() || this.spec.kind !== "coins") return;
        if (r.result === "ok") {
          store.p.coins = r.coins!;
          store.commit();
          sound.play("coin");
          starBurst(this, pillX, pillY, 160); // the popup sits at scale 1 in the screen centre, so these are screen positions
          status.setText(`${fmt(r.added!)} coins added!`);
          platform.event("coin_package", { id: pk.id });
        } else {
          sound.play("invalid");
          status.setText({
            cancelled: "Purchase cancelled.",
            no_credits: "Not enough DareHop Credits.",
            locked: "Your DareHop wallet is locked.",
            gone: "That package is no longer sold.",
            error: "Something went wrong. Please try again.",
          }[r.result]);
        }
      }, { fontSize: P ? 40 : 38 });
    });
  }

  /* ------------------------------------------------------------- 12 Settings */

  private settings() {
    const P = this.portrait;
    panel(this, P ? 538 : 959, P ? 966 : 576, P ? 930 : 842, P ? 894 : 730);
    ribbon(this, P ? 540 : 954, P ? 576 : 192, P ? 692 : 634, "Settings", P ? 72 : 66);
    iconButton(this, P ? 938 : 1315, P ? 686 : 298, "ui-btn-close", 100, () => this.close());
    const rows: ["music" | "sound", number][] = [["music", P ? 908 : 492], ["sound", P ? 1200 : 756]];
    for (const [which, y] of rows) {
      card(this, P ? 540 : 960, y, P ? 804 : 722, P ? 260 : 237);
      const get = () => (which === "music" ? store.p.music : store.p.sound);
      const flip = () => {
        if (which === "music") store.p.music = !store.p.music; else store.p.sound = !store.p.sound;
        store.applyAudio(); store.commit();
        tog.setFrame(get() ? "ui-toggle-on" : "ui-toggle-off");
      };
      iconButton(this, P ? 273 : 716, y, which === "music" ? "ui-btn-music" : "ui-btn-sound", P ? 183 : 154, flip);
      text(this, P ? 413 : 849, y, which === "music" ? "Music" : "Sound", { size: P ? 62 : 56, weight: 600, color: NAVY, originX: 0 });
      const tog = this.add.image(P ? 782 : 1177, y, "ui", get() ? "ui-toggle-on" : "ui-toggle-off");
      tog.setScale((P ? 221 : 192) / 201);
      pressable(tog, flip);
    }
    if (platform.portalMuted) text(this, P ? 540 : 960, P ? 1372 : 905, "Sound is muted by DareHop.", { size: P ? 34 : 30, weight: 500, color: NAVY });
  }
}
