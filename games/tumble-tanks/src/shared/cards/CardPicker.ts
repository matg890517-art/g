/**
 * "Pick 1 of 3" overlay for Phaser 4 — the UI part, shared by Tumble Tanks and Stickman Archero.
 *
 * - Dims the game, shows a title and up to 3 cards. Landscape: a row. Portrait: a column.
 * - Pick by tap/click or keys 1 / 2 / 3. Pick is locked for 0.35 s after the cards appear
 *   (stops a tap meant for the game from choosing a card by accident).
 * - relayout() keeps it right after a resize or rotation; destroy() removes it.
 * - Plain shapes now; for the art stage pass `drawCard` to paint your own card face.
 *
 * Use: const p = new CardPicker(scene, cards, { title: "Choose an upgrade", onPick: (i) => … });
 */
import { dpr } from "../../ui/dpr";
import Phaser from "phaser";
import type { CardDef } from "./offer";

export interface CardPickerOptions {
  title: string;
  /** Called once with the picked index. */
  onPick: (index: number, card: CardDef<any>) => void;
  font?: string;
  /** Text under each card, e.g. stack count "Lv 2". */
  badge?: (card: CardDef<any>) => string | null;
  /** Depth for the overlay (default 1000). */
  depth?: number;
  /** Optional custom card face (art stage). Draw into the container at (0,0) centred, size w × h. */
  drawCard?: (scene: Phaser.Scene, c: Phaser.GameObjects.Container, card: CardDef<any>, w: number, h: number) => void;
  /** Sound hook (pick, show). */
  sound?: (what: "show" | "pick") => void;
}

export class CardPicker {
  readonly root: Phaser.GameObjects.Container;
  private dim: Phaser.GameObjects.Rectangle;
  private title: Phaser.GameObjects.Text;
  private cards: Phaser.GameObjects.Container[] = [];
  private picked = false;
  private readyAt: number;
  private keyHandler: (e: KeyboardEvent) => void;
  private font: string;
  private portrait = false;

