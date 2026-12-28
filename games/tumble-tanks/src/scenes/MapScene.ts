/**
 * Journey map: one world per page (10 level nodes on a winding road, boss nodes on 5 and 10 of each),
 * ◀ ▶ beside the title to turn pages, stars under cleared nodes, Play for the next level, Garage,
 * coins and stars counters, sound. Art: the textless map pack of 9 Dec (tools/prep_map_assets.py), one
 * panorama per world; level numbers and names are drawn here.
 */
import Phaser from "phaser";
import { LEVELS, LEVEL_COUNT, WORLDS, worldOf } from "../data/levels";
import { SW } from "../debug/switches";
import { isMuted, store, toggleMute } from "../game/app";
import { platform } from "../platform/platform";
import { coinsOffered } from "../game/ads";
import { totalStars } from "../core/progress";
import { button, C, iconButton, starImg, text, uiScale } from "../ui/kit";
import { size } from "../art/art";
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
    const levels = LEVELS.filter((L) => L.world === world.n);

    // backdrop: the world's panorama (map pack, 9 Dec) with its sky colour above and its ground colour below
    const pano = `map/world_${theme}`;
    const ps = size(pano);
    const k = Math.max(W / ps.w, (H * (portrait ? 0.42 : 0.5)) / ps.h);
    const panoBottom = H * (portrait ? 0.52 : 0.6);
    const sky = this.textures.getPixel(Math.floor(ps.w / 2), 2, pano);
    const ground = this.textures.getPixel(Math.floor(ps.w / 2), ps.h - 3, pano);
    const skyC = sky ? sky.color : 0x4ab4f0;
    const groundC = ground ? ground.color : 0x6bc04a;
    this.add.rectangle(0, 0, W, panoBottom, skyC).setOrigin(0, 0);
    this.add.rectangle(0, panoBottom - 2, W, H - panoBottom + 2, groundC).setOrigin(0, 0);
    this.add.image(W / 2, panoBottom, pano).setOrigin(0.5, 1).setScale(k);
    // fade the panorama's bottom edge into the ground colour
    const fade = this.add.graphics();
    fade.fillGradientStyle(groundC, groundC, groundC, groundC, 0, 0, 1, 1).fillRect(0, panoBottom - 36 * sc, W, 38 * sc);
    const tuft = this.add.graphics();
    tuft.fillStyle(Phaser.Display.Color.ValueToColor(groundC).darken(8).color, 1);
    for (let i = 0; i < 30; i++) tuft.fillEllipse((i * 173.3) % W, panoBottom + 24 * sc + ((i * 97) % Math.max(1, H - panoBottom)), 56 * sc, 14 * sc);

    // header: logo, world title bar with ◀ ▶, coin and star counters, sound
    const ls = size("map/logo");
    const lw = portrait ? Math.min(W * 0.64, 420 * sc) : Math.min(300 * sc, W * 0.3);
    const lh = (lw * ls.h) / ls.w;
    const lx = portrait ? W / 2 : 20 * sc + lw / 2;
    const ly = (portrait ? 14 * sc : 8 * sc) + lh / 2;
    this.add.image(lx, ly, "map/logo").setDisplaySize(lw, lh);
    const logoBottom = ly + lh / 2;
    const tx = lx;
    const ty = logoBottom + 22 * sc;
    const title = this.add.text(tx, ty, `World ${world.n} · ${world.name}`, { fontFamily: "'Baloo 2', sans-serif", fontSize: `${Math.round(21 * sc)}px`, fontStyle: "800", color: C.inkS }).setOrigin(0.5).setDepth(1);
    const tb = size("map/title_bar");
    const tbw = title.width + 56 * sc;
    this.add.image(tx, ty, "map/title_bar").setDisplaySize(tbw, Math.min(46 * sc, (tbw * tb.h) / tb.w));
    // world pages
    const ax = tbw / 2 + 24 * sc;
    if (world.n > 1) iconButton(this, tx - ax, ty, "ui/arrow_left_badge", () => this.page(-1), 18 * sc);
    if (world.n < WORLDS.length) iconButton(this, tx + ax, ty, "ui/arrow_right_badge", () => this.page(1), 18 * sc);
    iconButton(this, W - 42 * sc, 42 * sc, isMuted() ? "ui/sound_off_badge" : "ui/sound_on_badge", () => {
      toggleMute();
      this.build();
    }, 28 * sc);
    // counters: a coin / star at the left end of a dark bar, the number on the bar
    const cw = 176 * sc;
    const counter = (key: string, cx: number, cy: number, value: string, color: string) => {
      const cs = size(key);
      this.add.image(cx, cy, key).setDisplaySize(cw, (cw * cs.h) / cs.w);
      return text(this, cx + cw * 0.09, cy - 1, value, { size: Math.round(22 * sc), color });
    };
    const chipX = portrait ? W / 2 : W - 100 * sc - cw / 2;
    const chipY = portrait ? ty + 54 * sc : 42 * sc;
    this.coinText = counter("map/coin_counter", chipX, chipY, `${store.coins}`, "#ffffff");
    if (coinsOffered()) {
      const plus = this.add.image(chipX + cw * 0.43, chipY, "map/plus").setDisplaySize(30 * sc, 30 * sc).setInteractive({ useHandCursor: true });
      plus.on("pointerup", () => this.scene.start("garage", { coins: true }));
    }
    counter("map/star_counter", chipX, chipY + 54 * sc, `${totalStars(store.data)} / ${LEVEL_COUNT * 3}`, "#ffe066");

    // node positions
    const nodes: { x: number; y: number }[] = [];
    const per = levels.length;
    for (let i = 0; i < per; i++) {
      if (!portrait) {
        const x = W * 0.08 + (W * 0.84 * i) / (per - 1);
        const y = H * 0.63 + (i % 2 === 0 ? -1 : 1) * H * 0.09 + Math.sin(i * 1.3) * H * 0.015;
        nodes.push({ x, y });
      } else {
        // zigzag left / right so neighbouring nodes (and their stars) never overlap
        nodes.push({ x: W * (i % 2 === 0 ? 0.3 : 0.7), y: H * 0.8 - (H * 0.5 * i) / (per - 1) });
      }
    }
    const road = this.add.graphics();
    road.lineStyle(30 * sc, C.ink, 1).strokePoints(nodes, false);
    road.lineStyle(22 * sc, 0xf6e6c2, 1).strokePoints(nodes, false);
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      for (let k = 1; k < 4; k++) road.fillStyle(0xc49a62, 1).fillCircle(a.x + ((b.x - a.x) * k) / 4, a.y + ((b.y - a.y) * k) / 4, 3.5 * sc);
    }

    levels.forEach((L, i) => {
      const p = nodes[i];
      const open = this.unlocked(L.n);
      const stars = store.data.stars[L.n - 1];
      const done = stars > 0 || store.data.skipped.includes(L.n);
      const current = L.n === next;
      const r = (L.boss ? 44 : 36) * sc;
      const c = this.add.container(p.x, p.y);
      // map pack nodes (textless): number drawn here; boss levels get the skull badge on top
      const key = !open ? "map/node_locked" : done ? "map/node_cleared" : current ? "map/node_current" : L.boss ? "map/node_boss" : "map/node_plain";
      const ns = size(key);
      const nw = r * 2.25;
      const nh = (nw * ns.h) / ns.w;
      // the boss node has its skull above the ball: keep the ball centred on the road
      const ballY = key === "map/node_boss" ? -nh * 0.06 : 0;
      c.add(this.add.image(0, ballY, key).setDisplaySize(nw, nh));
      if (open) {
        const light = done || current;
        c.add(text(this, 0, -2 * sc, String(L.n), { size: Math.round(30 * sc), color: light ? "#ffffff" : C.inkS, stroke: light ? undefined : 0 }));
      }
      if (L.boss) {
        if (key !== "map/node_boss") c.add(this.add.image(0, -r * 1.02, "ui/skull_boss_badge").setDisplaySize(r * 1.15, r * 0.7));
        c.add(text(this, 0, -r - 30 * sc, "BOSS", { size: Math.round(16 * sc), color: "#ff8a6a" }));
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
    button(this, portrait ? W / 2 - 112 * sc : W / 2 - 170 * sc, portrait ? by - 100 * sc : by, { w: 210, h: 74, label: "Garage", color: "blue" }, () => this.scene.start("garage")).setScale(sc);
    // duel and co-op: practice against computer tanks, or with friends in a room
    button(this, portrait ? W / 2 + 112 * sc : W / 2 + 362 * sc, portrait ? by - 100 * sc : by, { w: 210, h: 74, label: "Versus", color: "orange" }, () => this.scene.start("online")).setScale(sc);
    if (SW.active) text(this, 60 * sc, H - 24 * sc, "TEST", { size: Math.round(18 * sc), color: "#ffe066" });
  }

  private play(n: number): void {
    this.scene.start("battle", { level: n });
  }
}
