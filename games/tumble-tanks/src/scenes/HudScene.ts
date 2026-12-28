/**
 * Everything drawn over the battle at screen scale: health, XP, level, boss bar, touch controls,
 * the "pick 1 of 3" cards and the popups (pause, revive, win, lose, leave, coins).
 */
import Phaser from "phaser";
import type { BattleScene } from "./BattleScene";
import type { BattleEvent } from "../core/battle";
import { CardPicker } from "../shared/cards/CardPicker";
import { ABILITIES } from "../data/abilities";
import { BOOSTERS } from "../data/tanks";
import { isWorldEnd, LEVELS, LEVEL_COUNT, WORLDS, worldOf } from "../data/levels";
import { BREAK_AD_MIN_SECONDS, reviveOffer } from "../core/economy";
import { SW } from "../debug/switches";
import { platform } from "../platform/platform";
import { adsOn, adWait, coinsOffered, loginOn, rewardedAd, runAd } from "../game/ads";
import { addLogin } from "../ui/login";
import { addWatchCoins } from "../ui/watchCoins";
import { isMuted, store, toggleMute } from "../game/app";
import { sfx } from "../audio/sfx";
import { button, C, dim, FONT, iconButton, panel, popIn, starImg, text, uiScale, type Button } from "../ui/kit";
import { ICON, size } from "../art/art";
import { drawArtCard } from "../ui/cards";

type PopupKind = "pause" | "revive" | "win" | "lose" | "leave" | "coins" | "vsmenu" | "vsend";

interface Control {
  x: number;
  y: number;
  r: number;
  kind: "left" | "right" | "fire" | "booster" | "aimUp" | "aimDown";
}

export class HudScene extends Phaser.Scene {
  private bs!: BattleScene;
  private g!: Phaser.GameObjects.Graphics;
  private hpFrame!: Phaser.GameObjects.Image;
  private hpFill!: Phaser.GameObjects.Image;
  private xpFrame!: Phaser.GameObjects.Image;
  private xpFill!: Phaser.GameObjects.Image;
  private lvBadge!: Phaser.GameObjects.Image;
  private bossFrame!: Phaser.GameObjects.Image;
  private bossFill!: Phaser.GameObjects.Image;
  private bossSkull!: Phaser.GameObjects.Image;
  private ctrlImgs!: Record<"left" | "right" | "fire" | "fireIcon" | "booster" | "boosterIcon" | "aimUp" | "aimUpIcon" | "aimDown" | "aimDownIcon", Phaser.GameObjects.Image>;
  private ctrlG!: Phaser.GameObjects.Graphics;
  private levelText!: Phaser.GameObjects.Text;
  private leftText!: Phaser.GameObjects.Text;
  private hpText!: Phaser.GameObjects.Text;
  private lvText!: Phaser.GameObjects.Text;
  private bossText!: Phaser.GameObjects.Text;
  private ctrlTexts: Phaser.GameObjects.GameObject[] = [];
  private capsGone = false;
  private hint: Phaser.GameObjects.Text | null = null;
  private abilityRow!: Phaser.GameObjects.Container;
  private pauseBtn!: Button;
  private muteBtn!: Button;
  private testTag: Phaser.GameObjects.Text | null = null;
  private picker: CardPicker | null = null;
  private popup: { kind: PopupKind; root: Phaser.GameObjects.Container; dim: Phaser.GameObjects.Rectangle } | null = null;
  private popupStack: PopupKind[] = [];
  private controls: Control[] = [];
  private showTouch = false;
  private pressed = new Set<string>();
  private lastBoosterDown = false;
  private autoTimer = 0;
  private endShown = false;
  private winInfo: { coins: number; stars: number } | null = null;
  private pausedByPlatform = false;
  /** Repairs from a watched ad in this level (counted apart from free and paid ones). */
  private adRepairs = 0;
  /** Why the last ad gave no repair (shown in the Wrecked popup). */
  private reviveNote = "";
  private sc = 1;
  /** Co-op and duel: "Wrecked! Back in a moment…" / "Waiting for the host…". */
  private noteText: Phaser.GameObjects.Text | null = null;

  constructor() {
    super("hud");
  }

  init(data: { battle: BattleScene }): void {
    this.bs = data.battle;
    this.picker = null;
    this.popup = null;
    this.popupStack = [];
    this.endShown = false;
    this.winInfo = null;
    this.autoTimer = 0;
    this.pausedByPlatform = false;
    this.adRepairs = 0;
    this.reviveNote = "";
    this.pressed.clear();
    this.ctrlTexts = [];
    this.hint = null;
  }

