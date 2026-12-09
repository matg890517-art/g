import Phaser from "phaser";
import { STAGES, TALENTS, talentCost, talentMax } from "../../core/data";
import { GEAR, GEAR_SLOTS, gearDef, gearTotals, itemStats, rarityOf, scrapValue, upgradeCost, type GearItem } from "../../core/gear";
import { drawGearIcon } from "../drawn";
import { idlePose, HERO_ARM_SCALE, joints, type Pose } from "../../core/pose";
import { COL, drawMenuHero } from "../draw";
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
  /** The gear piece open in the Gear screen (its save id). */
  private gearSel = 0;
  /** The piece whose Break button was tapped once (a second tap breaks it). */
  private gearBreak = 0;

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
    const dx = W - 40 * sc - 28 * sc - 16 * sc - dw / 2;
    button(this, dx, by, dw, 50 * sc, canTrain ? "Dojo ●" : "Dojo", () => this.openDojo(), { size: 21 * sc, fill: canTrain ? 0xfde7a8 : COL.paper });
    // Gear: beside the Dojo (above it on a narrow phone, where the bar is full)
    const newGear = platform.save.gear.items.length > 0 && GEAR_SLOTS.some((s) => !platform.save.gear[s] && platform.save.gear.items.some((it) => gearDef(it.id)?.slot === s));
    button(this, portrait ? dx : dx - dw - 12 * sc, portrait ? by - 58 * sc : by, dw, 50 * sc, newGear ? "Gear ●" : "Gear", () => this.openGear(), { size: 21 * sc, fill: newGear ? 0xfde7a8 : COL.paper });
    this.applyMute();
    const help = isTouch()
      ? "Stick: move · ⤒ jump · ✊ punch · 🦶 kick · ✋ lift / throw"
      : "A D move · W jump · J / click punch · K kick · S + K sweep · jump + K dive kick · E lift / throw";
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

  /** The Dojo: Coins buy permanent talents (8 of them); they apply from the next run. Two columns when the screen is wide. */
  private openDojo() {
    const W = this.scale.width, H = this.scale.height;
    const sc = Math.max(0.7, Math.min(1.3, Math.min(W, H) / 560));
    const c = this.add.container(0, 0).setDepth(100);
    this.popup = c;
    c.add(dimmer(this, W, H));
    const cols = W > H ? 2 : 1;
    const perCol = Math.ceil(TALENTS.length / cols);
    const pw = Math.min(W - 24, (cols === 2 ? 1040 : 560) * sc), ph = Math.min(H - 20, (cols === 2 ? 520 : 820) * sc);
    const L = W / 2 - pw / 2, T = H / 2 - ph / 2;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, T + 34 * sc, "Dojo", 34 * sc, "#1d1b22", "800").setOrigin(0.5));
    const coins = platform.coins();
    const sub = SW.unlock ? "?unlock is on: every talent counts as maxed in runs (save unchanged)" : `You have ${coins} Coins · talents last forever and apply from your next run`;
    c.add(txt(this, W / 2, T + 68 * sc, sub, 15 * sc, SW.unlock ? "#d6402f" : "#4a4550", "600").setOrigin(0.5).setWordWrapWidth(pw - 40));
    const rowTop = T + 96 * sc, rowH = (ph - 96 * sc - 76 * sc) / perCol;
    const colW = pw / cols;
    TALENTS.forEach((t, i) => {
      const lv = platform.save.talents[t.id] ?? 0;
      const max = t.costs.length;
      const cost = talentCost(t.id, lv);
      const col = Math.floor(i / perCol), row = i % perCol;
      const CL = L + col * colW;
      const y = rowTop + rowH * (row + 0.5);
      const ix = CL + 40 * sc, is = Math.min(50 * sc, rowH * 0.8);
      if (this.textures.exists(t.icon)) c.add(this.add.image(ix, y, t.icon).setDisplaySize(is, is));
      else { const g = this.add.graphics(); g.fillStyle(COL.red, 1); g.fillCircle(ix, y, is / 2); c.add(g); }
      const tx = ix + is / 2 + 14 * sc;
      c.add(txt(this, tx, y - 11 * sc, `${t.name}`, 21 * sc, "#1d1b22", "800").setOrigin(0, 0.5));
      const now = Math.round(lv * t.value * 10000) / 100;
      const bx = CL + colW - 72 * sc, bw = 110 * sc, bh = Math.min(46 * sc, rowH * 0.62);
      const info = txt(this, tx, y + 13 * sc, `${t.text} (a level) · now +${now}%`, 14 * sc, "#4a4550", "600").setOrigin(0, 0.5);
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

  /**
   * Gear: the two worn pieces (head, hands) on top, the bag below; tap a piece to see it,
   * then wear it, raise its level with Coins, or break it down for Coins.
   */
  private openGear() {
    const W = this.scale.width, H = this.scale.height;
    const portrait = H > W;
    const sc = Math.max(0.7, Math.min(1.3, Math.min(W, H) / 560));
    const c = this.add.container(0, 0).setDepth(100);
    this.popup = c;
    c.add(dimmer(this, W, H));
    const pw = Math.min(W - 24, 640 * sc), ph = Math.min(H - 20, (portrait ? 760 : 560) * sc);
    const L = W / 2 - pw / 2, T = H / 2 - ph / 2;
    c.add(panel(this, W / 2, H / 2, pw, ph));
    c.add(txt(this, W / 2, T + 32 * sc, "Gear", 32 * sc, "#1d1b22", "800").setOrigin(0.5));
    const g = platform.save.gear;
    const craft = 1 + (Math.min(talentMax("stuff"), platform.save.talents.stuff ?? 0)) * (TALENTS.find((t) => t.id === "stuff")?.value ?? 0);
    const tot = gearTotals(g);
    const sub = `Worn: +${Math.round(tot.hp * craft)} health · +${Math.round(tot.atk * craft * 10) / 10} damage · You have ${platform.coins()} Coins`;
    c.add(txt(this, W / 2, T + 62 * sc, sub, 15 * sc, "#4a4550", "600").setOrigin(0.5).setWordWrapWidth(pw - 30));

    const color = (it: GearItem) => Phaser.Display.Color.HexStringToColor(rarityOf(it).color).color;
    if (!g.items.some((x) => x.u === this.gearSel)) this.gearSel = g.items[0]?.u ?? 0;
    const select = (u: number) => {
      if (u !== this.gearBreak) this.gearBreak = 0;
      this.gearSel = u;
      this.rebuild();
      this.openGear();
    };

    // the two worn slots
    const sy = T + 112 * sc, sw = (pw - 48 * sc) / 2, sh = 74 * sc;
    GEAR_SLOTS.forEach((slot, i) => {
      const x = L + 16 * sc + i * (sw + 16 * sc);
      const box = this.add.graphics();
      box.fillStyle(0xf6efdf, 1); box.fillRoundedRect(x, sy - sh / 2, sw, sh, 12);
      box.lineStyle(2.5, COL.ink, 0.5); box.strokeRoundedRect(x, sy - sh / 2, sw, sh, 12);
      c.add(box);
      const it = g.items.find((x2) => x2.u === g[slot]);
      const label = slot === "head" ? "Head" : "Hands";
      if (!it) {
        c.add(txt(this, x + sw / 2, sy, `${label}: empty`, 17 * sc, "#8a8478", "700").setOrigin(0.5));
        return;
      }
      const ig = this.add.graphics();
      drawGearIcon(ig, x + 36 * sc, sy, 52 * sc, slot, color(it));
      c.add(ig);
      const s = itemStats(it);
      c.add(txt(this, x + 70 * sc, sy - 12 * sc, `${gearDef(it.id)?.name} · Lv ${it.lv}`, 16 * sc, rarityOf(it).color, "800").setOrigin(0, 0.5));
      c.add(txt(this, x + 70 * sc, sy + 12 * sc, `+${s.hp} health  +${s.atk} damage`, 14 * sc, "#4a4550", "600").setOrigin(0, 0.5));
      const hit = this.add.zone(x + sw / 2, sy, sw, sh).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => select(it.u));
      c.add(hit);
    });

    // the bag
    const detailH = 150 * sc;
    const gy0 = sy + sh / 2 + 16 * sc, gy1 = T + ph - detailH - 10 * sc;
    const ts = 56 * sc, gap = 8 * sc;
    const cols = Math.max(1, Math.floor((pw - 32 * sc + gap) / (ts + gap)));
    const rows = Math.max(1, Math.floor((gy1 - gy0 + gap) / (ts + gap)));
    const gx0 = W / 2 - (cols * (ts + gap) - gap) / 2;
    if (g.items.length === 0) {
      c.add(txt(this, W / 2, (gy0 + gy1) / 2, "No gear yet. Every first clear of a stage gives a piece;\nreplays and the Warlord can give more.", 17 * sc, "#4a4550", "600").setOrigin(0.5).setWordWrapWidth(pw - 40));
    }
    const shown = g.items.slice(0, cols * rows);
    shown.forEach((it, i) => {
      const x = gx0 + (i % cols) * (ts + gap) + ts / 2, y = gy0 + Math.floor(i / cols) * (ts + gap) + ts / 2;
      const ig = this.add.graphics();
      if (it.u === this.gearSel) { ig.fillStyle(COL.red, 1); ig.fillRoundedRect(x - ts / 2 - 4, y - ts / 2 - 4, ts + 8, ts + 8, 14); }
      drawGearIcon(ig, x, y, ts, gearDef(it.id)!.slot, color(it));
      c.add(ig);
      c.add(txt(this, x + ts / 2 - 4, y + ts / 2 - 4, String(it.lv), 13 * sc, "#1d1b22", "800").setOrigin(1, 1));
      if (it.u === g.head || it.u === g.hands) c.add(txt(this, x - ts / 2 + 4, y - ts / 2 + 2, "✓", 14 * sc, "#3c7a46", "800").setOrigin(0, 0));
      const hit = this.add.zone(x, y, ts, ts).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => select(it.u));
      c.add(hit);
    });
    c.add(txt(this, L + pw - 18 * sc, gy1 + 2 * sc, `${g.items.length}/${GEAR.slots}`, 13 * sc, "#8a8478", "700").setOrigin(1, 0));

    // the selected piece
    const sel = g.items.find((x) => x.u === this.gearSel);
    const dy = T + ph - detailH + 10 * sc;
    if (sel) {
      const d = gearDef(sel.id)!, r = rarityOf(sel), s = itemStats(sel);
      const cost = upgradeCost(sel), worn = sel.u === g[d.slot];
      c.add(txt(this, W / 2, dy, `${r.name} ${d.name}`, 20 * sc, r.color, "800").setOrigin(0.5));
      c.add(txt(this, W / 2, dy + 24 * sc, `${d.slot === "head" ? "Head" : "Hands"} · Level ${sel.lv}/${r.max} · +${s.hp} health · +${s.atk} damage`, 14 * sc, "#4a4550", "600").setOrigin(0.5).setWordWrapWidth(pw - 30));
      const bw = Math.min(150 * sc, (pw - 60 * sc) / 3), bh = 42 * sc, by = dy + 62 * sc;
      const wear = button(this, W / 2 - bw - 10 * sc, by, bw, bh, worn ? "Worn" : "Wear", () => { if (platform.equipGear(sel.u)) { sfx.coin(); select(sel.u); } }, { size: 17 * sc, fill: worn ? COL.paper : 0xfde7a8 });
      if (worn) wear.setEnabled(false);
      c.add(wear);
      const up = button(this, W / 2, by, bw, bh, cost === null ? "Max level" : `Up · ${cost}`, () => { if (platform.upgradeGear(sel.u)) { sfx.coin(); select(sel.u); } }, { size: 17 * sc, fill: cost !== null && cost <= platform.coins() ? 0xfde7a8 : COL.paper });
      if (cost === null || cost > platform.coins()) up.setEnabled(false);
      c.add(up);
      // breaking a piece down asks once more (a second tap on the same button)
      const sure = this.gearBreak === sel.u;
      c.add(button(this, W / 2 + bw + 10 * sc, by, bw, bh, sure ? `Sure? +${scrapValue(sel)}` : `Break · +${scrapValue(sel)}`, () => {
        if (!sure) { this.gearBreak = sel.u; select(sel.u); return; }
        platform.scrapGear(sel.u);
        sfx.coin();
        this.gearBreak = 0;
        select(0);
      }, { size: 16 * sc, fill: sure ? 0xf6d6cf : COL.paper }));
    }
    c.add(button(this, W / 2, T + ph - 28 * sc, 150 * sc, 40 * sc, "Back", () => this.rebuild(), { size: 18 * sc }));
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
    const J = joints(p, 0, 0, 1, 1, HERO_ARM_SCALE);
    const portrait = H > W;
    const ox = portrait ? W * 0.82 : W * 0.1, oy = H * (portrait ? 0.84 : 0.8);
    drawMenuHero(g, J, ox, oy, s, this.t0, "fight");
    void this.popup;
  }
}
