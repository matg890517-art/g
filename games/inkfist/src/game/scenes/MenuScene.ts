import Phaser from "phaser";
import { STAGES, TALENTS, talentCost } from "../../core/data";
import { POSE, idlePose, joints, type Pose } from "../../core/pose";
import { COL } from "../draw";
import { button, coinIcon, dimmer, isTouch, panel, txt, type Button } from "../ui";
import { platform } from "../platform";
import { SW } from "../switches";
import { sfx } from "../audio";
import { fillShop } from "./HudScene";
import { art } from "../art";

export function stageUnlocked(n: number): boolean {
  if (n <= 1 || SW.unlock) return true;
  const s = platform.save;
  return s.cleared.includes(n - 1) || s.skipped.includes(n - 1) || s.best >= n - 1;
}

export class MenuScene extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Graphics;
  private popup: Phaser.GameObjects.Container | null = null;
  private muteBtn!: Button;
  private t0 = 0;

  constructor() {
    super("menu");
  }

  create() {
    this.cameras.main.setBackgroundColor(COL.paper);
    this.build();
    this.scale.on("resize", this.rebuild, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.rebuild, this));
    this.input.on("pointerdown", () => sfx.unlock());
    const onMute = () => this.applyMute();
    platform.onMute.push(onMute);
    this.events.once("shutdown", () => (platform.onMute = platform.onMute.filter((f) => f !== onMute)));
  }

  private rebuild() {
    this.children.removeAll(true);
    this.popup = null;
    this.build();
  }

  private build() {
    const W = this.scale.width, H = this.scale.height;
    const portrait = H > W;
    const sc = Math.max(0.7, Math.min(1.3, Math.min(W, H) / 560));
    const GY = H * (portrait ? 0.84 : 0.8);
    // ink-wash hills
    const painted = this.textures.exists("bamboo-far") && !SW.flat;
    if (painted) {
      // painted sky, cover-fit above the ground line
      const sky = this.add.image(W / 2, GY + 0.05 * GY, "bamboo-far").setOrigin(0.5, 1);
      const k = Math.max(W / 2048, (GY * 1.05) / 683);
      sky.setScale(k);
    }
    const bg = this.add.graphics();
    bg.fillStyle(0xd9d8c4, 1);
    if (!painted) for (let i = 0; i < 6; i++) bg.fillTriangle(W * (i / 5) - 220, GY, W * (i / 5) + 220, GY, W * (i / 5), H * (0.3 + 0.08 * Math.sin(i * 2.1)));
    bg.fillStyle(0x3b3029, 1);
    bg.fillRect(0, GY, W, H);
    bg.lineStyle(5, COL.ink, 1);
    bg.lineBetween(0, GY, W, GY);
    if (!painted) { bg.fillStyle(COL.red, 0.85); bg.fillCircle(W * 0.82, H * 0.2, 46 * sc); }

    // title
    const title = txt(this, W / 2, portrait ? H * 0.1 : H * 0.13, "INKFIST", 78 * sc, "#1d1b22", "800").setOrigin(0.5);
    title.setStroke("#efe6d2", 8);
    const ul = this.add.graphics();
    ul.fillStyle(COL.red, 1);
    ul.fillRoundedRect(W / 2 - 150 * sc, title.y + 36 * sc, 300 * sc, 10 * sc, 5);
    txt(this, W / 2, title.y + 64 * sc, "a paper-and-ink stickman brawl", 20 * sc, "#4a4550", "600").setOrigin(0.5);

    // hero standing on the ground
    this.hero = this.add.graphics();
    this.t0 = 0;

    // stage cards: portrait = one list fitted above the ground; landscape = rows of 4
    const n = STAGES.length;
    const perRow = portrait ? 1 : Math.min(n, 4);
    const rows = Math.ceil(n / perRow);
    const gap = 12 * sc;
    const top = portrait ? H * 0.24 : H * 0.36 - 46 * sc;
    const cw = portrait ? Math.min(W - 60, 380) : Math.min(200 * sc, (W - 80) / perRow - 16);
    const ch = portrait ? Math.min(66 * sc, (GY - 24 * sc - top) / n - gap) : rows > 1 ? 92 * sc : 130 * sc;
    STAGES.forEach((st, i) => {
      const num = i + 1;
      const open = stageUnlocked(num);
      const cleared = platform.save.cleared.includes(num);
      const row = Math.floor(i / perRow), col = i % perRow;
      const inRow = Math.min(perRow, n - row * perRow);
      const x = portrait ? W / 2 : W / 2 + (col - (inRow - 1) / 2) * (cw + 16);
      const y = top + ch / 2 + row * (ch + gap);
      const label = portrait ? `${num}. ${st.name}${st.boss ? "  ☠" : ""}` : `${num}\n${st.name}${st.boss ? "\n☠ boss" : ""}`;
      const size = (portrait ? Math.min(24, ch * 0.42 / sc) : rows > 1 ? 19 : 22) * sc;
      const b = button(this, x, y, cw, ch, label, () => this.startStage(i), { size, fill: cleared ? 0xdfeccf : open ? COL.paper : 0xcfc6b2 });
      if (!open) b.setEnabled(false);
      if (cleared) b.add(txt(this, cw / 2 - 12, -ch / 2 + 8, "✓", 20 * sc, "#3c7a46", "800").setOrigin(1, 0));
      else if (platform.save.skipped.includes(num)) b.add(txt(this, cw / 2 - 12, -ch / 2 + 8, "skipped", 12 * sc, "#8a8a8a", "700").setOrigin(1, 0));
    });
    const listBottom = top + rows * (ch + gap) - gap;

    // bottom bar: coins, coin shop, Dojo (talents), sound
    const by = H - 44 * sc;
    if (art.pickups) this.add.image(30 * sc, by, "coin").setDisplaySize(30 * sc, 30 * sc);
    else coinIcon(this, 30 * sc, by, 13 * sc);
    txt(this, 50 * sc, by, String(platform.coins()), 26 * sc, "#efe6d2", "800").setOrigin(0, 0.5);
    if (platform.economy) button(this, 200 * sc, by, 150 * sc, 50 * sc, "Get Coins", () => this.openShop(), { size: 20 * sc });
    this.muteBtn = button(this, W - 40 * sc, by, 56 * sc, 50 * sc, "♪", () => { platform.save.muted = !platform.save.muted; platform.persist(); this.applyMute(); }, { size: 24 * sc });
    const dw = 130 * sc;
    const canTrain = TALENTS.some((t) => { const c = talentCost(t.id, platform.save.talents[t.id] ?? 0); return c !== null && c <= platform.coins(); });
    button(this, W - 40 * sc - 28 * sc - 16 * sc - dw / 2, by, dw, 50 * sc, canTrain ? "Dojo ●" : "Dojo", () => this.openDojo(), { size: 21 * sc, fill: canTrain ? 0xfde7a8 : COL.paper });
    this.applyMute();
    const help = isTouch()
      ? "Stick: move · ⤒ jump · ✊ attack · ✋ lift / throw"
      : "A D move · W jump · click or J attack · S + attack sweep · E lift / throw";
    const helpY = listBottom + 26 * sc;
    if (helpY < GY - 12 * sc) txt(this, W / 2, helpY, help, 17 * sc, "#1d1b22", "600").setOrigin(0.5).setWordWrapWidth(W - 40);
    if (!platform.live) {
      const on = [SW.unlock && "unlock", SW.autoplay && "autoplay", SW.god && "god", SW.speed > 1 && `×${SW.speed}`, SW.seed !== null && `seed ${SW.seed}`, SW.flat && "flat"].filter(Boolean).join(" · ");
      button(this, 58 * sc, 34 * sc, 96 * sc, 44 * sc, "Test", () => this.openTest(), { size: 18 * sc, fill: 0xf6d6cf });
      if (on) txt(this, 114 * sc, 34 * sc, on, 14 * sc, "#d6402f", "800").setOrigin(0, 0.5);
    }
  }

  private applyMute() {
    sfx.muted = platform.hostMuted || platform.save.muted;
    this.muteBtn?.label.setText(sfx.muted ? "×" : "♪");
  }

  private openShop() {
    const W = this.scale.width, H = this.scale.height;
    const sc = Math.max(0.7, Math.min(1.3, Math.min(W, H) / 560));
    const c = this.add.container(0, 0).setDepth(100);
    this.popup = c;
    c.add(dimmer(this, W, H));
    const pw = Math.min(W - 30, 480 * sc), ph = 440 * sc;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, H / 2 - ph / 2 + 46 * sc, "Coins", 36 * sc, "#1d1b22", "800").setOrigin(0.5));
    const info = txt(this, W / 2, H / 2 - ph / 2 + 92 * sc, "Loading…", 18 * sc, "#4a4550", "600").setOrigin(0.5).setWordWrapWidth(pw - 50);
    c.add(info);
    c.add(button(this, W / 2, H / 2 + ph / 2 - 44 * sc, 200 * sc, 50 * sc, "Back", () => this.rebuild()));
    fillShop(this, c, info, W / 2, H / 2 - ph / 2 + 140 * sc, pw, sc, () => {});
  }

  /** The Dojo: Coins buy permanent talents (health, power, kit healing, block); they apply from the next run. */
  private openDojo() {
    const W = this.scale.width, H = this.scale.height;
    const sc = Math.max(0.7, Math.min(1.3, Math.min(W, H) / 560));
    const c = this.add.container(0, 0).setDepth(100);
    this.popup = c;
    c.add(dimmer(this, W, H));
    const pw = Math.min(W - 24, 560 * sc), ph = Math.min(H - 20, 480 * sc);
    const L = W / 2 - pw / 2, T = H / 2 - ph / 2;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, T + 34 * sc, "Dojo", 34 * sc, "#1d1b22", "800").setOrigin(0.5));
    const coins = platform.coins();
    const sub = SW.unlock ? "?unlock is on: every talent counts as maxed in runs (save unchanged)" : `You have ${coins} Coins · talents last forever and apply from your next run`;
    c.add(txt(this, W / 2, T + 68 * sc, sub, 15 * sc, SW.unlock ? "#d6402f" : "#4a4550", "600").setOrigin(0.5).setWordWrapWidth(pw - 40));
    const rowTop = T + 96 * sc, rowH = (ph - 96 * sc - 76 * sc) / TALENTS.length;
    TALENTS.forEach((t, i) => {
      const lv = platform.save.talents[t.id] ?? 0;
      const max = t.costs.length;
      const cost = talentCost(t.id, lv);
      const y = rowTop + rowH * (i + 0.5);
      const ix = L + 40 * sc, is = Math.min(50 * sc, rowH * 0.8);
      if (this.textures.exists(t.icon)) c.add(this.add.image(ix, y, t.icon).setDisplaySize(is, is));
      else { const g = this.add.graphics(); g.fillStyle(COL.red, 1); g.fillCircle(ix, y, is / 2); c.add(g); }
      const tx = ix + is / 2 + 14 * sc;
      c.add(txt(this, tx, y - 11 * sc, `${t.name}`, 21 * sc, "#1d1b22", "800").setOrigin(0, 0.5));
      const now = Math.round(lv * t.value * 1000) / 10;
      const bx = L + pw - 72 * sc, bw = 110 * sc, bh = Math.min(46 * sc, rowH * 0.62);
      const info = txt(this, tx, y + 13 * sc, `${t.text} a level · now +${now}%`, 14 * sc, "#4a4550", "600").setOrigin(0, 0.5);
      info.setWordWrapWidth(bx - bw / 2 - 10 * sc - tx).setAlign("left");
      c.add(info);
      // level pips above the buy button
      const pip = 9 * sc, step = pip + 3 * sc;
      const pg = this.add.graphics();
      for (let k = 0; k < max; k++) {
        pg.fillStyle(k < lv ? COL.red : 0xd8cfbb, 1);
        pg.fillRoundedRect(bx - (max * step - 3 * sc) / 2 + k * step, y - bh / 2 - pip - 4 * sc, pip, pip, 2);
      }
      c.add(pg);
      const label = cost === null ? "Max" : `${cost} Coins`;
      const b = button(this, bx, y + 4 * sc, bw, bh, label, () => {
        if (platform.buyTalent(t.id)) { sfx.coin(); this.rebuild(); this.openDojo(); }
      }, { size: 19 * sc, fill: cost !== null && cost <= coins ? 0xfde7a8 : COL.paper });
      if (cost === null || cost > coins) b.setEnabled(false);
      c.add(b);
    });
    c.add(button(this, W / 2, T + ph - 40 * sc, 180 * sc, 48 * sc, "Back", () => this.rebuild(), { size: 20 * sc }));
  }

  /** Test tools for the playable test link (same as the URL switches; hidden for real DareHop players). */
  private openTest() {
    const W = this.scale.width, H = this.scale.height;
    const sc = Math.max(0.7, Math.min(1.2, Math.min(W, H) / 560));
    const c = this.add.container(0, 0).setDepth(100);
    c.add(dimmer(this, W, H));
    const pw = Math.min(W - 20, 520 * sc), ph = Math.min(H - 20, 520 * sc);
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, H / 2 - ph / 2 + 36 * sc, "Test tools", 30 * sc, "#1d1b22", "800").setOrigin(0.5));
    const bw = (pw - 60) / 2, bh = 46 * sc;
    const rows: [string, () => string][] = [
      ["unlock", () => { SW.unlock = !SW.unlock; return `Unlock all: ${SW.unlock ? "on" : "off"}`; }],
      ["autoplay", () => { SW.autoplay = !SW.autoplay; return `Autoplay: ${SW.autoplay ? "on" : "off"}`; }],
      ["god", () => { SW.god = !SW.god; return `God mode: ${SW.god ? "on" : "off"}`; }],
      ["flat", () => { SW.flat = !SW.flat; return `Flat bg: ${SW.flat ? "on" : "off"}`; }],
      ["speed", () => { SW.speed = SW.speed >= 8 ? 1 : SW.speed * 2; return `Speed: ×${SW.speed}`; }],
      ["seed", () => { SW.seed = SW.seed === null ? 1 : SW.seed >= 5 ? null : SW.seed + 1; return `Seed: ${SW.seed ?? "random"}`; }],
    ];
    const label = (k: string) => ({ unlock: `Unlock all: ${SW.unlock ? "on" : "off"}`, autoplay: `Autoplay: ${SW.autoplay ? "on" : "off"}`, god: `God mode: ${SW.god ? "on" : "off"}`, flat: `Flat bg: ${SW.flat ? "on" : "off"}`, speed: `Speed: ×${SW.speed}`, seed: `Seed: ${SW.seed ?? "random"}` } as Record<string, string>)[k];
    rows.forEach(([k, fn], i) => {
      const x = W / 2 + (i % 2 === 0 ? -1 : 1) * (bw / 2 + 8);
      const y = H / 2 - ph / 2 + 90 * sc + Math.floor(i / 2) * (bh + 10 * sc);
      const b = button(this, x, y, bw, bh, label(k), () => b.label.setText(fn()), { size: 17 * sc });
      c.add(b);
    });
    const sy = H / 2 - ph / 2 + 90 * sc + 3 * (bh + 10 * sc) + 14 * sc;
    c.add(txt(this, W / 2, sy, "Start stage", 18 * sc, "#4a4550", "700").setOrigin(0.5));
    const sw = (pw - 60) / STAGES.length - 8;
    STAGES.forEach((st, i) => {
      c.add(button(this, W / 2 + (i - (STAGES.length - 1) / 2) * (sw + 8), sy + 40 * sc, sw, bh, `${i + 1}${st.boss ? " ☠" : ""}`, () => this.startStage(i), { size: 18 * sc, fill: 0xfde7a8 }));
    });
    c.add(button(this, W / 2 - 100 * sc, H / 2 + ph / 2 - 40 * sc, 170 * sc, bh, "Reset save", async () => { await platform.resetSave(); this.rebuild(); }, { size: 17 * sc }));
    c.add(button(this, W / 2 + 100 * sc, H / 2 + ph / 2 - 40 * sc, 170 * sc, bh, "Close", () => this.rebuild(), { size: 17 * sc }));
  }

  startStage(i: number) {
    sfx.unlock();
    this.scene.start("play", { stage: i });
  }

  update(_t: number, delta: number) {
    if (!this.hero) return;
    this.t0 += delta / 1000;
    const W = this.scale.width, H = this.scale.height;
    const s = Math.max(0.7, Math.min(1.3, Math.min(W, H) / 560)) * (H > W ? 60 : 80);
    const g = this.hero;
    g.clear();
    const p: Pose = idlePose(this.t0);
    void POSE;
    const J = joints(p, 0, 0, 1, 1);
    const portrait = H > W;
    const ox = portrait ? W * 0.82 : W * 0.1, oy = H * (portrait ? 0.84 : 0.8);
    const P = (q: { x: number; y: number }) => ({ x: ox + q.x * s, y: oy - q.y * s });
    const ln = (a: { x: number; y: number }, b: { x: number; y: number }, w: number, c: number) => {
      const A = P(a), B = P(b);
      g.lineStyle(w, c, 1); g.lineBetween(A.x, A.y, B.x, B.y);
      g.fillStyle(c, 1); g.fillCircle(A.x, A.y, w / 2); g.fillCircle(B.x, B.y, w / 2);
    };
    const w = 0.12 * s, back = 0x6a6670;
    ln(J.hip, J.kneeB, w, back); ln(J.kneeB, J.footB, w, back); ln(J.neck, J.elbowB, w * 0.9, back); ln(J.elbowB, J.handB, w * 0.9, back);
    ln(J.hip, J.neck, w * 1.15, COL.ink);
    const hd = P(J.head);
    g.fillStyle(COL.ink, 1); g.fillCircle(hd.x, hd.y, 0.16 * s);
    g.fillStyle(COL.paper, 1); g.fillCircle(hd.x + 0.07 * s, hd.y - 0.03 * s, 0.028 * s);
    g.lineStyle(0.07 * s, COL.red, 1); g.lineBetween(hd.x - 0.155 * s, hd.y - 0.05 * s, hd.x + 0.155 * s, hd.y - 0.05 * s);
    const wv = Math.sin(this.t0 * 10) * 0.06 * s;
    g.lineStyle(0.05 * s, COL.red, 1);
    g.lineBetween(hd.x - 0.14 * s, hd.y - 0.05 * s, hd.x - 0.42 * s, hd.y - 0.1 * s + wv);
    g.lineBetween(hd.x - 0.14 * s, hd.y - 0.04 * s, hd.x - 0.38 * s, hd.y + 0.04 * s - wv);
    ln(J.hip, J.kneeF, w, COL.ink); ln(J.kneeF, J.footF, w, COL.ink); ln(J.neck, J.elbowF, w * 0.9, COL.ink); ln(J.elbowF, J.handF, w * 0.9, COL.ink);
    void this.popup;
  }
}