  create(): void {
    this.showTouch = this.sys.game.device.input.touch;
    this.ctrlG = this.add.graphics().setDepth(2);
    this.g = this.add.graphics();
    // bars
    this.hpFrame = this.add.image(0, 0, "ui/health_bar").setOrigin(0, 0);
    this.hpFill = this.add.image(0, 0, "ui/health_fill").setOrigin(0, 0);
    this.xpFrame = this.add.image(0, 0, "ui/xp_bar").setOrigin(0, 0);
    this.xpFill = this.add.image(0, 0, "ui/xp_fill").setOrigin(0, 0);
    this.lvBadge = this.add.image(0, 0, "ui/level_badge");
    this.bossFrame = this.add.image(0, 0, "ui/health_bar").setOrigin(0, 0).setVisible(false);
    this.bossFill = this.add.image(0, 0, "ui/health_fill_red").setOrigin(0, 0).setVisible(false);
    this.bossSkull = this.add.image(0, 0, "ui/skull_boss_badge").setVisible(false);
    // touch controls (kit art) and desktop meters
    const boosterIcon = ICON[this.bs.battle.boosterId];
    this.ctrlImgs = {
      left: this.add.image(0, 0, "ui/drive_left").setDepth(1),
      right: this.add.image(0, 0, "ui/drive_right").setDepth(1),
      fire: this.add.image(0, 0, "ui/fire_button").setDepth(1),
      fireIcon: this.add.image(0, 0, "battle/player_shell").setDepth(3).setRotation(-Math.PI / 4),
      booster: this.add.image(0, 0, "ui/booster_button").setDepth(1),
      boosterIcon: this.add.image(0, 0, boosterIcon).setDepth(3),
      // raise / lower the cannon (same as W / S): kit round button + arrow turned up / down
      aimUp: this.add.image(0, 0, "ui/round_icon_button").setDepth(1),
      aimUpIcon: this.add.image(0, 0, "ui/arrow_right").setDepth(3).setRotation(-Math.PI / 2),
      aimDown: this.add.image(0, 0, "ui/round_icon_button").setDepth(1),
      aimDownIcon: this.add.image(0, 0, "ui/arrow_right").setDepth(3).setRotation(Math.PI / 2),
    };
    this.levelText = text(this, 0, 0, "", { size: 26 });
    this.leftText = text(this, 0, 0, "", { size: 22 });
    this.hpText = text(this, 0, 0, "", { size: 20 });
    this.lvText = text(this, 0, 0, "", { size: 22 });
    this.bossText = text(this, 0, 0, "", { size: 22 }).setVisible(false);
    this.abilityRow = this.add.container(0, 0);
    this.pauseBtn = iconButton(this, 0, 0, "ui/pause_badge", () => this.openPause());
    this.muteBtn = iconButton(this, 0, 0, this.muteKey(), () => {
      toggleMute();
      this.muteBtn.setLabel(this.muteKey());
    });
    if (SW.active) this.testTag = text(this, 0, 0, "TEST", { size: 18, color: "#ffe066" });
    const lv = this.bs.level;
    const vs = this.bs.versus;
    this.levelText.setText(vs ? (vs.setup.mode === "duel" ? `Duel · ${lv.name}` : `Co-op · Level ${lv.n} · ${lv.name}`) : `Level ${lv.n} · ${lv.name}`);
    if (vs) {
      this.noteText = text(this, 0, 0, "", { size: 30, color: "#ffe066" }).setVisible(false);
      if (vs.setup.mode === "duel") for (const o of [this.xpFrame, this.xpFill, this.lvBadge, this.lvText]) o.setVisible(false);
    }
    if (lv.n === 1 && !vs) {
      const line = this.showTouch ? "The hill aims your cannon. The ▲ ▼ buttons raise and lower it!" : "The hill aims your cannon. W and S raise and lower it!";
      this.hint = text(this, 0, 0, line, { size: 20 });
      this.time.delayedCall(14000, () => {
        this.capsGone = true;
        this.tweens.add({ targets: [this.hint, ...this.ctrlTexts], alpha: 0, duration: 600 });
      });
    }
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.wasTouch && !this.showTouch) {
        this.showTouch = true;
        this.layout();
      }
    });
    const kb = this.input.keyboard!;
    kb.on("keydown-P", () => this.togglePause());
    kb.on("keydown-ESC", () => this.togglePause());
    kb.on("keydown-M", () => {
      toggleMute();
      this.muteBtn.setLabel(this.muteKey());
    });
    this.layout();
    this.scale.on("resize", this.onResize, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.onResize, this));
  }

  private muteKey(): string {
    return isMuted() ? "ui/sound_off_badge" : "ui/sound_on_badge";
  }

  private onResize(): void {
    this.layout();
    this.picker?.relayout();
    this.redrawPopup();
  }

  private redrawPopup(): void {
    if (!this.popup) return;
    const k = this.popup.kind;
    this.popup.root.destroy(true);
    this.popup.dim.destroy();
    this.popup = null;
    this.buildPopup(k, false);
  }

  private layout(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const sc = (this.sc = uiScale(this));
    const portrait = H > W;
    const top = 16 * sc;
    this.pauseBtn.setPosition(W - 44 * sc, top + 30 * sc).setScale(sc);
    this.muteBtn.setPosition(W - 120 * sc, top + 30 * sc).setScale(sc);
    this.testTag?.setPosition(W - 82 * sc, top + 78 * sc).setScale(sc);
    if (portrait) {
      this.levelText.setPosition(W / 2, top + 116 * sc).setScale(sc * 0.9);
      this.leftText.setPosition(W / 2, top + 146 * sc).setScale(sc * 0.9);
    } else {
      this.levelText.setPosition(W / 2, top + 18 * sc).setScale(sc);
      this.leftText.setPosition(W / 2, top + 48 * sc).setScale(sc);
    }
    // health 260 wide, XP under it with the level badge on its left
    const x = 18 * sc;
    const hw = 260 * sc;
    const hh = hw * (44 / 320);
    this.hpFrame.setPosition(x, top).setDisplaySize(hw, hh);
    this.hpFill.setPosition(x + hw * (18 / 640), top + hh * (18 / 88)).setDisplaySize(hw * (604 / 640), hh * (52 / 88));
    this.hpText.setPosition(x + hw / 2, top + hh / 2 - 1).setScale(sc);
    const xy = top + hh + 10 * sc;
    const bx = x + 22 * sc;
    const xw = 210 * sc;
    const xh = xw * (36 / 320);
    this.xpFrame.setPosition(bx + 18 * sc, xy + 22 * sc - xh / 2).setDisplaySize(xw, xh);
    this.xpFill.setPosition(bx + 18 * sc + xw * (18 / 640), xy + 22 * sc - xh / 2 + xh * (18 / 72)).setDisplaySize(xw * (604 / 640), xh * (36 / 72));
    this.lvBadge.setPosition(bx, xy + 22 * sc).setDisplaySize(46 * sc, 46 * sc);
    this.lvText.setPosition(bx, xy + 21 * sc).setScale(sc);
    // boss bar
    const bw = Math.min(W * 0.52, 420 * sc);
    const bby = (portrait ? top + 186 : top + 96) * sc;
    const bh = bw * (44 / 320);
    this.bossFrame.setPosition(W / 2 - bw / 2, bby).setDisplaySize(bw, bh);
    this.bossFill.setPosition(W / 2 - bw / 2 + bw * (18 / 640), bby + bh * (18 / 88)).setDisplaySize(bw * (604 / 640), bh * (52 / 88));
    this.bossSkull.setPosition(W / 2 - bw / 2 - 6 * sc, bby + bh / 2).setDisplaySize(58 * sc, 35 * sc);
    this.bossText.setPosition(W / 2, bby - 14 * sc).setScale(sc);
    this.hint?.setPosition(W / 2, portrait ? H * 0.3 : (portrait ? 186 : 122) * sc).setScale(Math.min(sc, (W * 0.9) / 760));
    this.noteText?.setPosition(W / 2, H * 0.3).setScale(Math.min(sc, (W * 0.9) / 560));
    // touch controls
    const m = 22 * sc;
    const big = 62 * sc;
    const mid = 48 * sc;
    this.controls = [
      { kind: "left", x: m + mid, y: H - m - mid, r: mid },
      { kind: "right", x: m + mid * 3 + 20 * sc, y: H - m - mid, r: mid },
      { kind: "fire", x: W - m - big, y: H - m - big, r: big },
      { kind: "booster", x: W - m - big * 2 - mid - 18 * sc, y: H - m - mid * 0.9, r: mid },
    ];
    // cannon up / down: a column above the fire button, in reach of the same thumb
    const sm = 36 * sc;
    const fc = this.controls[2];
    const downY = fc.y - fc.r - 16 * sc - sm;
    this.controls.push(
      { kind: "aimDown", x: fc.x, y: downY, r: sm },
      { kind: "aimUp", x: fc.x, y: downY - sm * 2 - 14 * sc, r: sm },
    );
    const ci = this.ctrlImgs;
    for (const c of this.controls) {
      const im = ci[c.kind];
      if (c.kind === "left" || c.kind === "right") im.setDisplaySize(c.r * 2.1, c.r * 2.1 * (260 / 320));
      else im.setDisplaySize(c.r * 2, c.r * 2);
      im.setPosition(c.x, c.y);
    }
    const f = this.controls[2];
    ci.fireIcon.setPosition(f.x, f.y).setDisplaySize(f.r * 1.1, f.r * 1.1 * (49 / 96));
    const bo = this.controls[3];
    ci.boosterIcon.setPosition(bo.x, bo.y).setDisplaySize(bo.r * 1.3, bo.r * 1.3);
    const au = this.controls[5];
    const ad = this.controls[4];
    ci.aimUpIcon.setPosition(au.x, au.y).setDisplaySize(au.r * 1.25, au.r * 1.25);
    ci.aimDownIcon.setPosition(ad.x, ad.y).setDisplaySize(ad.r * 1.25, ad.r * 1.25);
    // keyboard players in level 1: key caps beside the on-screen buttons (like the reference's tutorial)
    this.ctrlTexts.forEach((t) => t.destroy());
    this.ctrlTexts = [];
    if (!this.showTouch && this.bs.levelN === 1 && !this.capsGone && !this.bs.versus) {
      const L = this.controls[0];
      const R = this.controls[1];
      const cap = (x: number, y: number, label: string) => this.ctrlTexts.push(keyCap(this, x, y, label, sc));
      cap(L.x - 22 * sc, L.y - L.r - 24 * sc, "←");
      cap(L.x + 22 * sc, L.y - L.r - 24 * sc, "A");
      cap(R.x - 22 * sc, R.y - R.r - 24 * sc, "→");
      cap(R.x + 22 * sc, R.y - R.r - 24 * sc, "D");
      cap(f.x, f.y - f.r - 26 * sc, "SPACE");
      cap(au.x - au.r - 30 * sc, au.y, "W");
      cap(ad.x - ad.r - 30 * sc, ad.y, "S");
      cap(bo.x, bo.y - bo.r - 26 * sc, "B");
    }
    this.renderAbilities();
  }

  private renderAbilities(): void {
    this.abilityRow.removeAll(true);
    const b = this.bs.battle;
    const sc = this.sc;
    const counts: Record<string, number> = {};
    b.taken.forEach((id) => (counts[id] = (counts[id] ?? 0) + 1));
    let i = 0;
    for (const id of Object.keys(counts)) {
      const x = i * 40 * sc;
      this.abilityRow.add(this.add.image(x, 0, ICON[id]).setDisplaySize(36 * sc, 36 * sc));
      if (counts[id] > 1) this.abilityRow.add(text(this, x + 14 * sc, 12 * sc, "" + counts[id], { size: Math.round(15 * sc) }));
      i++;
    }
    const portrait = this.scale.height > this.scale.width;
    this.abilityRow.setPosition(this.sc * 38, this.sc * (portrait ? 128 : 126));
  }

  // ───────────────────────────── per frame

  update(_t: number, dms: number): void {
    const b = this.bs.battle;
    this.readControls();
    this.drawHud();

    if (this.bs.versus) {
      this.updateVersus(dms);
      return;
    }
    // cards
    if (b.state === "pick" && !this.picker && !this.popup) this.showPicker();
    if (this.picker && SW.autoplay && !this.bs.isPaused()) {
      this.autoTimer += dms / 1000;
      if (this.autoTimer > 0.7) {
        this.autoTimer = 0;
        this.picker.pickNow(0);
      }
    }
    // end states
    if (b.state === "down" && !this.popup) this.buildPopup("revive");
    if ((b.state === "won" || b.state === "lost") && !this.endShown) {
      this.endShown = true;
      this.finishLevel();
    }
    if (SW.autoplay && this.popup && !this.bs.isPaused()) this.autoPopup(dms / 1000);
  }

  /** Co-op and duel: card offers that don't stop the fight, the wreck note, the end popup. */
  private updateVersus(dms: number): void {
    const b = this.bs.battle;
    if (this.picker && (!b.offer || b.state !== "play")) {
      // taken for the player (time ran out), or the tank was wrecked
      this.picker.destroy();
      this.picker = null;
    }
    if (b.offer && !this.picker && !this.popup && b.state === "play") this.showPicker();
    if (this.picker && SW.autoplay) {
      this.autoTimer += dms / 1000;
      if (this.autoTimer > 0.7) {
        this.autoTimer = 0;
        this.picker.pickNow(0);
      }
    }
    const quiet = (this.bs.session?.quiet ?? 0) > 3;
    const note = b.state !== "play" ? "" : quiet ? "Waiting for the host…" : b.hero.down ? "Wrecked! Back in a moment…" : "";
    if (this.noteText) {
      if (this.noteText.text !== note) this.noteText.setText(note);
      this.noteText.setVisible(!!note && !this.popup && !this.picker);
    }
    if ((b.state === "won" || b.state === "lost") && !this.endShown) {
      this.endShown = true;
      const v = this.bs.versus!;
      platform.event("versus_end", { mode: v.setup.mode, online: v.online, won: b.state === "won", draw: b.winner === "draw", time: Math.round(b.time) });
      this.time.delayedCall(900, () => {
        if (this.picker) {
          this.picker.destroy();
          this.picker = null;
        }
        if (this.popup) this.closePopup();
        this.buildPopup("vsend");
      });
    }
  }

  private readControls(): void {
    const t = this.bs.touch;
    t.left = t.right = t.fire = t.aimUp = t.aimDown = false;
    this.pressed.clear();
    if (this.popup || this.picker) {
      this.lastBoosterDown = false;
      return;
    }
    let boosterDown = false;
    for (const p of this.input.manager.pointers) {
      if (!p || !p.isDown) continue;
      for (const c of this.controls) {
        if (Math.hypot(p.x - c.x, p.y - c.y) < c.r * 1.25) {
          this.pressed.add(c.kind);
          if (c.kind === "left") t.left = true;
          if (c.kind === "right") t.right = true;
          if (c.kind === "fire") t.fire = true;
          if (c.kind === "aimUp") t.aimUp = true;
          if (c.kind === "aimDown") t.aimDown = true;
          if (c.kind === "booster") boosterDown = true;
        }
      }
    }
    if (boosterDown && !this.lastBoosterDown) this.bs.booster();
    this.lastBoosterDown = boosterDown;
  }

  private drawHud(): void {
    const b = this.bs.battle;
    const sc = this.sc;
    const p = b.player;
    const hpR = Math.max(0, Math.min(1, p.hp / p.maxHp));
    const hf = size("ui/health_fill");
    this.hpFill.setTexture(hpR > 0.35 ? "ui/health_fill" : "ui/health_fill_red").setCrop(0, 0, hf.w * hpR, hf.h);
    this.hpText.setText(`${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`);
    const xf = size("ui/xp_fill");
    this.xpFill.setCrop(0, 0, xf.w * Math.min(1, b.xp / b.xpNeed), xf.h);
    this.lvText.setText("" + b.runLevel);
    if (b.mode === "duel") {
      const mine = b.score[b.hero.team];
      const theirs = b.score[b.hero.team === "player" ? "enemy" : "player"];
      const t = Math.ceil(b.timeLeft);
      this.leftText.setText(`You ${mine} – ${theirs} Them   ·   ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}   ·   first to ${b.duelTarget}`);
    } else this.leftText.setText(`Enemies left: ${b.enemiesLeft}`);
    // boss bar
    const boss = b.boss;
    const showBoss = !!boss && (boss.awake || !!b.level.boss);
    this.bossFrame.setVisible(showBoss);
    this.bossFill.setVisible(showBoss);
    this.bossSkull.setVisible(showBoss);
    this.bossText.setVisible(showBoss);
    if (boss && showBoss) {
      this.bossFill.setCrop(0, 0, hf.w * Math.max(0, boss.tank.hp / boss.tank.maxHp), hf.h);
      this.bossText.setText(boss.def.name);
    }
    if (b.taken.length !== this.abilityRow.getData("n")) {
      this.abilityRow.setData("n", b.taken.length);
      this.renderAbilities();
    }
    // control states: pressed scale, reload ring, booster cooldown ring
    const reload = 1 - p.reloadLeft / p.spec.reload;
    const cd = 1 - b.boosterLeft / b.boosterCooldown;
    const cg = this.ctrlG;
    cg.clear();
    for (const c of this.controls) {
      const im = this.ctrlImgs[c.kind];
      const on = this.pressed.has(c.kind);
      im.setAlpha(on ? 1 : 0.88);
      if (c.kind === "fire") {
        this.arc(cg, c.x, c.y, c.r + 6 * sc, reload, reload >= 1 ? 0x7dff8a : 0xffc93a, 7 * sc);
        this.ctrlImgs.fireIcon.setAlpha(reload >= 1 ? 1 : 0.5);
      }
      if (c.kind === "booster") {
        this.arc(cg, c.x, c.y, c.r + 5 * sc, cd, cd >= 1 ? 0x7dff8a : 0xffffff, 6 * sc);
        im.setTint(cd >= 1 ? 0xffffff : 0x8a8f99);
        this.ctrlImgs.boosterIcon.setAlpha(cd >= 1 ? 1 : 0.55);
      }
    }
  }

  private arc(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, k: number, color: number, w: number): void {
    g.lineStyle(w, 0x000000, 0.35).beginPath().arc(x, y, r, 0, Math.PI * 2).strokePath();
    if (k <= 0) return;
    g.lineStyle(w, color, 1).beginPath().arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k)).strokePath();
  }

  // ───────────────────────────── cards

  private showPicker(): void {
    const b = this.bs.battle;
    if (!b.offer) return;
    this.autoTimer = 0;
    const first = b.taken.length === 0;
    this.picker = new CardPicker(this, b.offer, {
      title: first ? "Choose an upgrade" : `Level up! Choose an upgrade`,
      font: FONT,
      badge: (c) => {
        const n = b.stacks[c.id] ?? 0;
        return n > 0 ? `Lv ${n + 1}` : null;
      },
      sound: (w) => sfx.play(w === "pick" ? "pick" : "cards"),
      drawCard: (sc2, c, card, w, h) => drawArtCard(sc2, c, card, w, h, (b.stacks[card.id] ?? 0) > 0 ? `Lv ${(b.stacks[card.id] ?? 0) + 1}` : null),
      onPick: (i) => {
        this.picker = null;
        b.choose(i);
      },
    });
  }

  // ───────────────────────────── events from the battle

  onEvent(e: BattleEvent): void {
    if (e.t === "levelup") this.toast(`Level ${e.runLevel}!`);
  }

  /** Big centred banner (boss defeated). */
  banner(msg: string): void {
    const t = text(this, this.scale.width / 2, this.scale.height * 0.36, msg, { size: Math.round(56 * this.sc), color: "#ffd84a" });
    popIn(this, t);
    sfx.play("levelup");
    this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 500, onComplete: () => t.destroy() });
  }

  toast(msg: string): void {
    const t = text(this, this.scale.width / 2, this.scale.height * 0.3, msg, { size: Math.round(40 * this.sc), color: "#ffe066" });
    popIn(this, t);
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, delay: 700, duration: 500, onComplete: () => t.destroy() });
  }

  // ───────────────────────────── pause

  private togglePause(): void {
    if (this.popup?.kind === "pause" || this.popup?.kind === "vsmenu") this.closePopup();
    else this.openPause();
  }

  private openPause(): void {
    const b = this.bs.battle;
    if (this.popup || b.state === "won" || b.state === "lost") return;
    // in a room the fight goes on: a menu, not a pause (and it may open over a card offer)
    if (this.bs.live) {
      if (this.picker) return;
      this.buildPopup("vsmenu");
      return;
    }
    if (this.picker) return;
    this.buildPopup("pause");
  }

  /** DareHop asked to pause (tab hidden / dialog). */
  platformPause(): void {
    if (this.bs.live) return;
    if (!this.popup && !this.picker && this.bs.battle.state === "play") {
      this.pausedByPlatform = true;
      this.buildPopup("pause", false); // drawn at once: DareHop's pause stops the tweens
    }
  }
  platformResume(): void {
    if (this.pausedByPlatform && this.popup?.kind === "pause") this.closePopup();
    this.pausedByPlatform = false;
  }

  // ───────────────────────────── level end

  private finishLevel(): void {
    const bs = this.bs;
    const b = bs.battle;
    const n = bs.levelN;
    if (b.state === "won") {
      const coins = store.recordWin(n, b.stars);
      this.winInfo = { coins, stars: b.stars };
      void store.save();
      platform.event("level_win", { level: n, stars: b.stars, time: Math.round(b.time), picks: b.taken, revives: b.revivesUsed });
      this.time.delayedCall(700, () => this.buildPopup("win"));
    } else {
      store.recordFail(n);
      void store.save();
      platform.event("level_lose", { level: n, time: Math.round(b.time), kills: b.kills });
      this.time.delayedCall(500, () => this.buildPopup("lose"));
    }
  }

  private autoPopup(dt: number): void {
    this.autoTimer += dt;
    if (this.autoTimer < 2.2) return;
    this.autoTimer = 0;
    const k = this.popup!.kind;
    const b = this.bs.battle;
    if (k === "revive") {
      if (this.offer().price === 0) this.doRevive();
      else this.giveUp();
    } else if (k === "win") {
      if (this.bs.levelN < LEVEL_COUNT) this.bs.restartLevel(this.bs.levelN + 1);
    } else if (k === "lose") this.bs.restartLevel();
  }

  /** The next repair: its Coin price, and whether a watched ad can pay for it. */
  private offer(): { price: number; ad: boolean } {
    return reviveOffer(this.bs.battle.revivesUsed - this.adRepairs, this.adRepairs, adsOn());
  }

  /** "Watch ad · Repair": only for an ad watched to the end, once per level. */
  private async adRevive(): Promise<void> {
    const b = this.bs.battle;
    if (b.state !== "down" || !this.offer().ad) return;
    const r = await rewardedAd(this, "repair");
    if (!r) return;
    platform.event("ad_reward", { placement: "repair", level: this.bs.levelN, status: r.status });
    // the level this ad was for must still be waiting for its repair
    if (this.bs.battle !== b || b.state !== "down") return;
    if (!r.rewarded) {
      this.reviveNote = r.shown ? "The ad was closed early, so no repair." : "No ad right now. Try again in a moment.";
      this.redrawPopup();
      return;
    }
    this.adRepairs++;
    this.reviveNote = "";
    this.closePopup();
    b.revive();
  }

  /**
   * Next or Retry on a result: a natural pause, so DareHop may play a break ad first (it paces them). Stars, Coins and
   * the fail are already saved. Not after a very short fight; the game goes on whatever the answer is.
   */
  private async nextLevel(n: number): Promise<void> {
    const bs = this.bs;
    const b = bs.battle;
    if (adsOn() && b.time >= BREAK_AD_MIN_SECONDS) {
      const r = await runAd(this, () => platform.adBreak("level_end"));
      if (!r) return;
      if (r.shown) platform.event("ad_break", { placement: "level_end", level: bs.levelN, status: r.status });
      if (bs.battle !== b) return;
    }
    bs.restartLevel(n);
  }

  private doRevive(): void {
    const b = this.bs.battle;
    const { price } = this.offer();
    if (price > 0 && !store.spend(price)) return;
    if (price > 0) void store.save();
    platform.event("revive", { level: this.bs.levelN, price });
    this.closePopup();
    b.revive();
  }

  private giveUp(): void {
    this.closePopup();
    this.bs.battle.giveUp();
  }

  // ───────────────────────────── popups

  private closePopup(): void {
    if (!this.popup) return;
    this.popup.root.destroy(true);
    this.popup.dim.destroy();
    const k = this.popup.kind;
    this.popup = null;
    if (k === "pause") this.bs.userPaused = false;
    const back = this.popupStack.pop();
    if (back) this.buildPopup(back, false);
  }

  /** Opens a popup on top of the current one (coins over revive, leave over pause). */
  private stackPopup(kind: PopupKind): void {
    if (this.popup) {
      this.popupStack.push(this.popup.kind);
      this.popup.root.destroy(true);
      this.popup.dim.destroy();
      this.popup = null;
    }
    this.buildPopup(kind);
  }

  private buildPopup(kind: PopupKind, animate = true): void {
    const sc = this.sc;
    const W = this.scale.width;
    const H = this.scale.height;
    const pw = Math.min(520, (W / sc) * 0.92);
    const b = this.bs.battle;
    const n = this.bs.levelN;
    const d = dim(this, kind === "pause" ? 0.5 : 0.6);
    let root: Phaser.GameObjects.Container;
    if (kind === "pause") this.bs.userPaused = true;
    const coinLine = (y: number) => text(this, 0, y, `${store.coins} coins`, { size: 22, color: "#ffc93a" });

    switch (kind) {
      case "pause": {
        root = panel(this, pw, 440, "Paused");
        root.add(button(this, 0, -80, { w: 280, label: "Resume", icon: "▶" }, () => this.closePopup()));
        root.add(button(this, 0, 8, { w: 280, label: "Restart", icon: "↻", color: C.orange, dark: C.orangeD }, () => this.bs.restartLevel()));
        root.add(button(this, 0, 96, { w: 280, label: "Map", icon: "⌂", color: C.blue, dark: C.blueD }, () => this.stackPopup("leave")));
        const snd = button(this, 0, 172, { w: 200, h: 56, label: isMuted() ? "Sound off" : "Sound on", color: C.grey, dark: C.greyD, size: 22 }, () => {
          toggleMute();
          snd.setLabel(isMuted() ? "Sound off" : "Sound on");
          this.muteBtn.setLabel(this.muteKey());
        });
        root.add(snd);
        break;
      }
      case "vsmenu": {
        root = panel(this, pw, 380, "Menu");
        root.add(text(this, 0, -92, "The battle goes on while this is open.", { size: 20, color: "#5d6475", stroke: 0, wrap: pw - 60 }));
        root.add(button(this, 0, -30, { w: 280, label: "Back to battle", icon: "▶" }, () => this.closePopup()));
        root.add(button(this, 0, 58, { w: 280, label: "Leave room", color: C.red, dark: C.redD }, () => this.bs.toOnline(true)));
        const snd2 = button(this, 0, 136, { w: 200, h: 56, label: isMuted() ? "Sound off" : "Sound on", color: C.grey, dark: C.greyD, size: 22 }, () => {
          toggleMute();
          snd2.setLabel(isMuted() ? "Sound off" : "Sound on");
          this.muteBtn.setLabel(this.muteKey());
        });
        root.add(snd2);
        break;
      }
      case "vsend": {
        const v = this.bs.versus!;
        const duel = v.setup.mode === "duel";
        const won = b.state === "won";
        const draw = b.winner === "draw";
        const title = duel ? (draw ? "Draw!" : won ? "Victory!" : "Defeated") : won ? "Level clear!" : "Team wrecked";
        root = panel(this, pw, 360, title, draw ? C.orange : won ? C.green : C.red);
        const mine = b.score[b.hero.team];
        const theirs = b.score[b.hero.team === "player" ? "enemy" : "player"];
        root.add(text(this, 0, -58, duel ? `You ${mine} – ${theirs} Them` : won ? `Level ${b.level.n} · ${b.level.name}` : `Enemies left: ${b.enemiesLeft}`, { size: 30, color: C.inkS, stroke: 0 }));
        if (v.online) {
          root.add(text(this, 0, -14, "The host starts the next battle from the room.", { size: 19, color: "#5d6475", stroke: 0, wrap: pw - 60 }));
          root.add(button(this, 90, 70, { w: 230, label: "Back to room", icon: "▶" }, () => this.bs.toOnline()));
          root.add(button(this, -130, 70, { w: 150, label: "Leave", color: C.red, dark: C.redD }, () => this.bs.toOnline(true)));
        } else {
          root.add(text(this, 0, -14, "Practice against computer tanks.", { size: 19, color: "#5d6475", stroke: 0, wrap: pw - 60 }));
          root.add(button(this, 90, 70, { w: 220, label: "Again", icon: "↻" }, () => this.bs.restartVersus()));
          root.add(button(this, -130, 70, { w: 150, label: "Back", color: C.blue, dark: C.blueD }, () => this.bs.toOnline()));
        }
        break;
      }
      case "leave": {
        root = panel(this, pw, 320, "Leave level?", C.orange);
        root.add(text(this, 0, -40, "This level's upgrades will be lost.", { size: 24, color: C.inkS, stroke: 0, wrap: pw - 60 }));
        root.add(button(this, -120, 70, { w: 200, label: "Leave", color: C.red, dark: C.redD }, () => this.bs.toMap()));
        root.add(button(this, 120, 70, { w: 200, label: "Stay" }, () => this.closePopup()));
        break;
      }
      case "revive": {
        const { price, ad } = this.offer();
        root = panel(this, pw, 420, "Wrecked!", C.red);
        root.add(text(this, 0, -96, "Repair and keep going?", { size: 28, color: C.inkS, stroke: 0 }));
        if (ad) {
          // The ad repair is given only by an ad: no Coin price next to it (owner's rule, 2026-12-19).
          root.add(text(this, 0, -58, this.reviveNote || "Watch an ad to repair", { size: 20, color: "#5d6475", stroke: 0 }));
          const wait = adWait.label();
          const ab = button(this, 0, 16, { w: 300, h: 80, label: wait ?? "Watch ad · Repair", icon: wait ? undefined : "▶", color: C.orange, size: 26, disabled: !!wait }, () => void this.adRevive());
          root.add(ab);
          if (wait) {
            // "Next ad in m:ss" counts down, then the button plays the ad
            const timer = this.time.addEvent({ delay: 500, loop: true, callback: () => (adWait.ready ? this.redrawPopup() : ab.setLabel(adWait.label()!)) });
            root.once("destroy", () => timer.remove());
          }
          root.add(button(this, 0, 140, { w: 200, h: 56, label: "Give up", color: C.grey, dark: C.greyD, size: 22 }, () => this.giveUp()));
          break;
        }
        const can = store.coins >= price;
        const shop = !can && coinsOffered();
        root.add(text(this, 0, -58, this.reviveNote ? this.reviveNote : price === 0 ? "First repair in each level is free" : "Repair price doubles each time", { size: 20, color: "#5d6475", stroke: 0 }));
        const rb = button(this, 0, 16, { w: 300, h: 80, label: price === 0 ? "Repair · Free" : `Repair · ${price}`, icon: price === 0 ? "icons/repair_kit" : "ui/coin", color: C.green, disabled: !can }, () => this.doRevive());
        root.add(rb);
        if (price > 0) root.add(coinLine(70).setStroke(C.inkS, 4));
        if (shop) root.add(button(this, 0, 120, { w: 240, h: 60, label: "Get Coins", color: C.gold, dark: C.orangeD, size: 24 }, () => this.stackPopup("coins")));
        root.add(button(this, 0, shop ? 178 : 140, { w: 200, h: 56, label: "Give up", color: C.grey, dark: C.greyD, size: 22 }, () => this.giveUp()));
        break;
      }
      case "win": {
        const info = this.winInfo ?? { coins: 0, stars: b.stars };
        const last = n >= LEVEL_COUNT;
        const worldEnd = isWorldEnd(n);
        root = panel(this, pw, 440, last ? "All worlds cleared!" : worldEnd ? `${worldOf(n).name} cleared!` : "Level clear!", C.green);
        for (let i = 0; i < 3; i++) root.add(starImg(this, (i - 1) * 96, -86 + (i === 1 ? -14 : 0), i === 1 ? 46 : 40, false));
        for (let i = 0; i < info.stars; i++) {
          const st = starImg(this, (i - 1) * 96, -86 + (i === 1 ? -14 : 0), i === 1 ? 46 : 40, true);
          root.add(st);
          const k = st.scaleX;
          st.setScale(0);
          this.tweens.add({ targets: st, scaleX: k, scaleY: k, duration: 260, delay: 250 + i * 260, ease: "Back.Out", onStart: () => sfx.play("coin") });
        }
        root.add(this.add.image(-74, -8, "ui/coin").setDisplaySize(38, 39));
        root.add(text(this, 14, -10, `+${info.coins}`, { size: 36, color: "#ffc93a" }));
        const nextWorld = WORLDS[worldOf(n).n] ?? null;
        const line = last ? "You beat Tumble Tanks! Replay levels for 3 stars." : worldEnd && nextWorld ? `Next: World ${nextWorld.n} · ${nextWorld.name}` : `Level ${n} · ${LEVELS[n - 1].name}`;
        root.add(text(this, 0, 32, line, { size: 22, color: C.inkS, stroke: 0, wrap: pw - 60 }));
        if (last) {
          root.add(button(this, 0, 120, { w: 260, label: "Map", icon: "⌂", color: C.blue, dark: C.blueD }, () => this.bs.toMap()));
        } else {
          root.add(button(this, 90, 120, { w: 220, label: "Next", icon: "▶" }, () => void this.nextLevel(n + 1)));
          root.add(button(this, -130, 120, { w: 150, label: "Map", color: C.blue, dark: C.blueD }, () => this.bs.toMap()));
        }
        break;
      }
      case "lose": {
        const canSkip = store.canSkip(n) && !SW.active;
        root = panel(this, pw, canSkip ? 420 : 300, "Level failed", C.red);
        const by = canSkip ? 0 : 50;
        root.add(text(this, 0, canSkip ? -86 : -40, `Enemies left: ${b.enemiesLeft}`, { size: 26, color: C.inkS, stroke: 0 }));
        root.add(button(this, 90, by, { w: 220, label: "Retry", icon: "↻" }, () => void this.nextLevel(n)));
        root.add(button(this, -130, by, { w: 150, label: "Map", color: C.blue, dark: C.blueD }, () => this.bs.toMap()));
        if (canSkip) {
          root.add(text(this, 0, 90, "Stuck? You can skip this level for free.", { size: 20, color: "#5d6475", stroke: 0 }));
          root.add(
            button(this, 0, 140, { w: 240, h: 60, label: "Skip level", color: C.orange, dark: C.orangeD, size: 24 }, () => {
              store.skip(n);
              void store.save();
              platform.event("level_skip", { level: n });
              this.bs.restartLevel(n + 1);
            }),
          );
        }
        break;
      }
      case "coins": {
        const ad = adsOn();
        const off = ad ? 50 : 0; // the Coin ad stands above the packages
        root = panel(this, pw, 460 + off * 2, "Get Coins", C.gold);
        const balance = coinLine(-110 - off).setStroke(C.inkS, 4);
        root.add(balance);
        if (ad) addWatchCoins(this, root, -108, () => balance.setText(`${store.coins} coins`));
        root.add(iconButton(this, pw / 2 - 20, -200 - off, "ui/close_badge", () => this.closePopup(), 26));
        if (loginOn()) {
          addLogin(this, root, ad ? -30 : -60, pw - 70, () => this.closePopup());
          break;
        }
        const status = text(this, 0, 170 + off, "Loading…", { size: 20, color: C.inkS, stroke: 0 });
        root.add(status);
        void platform.getPackages().then((pk) => {
          if (!root.active) return;
          status.setText(pk.length ? "" : "Coin packs are not available right now.");
          pk.slice(0, 4).forEach((p, i) => {
            root.add(
              button(this, 0, -50 + off + i * 66, { w: 340, h: 56, label: `${p.title} · ${p.coins}`, icon: "ui/coin", color: C.gold, dark: C.orangeD, size: 20 }, async () => {
                const total = await platform.buyPackage(p.id);
                if (total !== null) {
                  store.setServerBalance(total);
                  sfx.play("coin");
                  platform.event("coins_bought", { id: p.id });
                  this.closePopup();
                }
              }),
            );
          });
        });
        break;
      }
    }
    root!.setScale(sc);
    root!.setPosition(W / 2, H / 2);
    if (animate) popIn(this, root!, sc);
    this.popup = { kind, root: root!, dim: d };
    this.autoTimer = 0;
  }
}

/** A small keyboard key picture with a label. */
function keyCap(s: Phaser.Scene, x: number, y: number, label: string, sc: number): Phaser.GameObjects.Container {
  const c = s.add.container(x, y).setDepth(4);
  const w = Math.max(34, label.length * 13 + 18) * sc;
  const h = 32 * sc;
  const g = s.add.graphics();
  g.fillStyle(0x1a2240, 1).fillRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 7, 8 * sc);
  g.fillStyle(0xc9cedb, 1).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, 7 * sc);
  g.fillStyle(0xf4f6fb, 1).fillRoundedRect(-w / 2, -h / 2, w, h - 2, 7 * sc);
  c.add(g);
  const arrow = label === "←" || label === "→";
  c.add(
    s.add
      .text(0, arrow ? -3 * sc : -1, label, { fontFamily: arrow ? "Arial, sans-serif" : FONT, fontSize: `${Math.round((arrow ? 24 : 17) * sc)}px`, fontStyle: arrow ? "bold" : "800", color: "#1a2240" })
      .setOrigin(0.5),
  );
  return c;
}
