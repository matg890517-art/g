/**
 * Journey map: one world per page (10 level nodes on a winding road, boss nodes on 5 and 10 of each),
 * ◀ ▶ beside the title to turn pages, stars under cleared nodes, Play for the next level, Garage,
 * coins and sound. Kit art; worlds 2–3 use its pictures recoloured (art.ts themes).
 */
import Phaser from "phaser";
import { LEVELS, LEVEL_COUNT, WORLDS, worldOf } from "../data/levels";
import { SW } from "../debug/switches";
import { isMuted, store, toggleMute } from "../game/app";
import { platform } from "../platform/platform";
import { totalStars } from "../core/progress";
import { button, C, iconButton, starImg, text, uiScale } from "../ui/kit";
import { ensureTheme, size, themed, themedColor, themeHaze } from "../art/art";
import { tankPicture } from "../art/tankRig";
import { PLAYER_TANKS } from "../data/tanks";

export class MapScene extends Phaser.Scene {
  private coinText: Phaser.GameObjects.Text | null = null;
  /** World page shown (1–3); 0 = the world of the next level. */
  private world = 0;
  constructor() {
    super("map");
  }

  init(data: { world?: number }): void {
    this.world = data?.world ?? 0;
  }

  create(): void {
    platform.gameplayStop();
    this.input.keyboard?.on("keydown-LEFT", () => this.page(-1));
    this.input.keyboard?.on("keydown-RIGHT", () => this.page(1));
    this.build();
    this.scale.on("resize", this.build, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.build, this));
    store.onChange(() => this.scene.isActive() && this.coinText?.active && this.coinText.setText(`${store.coins}`));
  }

  private unlocked(n: number): boolean {
    return SW.unlock || store.isUnlocked(n);
  }

  /** The level Play starts: first unlocked level without stars, else the highest unlocked. */
  nextLevel(): number {
    for (let n = 1; n <= LEVEL_COUNT; n++) if (this.unlocked(n) && store.data.stars[n - 1] === 0 && !store.data.skipped.includes(n)) return n;
    return SW.unlock ? 1 : store.data.unlocked;
  }

  private page(d: number): void {
    const w = (this.world || worldOf(this.nextLevel()).n) + d;
    if (w < 1 || w > WORLDS.length) return;
    this.world = w;
    this.build();
  }

  private build(): void {
    this.tweens.killAll();
    this.children.removeAll(true);
    const W = this.scale.width;
    const H = this.scale.height;
    const sc = uiScale(this);
    const portrait = H > W;
    const next = this.nextLevel();
    const world = WORLDS[(this.world || worldOf(next).n) - 1];
    const theme = world.theme;
    ensureTheme(this, theme);
    const levels = LEVELS.filter((L) => L.world === world.n);

    // backdrop: sky, two hill strips, meadow (recoloured for desert and snow)
    const sk = size("world/sky_day");
    this.add.image(W / 2, H / 2, "world/sky_day").setScale(Math.max(W / sk.w, H / sk.h));
    const haze = themeHaze(theme, false);
    if (haze) this.add.rectangle(0, 0, W, H, haze[0], haze[1]).setOrigin(0, 0);
    const strip = (base: string, y: number, k: number, fill: number) => {
      const key = themed(base, theme);
      const s = size(key);
      this.add.rectangle(0, y - 1, W, H - y + 1, themedColor(fill, base, theme)).setOrigin(0, 0);
      for (let x = 0; x < W; x += s.w * k - 1) this.add.image(x, y + 1, key).setOrigin(0, 1).setScale(k);
    };
    strip("world/far_hills_day", H * (portrait ? 0.3 : 0.34), Math.max(1.4, H / 380), 0x17b7a7);
    strip("world/near_hills_day", H * (portrait ? 0.38 : 0.44), Math.max(1.6, H / 330), 0x4fa30f);
    const meadow = this.add.graphics();
    meadow.fillStyle(themedColor(0x6bc04a, "world/near_hills_day", theme), 1).fillRect(0, H * (portrait ? 0.38 : 0.44), W, H);
    meadow.fillStyle(themedColor(0x5aae3c, "world/near_hills_day", theme), 1);
    for (let i = 0; i < 40; i++) meadow.fillEllipse((i * 173.3) % W, H * (portrait ? 0.42 : 0.5) + ((i * 97) % (H * 0.5)), 60 * sc, 16 * sc);

    // header
    const ls = size("branding/logo");
    const lw = Math.min(portrait ? W * 0.56 : 300 * sc, 340);
    const logoBottom = (portrait ? 18 * sc : 12 * sc) + (lw * ls.h) / ls.w;
    this.add.image(portrait ? W / 2 : 24 * sc + lw / 2, (portrait ? 18 * sc : 12 * sc) + (lw * ls.h) / ls.w / 2, "branding/logo").setDisplaySize(lw, (lw * ls.h) / ls.w);
    const tx = portrait ? W / 2 : 24 * sc + lw / 2;
    const ty = (portrait ? 30 * sc : 24 * sc) + (lw * ls.h) / ls.w;
    const title = this.add.text(tx, ty, `World ${world.n} · ${world.name}`, { fontFamily: "'Baloo 2', sans-serif", fontSize: `${Math.round(22 * sc)}px`, fontStyle: "800", color: "#ffffff" }).setOrigin(0.5).setStroke(C.inkS, 5);
    // world pages
    const ax = title.width / 2 + 26 * sc;
    if (world.n > 1) iconButton(this, tx - ax, ty, "ui/arrow_left_badge", () => this.page(-1), 18 * sc);
    if (world.n < WORLDS.length) iconButton(this, tx + ax, ty, "ui/arrow_right_badge", () => this.page(1), 18 * sc);
    iconButton(this, W - 44 * sc, 44 * sc, isMuted() ? "ui/sound_off_badge" : "ui/sound_on_badge", () => {
      toggleMute();
      this.build();
    }, 30 * sc);
    // coins chip + stars
    const chipX = W - (portrait ? 96 : 190) * sc;
    const chipY = portrait ? logoBottom + 52 * sc : 44 * sc;
    const cg = this.add.graphics();
    cg.fillStyle(C.ink, 0.85).fillRoundedRect(chipX - 72 * sc, chipY - 22 * sc, 144 * sc, 44 * sc, 22 * sc);
    this.add.image(chipX - 50 * sc, chipY, "ui/coin").setDisplaySize(38 * sc, 39 * sc);
    this.coinText = text(this, chipX + 12 * sc, chipY - 1, `${store.coins}`, { size: Math.round(24 * sc) });
    if (platform.shopEnabled) iconButton(this, chipX + 90 * sc, chipY, "+", () => this.scene.start("garage", { coins: true }), 18 * sc);
    starImg(this, chipX - 40 * sc, chipY + 42 * sc, 13 * sc, true);
    text(this, chipX + 12 * sc, chipY + 42 * sc, `${totalStars(store.data)} / ${LEVEL_COUNT * 3}`, { size: Math.round(20 * sc), color: "#ffe066" });

    // node positions
    const nodes: { x: number; y: number }[] = [];
    const per = levels.length;
    for (let i = 0; i < per; i++) {
      if (!portrait) {
        const x = W * 0.08 + (W * 0.84 * i) / (per - 1);
        const y = H * 0.63 + (i % 2 === 0 ? -1 : 1) * H * 0.09 + Math.sin(i * 1.3) * H * 0.015;
        nodes.push({ x, y });
      } else {
        const row = Math.floor(i / 2);
        const left = row % 2 === 0 ? i % 2 === 0 : i % 2 === 1;
        nodes.push({ x: W * (left ? 0.28 : 0.72), y: H * 0.8 - (H * 0.5 * i) / (per - 1) });
      }
    }
    const road = this.add.graphics();
    road.lineStyle(30 * sc, C.ink, 1).strokePoints(nodes, false);
    road.lineStyle(22 * sc, 0xf0dca0, 1).strokePoints(nodes, false);
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      for (let k = 1; k < 4; k++) road.fillStyle(0xc9ad6c, 1).fillCircle(a.x + ((b.x - a.x) * k) / 4, a.y + ((b.y - a.y) * k) / 4, 3.5 * sc);
    }

    levels.forEach((L, i) => {
      const p = nodes[i];
      const open = this.unlocked(L.n);
      const stars = store.data.stars[L.n - 1];
      const done = stars > 0 || store.data.skipped.includes(L.n);
      const current = L.n === next;
      const r = (L.boss ? 44 : 36) * sc;
      const c = this.add.container(p.x, p.y);
      const key = !open ? "ui/map_node_locked" : L.boss ? "ui/map_node_boss" : current ? "ui/map_node_current" : done ? "ui/map_node_cleared" : "ui/round_icon_button";
      c.add(this.add.image(0, 0, key).setDisplaySize(r * 2.2, r * 2.2));
      if (open && !L.boss) c.add(text(this, 0, -2, String(L.n), { size: Math.round(30 * sc), color: done || current ? "#ffffff" : C.inkS, stroke: done || current ? undefined : 0 }));
      if (L.boss) {
        // the open boss node has its skull built in; a locked one gets a small skull on top
        if (open) c.add(text(this, 0, 8 * sc, String(L.n), { size: Math.round(30 * sc) }));
        else c.add(this.add.image(0, -r * 0.95, "ui/skull_boss_badge").setDisplaySize(r * 0.8, r * 0.75));
        c.add(text(this, 0, -r - 26 * sc, "BOSS", { size: Math.round(16 * sc), color: "#ff8a6a" }));
      }
      if (done || stars > 0) for (let s = 0; s < 3; s++) c.add(starImg(this, (s - 1) * 22 * sc, r + 14 * sc, 11 * sc, s < stars));
      if (current) {
        this.tweens.add({ targets: c, scale: 1.08, yoyo: true, repeat: -1, duration: 600, ease: "Sine.InOut" });
        const def = PLAYER_TANKS.find((t) => t.id === store.data.tank) ?? PLAYER_TANKS[0];
        c.add(tankPicture(this, def.id, def.spec, 0, -r - 34 * sc, 15 * sc));
      }
      if (open) {
        const z = this.add.zone(0, 0, r * 2.4, r * 2.4).setInteractive({ useHandCursor: true });
        z.on("pointerup", () => this.play(L.n));
        c.add(z);
      }
    });

    // bottom buttons
    const by = H - 56 * sc;
    button(this, W / 2 + (portrait ? 0 : 100 * sc), by, { w: 250, h: 84, label: `Play ${next}`, icon: "▶" }, () => this.play(next)).setScale(sc);
    button(this, portrait ? W / 2 : W / 2 - 170 * sc, portrait ? by - 100 * sc : by, { w: 210, h: 74, label: "Garage", color: "blue" }, () => this.scene.start("garage")).setScale(sc);
    if (SW.active) text(this, 60 * sc, H - 24 * sc, "TEST", { size: Math.round(18 * sc), color: "#ffe066" });
  }

  private play(n: number): void {
    this.scene.start("battle", { level: n });
  }
}