  constructor(
    private scene: Phaser.Scene,
    private defs: CardDef<any>[],
    private opt: CardPickerOptions,
  ) {
    this.font = opt.font ?? "'Baloo 2', sans-serif";
    this.root = scene.add.container(0, 0).setDepth(opt.depth ?? 1000).setScrollFactor(0);
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x0b1020, 0.62).setOrigin(0, 0).setInteractive();
    this.title = scene.add
      .text(0, 0, opt.title, { fontFamily: this.font, fontSize: "34px", color: "#ffffff", fontStyle: "800" })
      .setOrigin(0.5)
      .setStroke("#1a2240", 6);
    this.root.add([this.dim, this.title]);
    this.portrait = this.isPortrait();
    defs.forEach((d, i) => this.cards.push(this.makeCard(d, i)));
    this.relayout();
    this.readyAt = scene.time.now + 350;
    this.keyHandler = (e: KeyboardEvent) => {
      const n = ["1", "2", "3"].indexOf(e.key);
      if (n >= 0 && n < this.defs.length) this.pick(n);
    };
    scene.input.keyboard?.on("keydown", this.keyHandler);
    // pop-in
    this.cards.forEach((c, i) => {
      c.setScale(0.6).setAlpha(0);
      scene.tweens.add({ targets: c, scale: c.getData("s"), alpha: 1, duration: 220, delay: 60 * i, ease: "Back.Out" });
    });
    opt.sound?.("show");
  }

  /** Picks a card from code (autoplay, tests, ?pick). Ignores the 0.35 s lock. */
  pickNow(index: number): void {
    this.readyAt = 0;
    this.pick(index);
  }

  private isPortrait(): boolean {
    return this.scene.scale.height > this.scene.scale.width * 1.1;
  }

  /** Card size: tall in landscape, wide and short in portrait (a column of 3 fits a phone). */
  private size(): { w: number; h: number } {
    return this.portrait ? { w: 320, h: 128 } : { w: 200, h: 260 };
  }

  private makeCard(d: CardDef<any>, i: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const c = s.add.container(0, 0);
    const { w, h } = this.size();
    c.setData("w", w).setData("h", h).setData("s", 1);
    if (this.opt.drawCard) {
      this.opt.drawCard(s, c, d, w, h);
    } else if (this.portrait) {
      const col = d.color ?? 0x4a7bd0;
      const g = s.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 16);
      g.fillStyle(0xfdf8ec, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
      g.fillStyle(col, 1).fillRoundedRect(-w / 2, -h / 2, 92, h, { tl: 16, tr: 0, bl: 16, br: 0 });
      g.lineStyle(4, 0x1a2240, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
      g.fillStyle(0xffffff, 1).fillCircle(-w / 2 + 46, 0, 30);
      const icon = s.add
        .text(-w / 2 + 46, 0, d.icon ?? "★", { fontFamily: this.font, fontSize: "30px", color: "#1a2240", fontStyle: "800" })
        .setOrigin(0.5);
      const name = s.add
        .text(-w / 2 + 108, -h / 2 + 14, d.name, { fontFamily: this.font, fontSize: "25px", color: "#1a2240", fontStyle: "800" })
        .setOrigin(0, 0);
      const text = s.add
        .text(-w / 2 + 108, -h / 2 + 50, d.text, { fontFamily: this.font, fontSize: "18px", color: "#3a4466", wordWrap: { width: w - 120 } })
        .setOrigin(0, 0);
      c.add([g, icon, name, text]);
      const b = this.opt.badge?.(d);
      if (b) c.add(s.add.text(w / 2 - 10, -h / 2 + 8, b, { fontFamily: this.font, fontSize: "16px", color: "#3a4466", fontStyle: "800" }).setOrigin(1, 0));
    } else {
      const col = d.color ?? 0x4a7bd0;
      const g = s.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 18);
      g.fillStyle(0xfdf8ec, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
      g.fillStyle(col, 1).fillRoundedRect(-w / 2, -h / 2, w, 70, { tl: 18, tr: 18, bl: 0, br: 0 });
      g.lineStyle(4, 0x1a2240, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
      g.fillStyle(0xffffff, 1).fillCircle(0, -h / 2 + 70, 34);
      g.lineStyle(4, col, 1).strokeCircle(0, -h / 2 + 70, 34);
      const icon = s.add
        .text(0, -h / 2 + 70, d.icon ?? "★", { fontFamily: this.font, fontSize: "34px", color: "#1a2240", fontStyle: "800" })
        .setOrigin(0.5);
      const name = s.add
        .text(0, 0, d.name, { fontFamily: this.font, fontSize: "26px", color: "#1a2240", fontStyle: "800", align: "center" })
        .setOrigin(0.5);
      const text = s.add
        .text(0, 52, d.text, { fontFamily: this.font, fontSize: "19px", color: "#3a4466", align: "center", wordWrap: { width: w - 28 } })
        .setOrigin(0.5);
      c.add([g, icon, name, text]);
      const b = this.opt.badge?.(d);
      if (b) {
        c.add(
          s.add.text(w / 2 - 12, -h / 2 + 10, b, { fontFamily: this.font, fontSize: "18px", color: "#ffffff", fontStyle: "800" }).setOrigin(1, 0),
        );
      }
    }
    const key = s.add
      .text(this.portrait ? -w / 2 - 18 : 0, this.portrait ? 0 : h / 2 + 22, String(i + 1), { fontFamily: this.font, fontSize: "22px", color: "#ffffff", fontStyle: "800" })
      .setOrigin(0.5)
      .setStroke("#1a2240", 5);
    c.add(key);
    const zone = s.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
    zone.on("pointerup", () => this.pick(i));
    zone.on("pointerover", () => !this.picked && s.tweens.add({ targets: c, scale: c.getData("s") * 1.05, duration: 90 }));
    zone.on("pointerout", () => !this.picked && s.tweens.add({ targets: c, scale: c.getData("s"), duration: 90 }));
    c.add(zone);
    this.root.add(c);
    return c;
  }

  /** Lays out for the current screen size (call on resize). */
  relayout(): void {
    const W = this.scene.scale.width;
    const H = this.scene.scale.height;
    this.dim.setSize(W, H);
    if (this.isPortrait() !== this.portrait && !this.picked) {
      this.portrait = this.isPortrait();
      this.cards.forEach((c) => c.destroy(true));
      this.cards = this.defs.map((d, i) => this.makeCard(d, i));
    }
    const n = this.cards.length;
    const portrait = this.portrait;
    const { w: cw, h: ch } = this.size();
    const D = dpr();
    if (!portrait) {
      const gap = 24 * D;
      const s = Math.min(1.25 * D, (W * 0.92 - gap * (n - 1)) / (cw * n), (H * 0.62) / (ch + 40));
      const total = n * cw * s + (n - 1) * gap;
      this.title.setPosition(W / 2, H * 0.14).setFontSize(Math.round(Math.max(24 * D, 34 * Math.min(1.2 * D, s))));
      this.cards.forEach((c, i) => {
        c.setData("s", s).setScale(s);
        c.setPosition(W / 2 - total / 2 + cw * s * (i + 0.5) + gap * i, H * 0.56);
      });
    } else {
      // portrait: a column of wide, short cards
      const gap = 20 * D;
      const s = Math.min(1.2 * D, (H * 0.7 - gap * (n - 1)) / (ch * n), (W * 0.86) / (cw + 40));
      const total = n * ch * s + (n - 1) * gap;
      const top = H / 2 - total / 2 + 24 * D;
      this.title.setPosition(W / 2, Math.max(36 * D, top - 44 * D)).setFontSize(Math.round(Math.min(34 * D, W / 12)));
      this.cards.forEach((c, i) => {
        c.setData("s", s).setScale(s);
        c.setPosition(W / 2 + 14 * s, top + ch * s * (i + 0.5) + gap * i);
      });
    }
  }

  private pick(i: number): void {
    if (this.picked || this.scene.time.now < this.readyAt) return;
    this.picked = true;
    this.opt.sound?.("pick");
    const chosen = this.cards[i];
    this.cards.forEach((c, j) => {
      if (j !== i) this.scene.tweens.add({ targets: c, alpha: 0, scale: c.getData("s") * 0.8, duration: 160 });
    });
    this.scene.tweens.add({
      targets: chosen,
      scale: chosen.getData("s") * 1.15,
      duration: 180,
      yoyo: true,
      onComplete: () => {
        this.destroy();
        this.opt.onPick(i, this.defs[i]);
      },
    });
  }

  destroy(): void {
    this.scene.input.keyboard?.off("keydown", this.keyHandler);
    this.root.destroy(true);
  }
}
