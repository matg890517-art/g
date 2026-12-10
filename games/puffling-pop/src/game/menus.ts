import Phaser from "phaser";
import { makeTextures, UI } from "./art";
import { drawBackdrop } from "./backdrop";
import { Button, text, fitText } from "./ui";
import { CHAPTERS, Chapter, chapterOf } from "../levels/chapters";
import { store } from "./save";
import { sfx } from "./audio";
import { LEVELS } from "../levels/levels";
import { switches } from "../platform/switches";
import { platform } from "../platform/platform";
import { openCoinsPopup, popupUnit } from "./popup";
import { ART, ART_SVG, ART_SVG_SIZE } from "./art-files";
import { RIG_FILES, Mama, Trapped } from "./characters";
import { MAP_PADS, MAP_W, MAP_H } from "../levels/map-pads";

/** Restarts a menu scene when the window size changes (menus keep no state worth saving). */
function restartOnResize(scene: Phaser.Scene): void {
  const handler = () => scene.scene.restart();
  scene.scale.on("resize", handler);
  scene.events.once("shutdown", () => scene.scale.off("resize", handler));
}

export class BootScene extends Phaser.Scene {
  constructor() { super("boot"); }
  preload(): void {
    // ChatGPT art (when it arrives) is listed in ART and loaded under the code-art texture keys.
    for (const [key, file] of Object.entries(ART)) this.load.image(key, file);
    for (const [key, file] of Object.entries(ART_SVG)) this.load.svg(key, file, { width: ART_SVG_SIZE, height: ART_SVG_SIZE });
    for (const [key, file] of Object.entries(RIG_FILES)) this.load.image(key, file);
  }
  create(): void {
    makeTextures(this);
    platform.loading(1);
    if (switches.edit) this.scene.start("edit");
    else if (switches.level) this.scene.start("play", { level: Math.min(LEVELS.length, switches.level) });
    else if (switches.autoplay) this.scene.start("play", { level: 1 });
    else this.scene.start("home");
  }
}

function soundButton(scene: Phaser.Scene, x: number, y: number, s: number): Button {
  return new Button(scene, x, y, s, s, "", () => {
    store.p.sound = !store.p.sound;
    sfx.enabled = store.p.sound;
    sfx.apply();
    store.save();
    scene.scene.restart();
  }, { round: true, icon: store.p.sound ? "soundOn" : "soundOff" });
}

/** Coin bar: coin, balance on a navy pill and a green + (opens the Coins popup). */
export function coinChip(scene: Phaser.Scene, x: number, y: number, u: number, onChange?: () => void): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const w = u * 3.6, h = u * 0.95;
  const g = scene.add.graphics();
  g.fillStyle(0x0f2c55, 0.35).fillRoundedRect(-w / 2, -h / 2 + h * 0.1, w, h, h / 2);
  g.fillStyle(0x1f4f8c, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.fillStyle(0x2c6cb5, 1).fillRoundedRect(-w / 2 + h * 0.1, -h / 2 + h * 0.1, w - h * 0.2, h * 0.45, h * 0.22);
  const icon = scene.add.image(-w / 2 + h * 0.2, 0, "coin");
  icon.setScale((h * 1.35) / icon.height);
  const t = text(scene, -h * 0.05, -h * 0.04, store.coins.toLocaleString(), h * 0.56, "#ffffff", 800);
  const plus = scene.add.image(w / 2 - h * 0.1, 0, "roundGrey").setTint(0x46c43a);
  plus.setScale((h * 1.15) / plus.height);
  const pg = scene.add.graphics();
  pg.fillStyle(0xffffff, 1).fillRoundedRect(w / 2 - h * 0.1 - h * 0.07, -h * 0.3, h * 0.14, h * 0.6, h * 0.05).fillRoundedRect(w / 2 - h * 0.1 - h * 0.3, -h * 0.07, h * 0.6, h * 0.14, h * 0.05);
  c.add([g, icon, t, plus, pg]);
  c.setSize(w + h, h * 1.3).setInteractive(new Phaser.Geom.Rectangle(0, 0, w + h, h * 1.3), Phaser.Geom.Rectangle.Contains);
  c.on("pointerup", () => { sfx.play("click"); openCoinsPopup(scene, () => { t.setText(store.coins.toLocaleString()); onChange?.(); }); });
  c.setData("label", t);
  return c;
}

/** The "Puffling POP" logo: white word, yellow POP with a trapped puffling as the O. */
export function drawLogo(scene: Phaser.Scene, x: number, y: number, size: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const top = text(scene, 0, -size * 0.42, "Puffling", size, "#ffffff", 800);
  top.setStroke("#1d4f9c", size * 0.2).setShadow(0, size * 0.08, "#0d2a5a", 0, true, true);
  const leaf = scene.add.graphics();
  leaf.fillStyle(0x3f9e34, 1).fillEllipse(0, 0, size * 0.55, size * 0.28);
  leaf.fillStyle(0x6cc84a, 1).fillEllipse(-size * 0.02, -size * 0.03, size * 0.46, size * 0.18);
  leaf.lineStyle(size * 0.03, 0x2f7d28, 1).lineBetween(-size * 0.22, size * 0.02, size * 0.22, -size * 0.02);
  leaf.setPosition(-top.width * 0.05, -size * 1.0).setAngle(-20);
  const popSize = size * 1.15;
  const p1 = text(scene, -popSize * 0.95, size * 0.55, "P", popSize, "#ffc21f", 800);
  const p2 = text(scene, popSize * 0.95, size * 0.55, "P", popSize, "#ffc21f", 800);
  for (const p of [p1, p2]) p.setStroke("#1d4f9c", size * 0.2).setShadow(0, size * 0.08, "#0d2a5a", 0, true, true);
  const o = scene.add.image(0, size * 0.55, "trapped");
  o.setScale((popSize * 1.05) / o.height);
  scene.tweens.add({ targets: o, scale: o.scale * 1.05, duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  c.add([leaf, top, p1, p2, o]);
  return c;
}

export class HomeScene extends Phaser.Scene {
  constructor() { super("home"); }
  create(): void {
    restartOnResize(this);
    const { width: w, height: h } = this.scale;
    const u = popupUnit(this);
    const portrait = h >= w;
    drawBackdrop(this, w, h, "home");
    platform.gameplayStop();

    soundButton(this, u * 1.0, u * 1.0, u * 1.35);
    coinChip(this, w - u * 2.6, u * 1.0, u);

    const logoSize = portrait ? Math.min(u * 1.6, w / 7.5) : Math.min(h * 0.095, w / 10);
    drawLogo(this, w / 2, portrait ? h * 0.19 : h * 0.2, logoSize);

    // Floating bubbles and trapped pufflings.
    const float = (key: string, fx: number, fy: number, d: number, delay: number) => {
      const img = this.add.image(w * fx, h * fy, key);
      img.setScale((d * u) / img.height);
      this.tweens.add({ targets: img, y: img.y - u * 0.3, duration: 1200 + delay, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    };
    const trapped = (fx: number, fy: number, d: number, delay: number) => {
      const t = new Trapped(this, w * fx, h * fy, d * u);
      this.tweens.add({ targets: t, y: t.y - u * 0.3, duration: 1200 + delay, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    };
    if (portrait) {
      float("b2", 0.22, 0.31, 1.0, 0); float("b4", 0.32, 0.36, 0.8, 200); float("b0", 0.85, 0.3, 1.0, 300);
      float("b3", 0.57, 0.43, 0.9, 100); float("b1", 0.8, 0.45, 0.7, 400);
      trapped(0.45, 0.39, 1.8, 250); trapped(0.72, 0.38, 2.4, 50);
    } else {
      float("b2", 0.3, 0.26, 0.9, 0); float("b4", 0.37, 0.33, 0.7, 200); float("b0", 0.7, 0.24, 0.9, 300);
      float("b3", 0.53, 0.42, 0.8, 100); float("b1", 0.7, 0.44, 0.7, 400);
      trapped(0.45, 0.38, 1.6, 250); trapped(0.62, 0.36, 2.0, 50);
    }

    // Mama and the shell on the rock.
    const groundY = portrait ? h * 0.76 : h * 0.77;
    const mama = new Mama(this, w / 2 - (portrait ? w * 0.2 : h * 0.17), groundY, portrait ? u * 5.4 : h * 0.36).setMood("happy");
    // Now and then she hops and flaps.
    this.time.addEvent({ delay: 3200, loop: true, callback: () => mama.cheer() });
    const shell = this.add.image(w / 2 + (portrait ? w * 0.12 : h * 0.12), groundY - u * 0.2, "launcher").setOrigin(0.5, 1);
    shell.setScale((portrait ? u * 3.4 : h * 0.22) / shell.height);
    const ball = this.add.image(shell.x, shell.y - shell.displayHeight * 0.4, "b0");
    ball.setScale((shell.displayHeight * 0.36) / ball.height);

    new Button(this, w / 2, portrait ? h * 0.875 : h * 0.88, Math.min(w * 0.68, u * 7.5), u * 1.75, "Play", () => {
      const first = !store.done(1);
      this.scene.start(first ? "play" : "levels", { level: 1 });
    }, { color: UI.green, textSize: u * 0.95 });
    const stars = store.totalStars();
    if (stars) text(this, w / 2, portrait ? h * 0.955 : h * 0.97, `${stars} / ${LEVELS.length * 3} stars`, u * 0.45, "#ffffff", 700).setStroke("#1d4f9c", u * 0.1);
    this.input.once("pointerdown", () => sfx.unlock());
  }
}

/** Wooden sign with the chapter name, hanging from two ropes. */
function chapterSign(scene: Phaser.Scene, x: number, y: number, u: number, ch: Chapter): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  c.add(g);
  const w = u * 5.6, h = u * 1.5;
  g.fillStyle(0xc9a66b, 1).fillRect(x - w * 0.2 - u * 0.08, 0, u * 0.16, y - h / 2 + 4).fillRect(x + w * 0.2 - u * 0.08, 0, u * 0.16, y - h / 2 + 4);
  g.fillStyle(0x5a3418, 1).fillRoundedRect(x - w / 2, y - h / 2 + u * 0.1, w, h, u * 0.35);
  g.fillStyle(0xa8693a, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h * 0.94, u * 0.35);
  g.fillStyle(0xc4844c, 1).fillRoundedRect(x - w / 2 + u * 0.15, y - h / 2 + u * 0.12, w - u * 0.3, h * 0.3, u * 0.15);
  // Leaves at the corners.
  for (const [lx, a] of [[x - w / 2, -30], [x + w / 2, 30]] as [number, number][]) {
    const leaf = scene.add.graphics();
    leaf.fillStyle(0x4fae3a, 1).fillEllipse(0, 0, u * 0.9, u * 0.42);
    leaf.fillStyle(0x7ed35a, 1).fillEllipse(0, -u * 0.04, u * 0.7, u * 0.24);
    leaf.setPosition(lx, y - h * 0.3).setAngle(a);
    c.add(leaf);
  }
  const title = text(scene, x, y - h * 0.08, ch.name, u * 0.95, "#ffffff", 800).setStroke("#4a2a12", u * 0.16);
  fitText(title, w * 0.9);
  const pw = u * 3.0, ph = u * 0.62, py = y + h * 0.5;
  const pill = scene.add.graphics();
  pill.fillStyle(0x8a6a3a, 1).fillRoundedRect(x - pw / 2, py - ph / 2 + u * 0.06, pw, ph, ph / 2);
  pill.fillStyle(0xfff0c8, 1).fillRoundedRect(x - pw / 2, py - ph / 2, pw, ph, ph / 2);
  c.add([title, pill, text(scene, x, py - u * 0.03, `Chapter ${ch.id}`, u * 0.38, "#5a3418", 800)]);
  return c;
}

export class LevelsScene extends Phaser.Scene {
  /** Level to centre the map on when it opens. */
  private focus = 1;
  /** After a resize: keep the same place on the map (0-1 across it). */
  private keepAt: number | null = null;
  constructor() { super("levels"); }

  /** Opens on the chapter asked for, else on the first level not yet done. */
  init(data: { chapter?: number; at?: number }): void {
    const current = LEVELS.find((l) => !store.done(l.id))?.id ?? LEVELS.length;
    const ch = CHAPTERS.find((c) => c.id === data.chapter);
    this.focus = ch ? (current >= ch.first && current <= ch.last ? current : ch.first) : current;
    this.keepAt = data.at ?? null;
  }

  create(): void {
    const { width: w, height: h } = this.scale;
    const u = popupUnit(this);
    const portrait = h >= w;
    const cam = this.cameras.main;
    platform.gameplayStop();

    // The map fills the height and scrolls sideways.
    const k = Math.max(h / MAP_H, w / MAP_W);
    const mapW = MAP_W * k, mapY = (h - MAP_H * k) / 2;
    if (this.textures.exists("map")) this.add.image(0, mapY, "map").setOrigin(0).setScale(k);
    else (drawBackdrop(this, w, h, "levels") as Phaser.GameObjects.Image).setScrollFactor(0);
    cam.setBounds(0, 0, mapW, h);
    const clampX = (x: number) => Phaser.Math.Clamp(x, 0, Math.max(0, mapW - w));
    const padAt = (i: number) => ({ x: MAP_PADS[i].x * mapW, y: mapY + MAP_PADS[i].y * MAP_H * k });

    const handler = () => this.scene.restart({ at: (cam.scrollX + w / 2) / mapW });
    this.scale.on("resize", handler);
    this.events.once("shutdown", () => this.scale.off("resize", handler));

    // Badges on the gold pads, level 1 on the first pad of the path.
    const size = MAP_W * 0.03 * k;
    const current = LEVELS.find((l) => !store.done(l.id))?.id ?? 0;
    let moved = 0;
    LEVELS.forEach((lv, i) => {
      if (i >= MAP_PADS.length) return;
      const { x, y } = padAt(i);
      const open = store.isOpen(lv.id);
      const stars = store.p.stars[lv.id] ?? 0;
      const isCurrent = lv.id === current && open;
      // Stone badge with its stars, a padlock when closed, the gold crown badge for the level to play next.
      const key = !open ? "lvLock" : isCurrent ? "lvCrown" : `lv${Math.min(3, stars)}`;
      const badge = this.add.image(x, y - size * 0.18, key);
      badge.setScale((size * (key === "lvCrown" ? 1.35 : 1.15)) / badge.width);
      if (isCurrent) {
        const glow = this.add.graphics();
        glow.fillStyle(0xfff3a0, 0.5).fillCircle(x, badge.y, size * 0.8);
        glow.setDepth(-1);
        this.tweens.add({ targets: glow, alpha: 0.35, duration: 650, yoyo: true, repeat: -1, ease: "Sine.InOut" });
        this.tweens.add({ targets: badge, scale: badge.scale * 1.06, duration: 650, yoyo: true, repeat: -1, ease: "Sine.InOut" });
        // The number sits in the badge's round window.
        text(this, x, badge.y - size * 0.02, String(lv.id), size * 0.42, "#ffffff", 800).setStroke("#7a4a0c", size * 0.08);
      } else if (open) {
        // Under the stars, on the stone.
        text(this, x, badge.y + size * 0.2, String(lv.id), size * 0.32, "#ffffff", 800).setStroke("#3d2f52", size * 0.07);
      }
      if (open) {
        if (store.p.skipped.includes(lv.id)) text(this, x, badge.y + size * 0.56, "skipped", size * 0.2, "#ffffff", 700).setStroke("#24324a", size * 0.05);
        const hit = this.add.zone(x, badge.y, size * 1.1, size * 1.1).setInteractive();
        // A drag scrolls the map; only a tap opens the level.
        hit.on("pointerup", () => { if (moved > 12) return; sfx.unlock(); sfx.play("click"); this.scene.start("play", { level: lv.id }); });
      }
    });

    // Mama waits beside the level to play next and cheers now and then.
    const mp = padAt(Math.min(MAP_PADS.length, current || LEVELS.length) - 1);
    const mama = new Mama(this, mp.x - size * 0.95, mp.y + size * 0.35, size * 1.25).setMood("happy");
    this.time.addEvent({ delay: 2600, loop: true, callback: () => mama.cheer() });

    // Start on the focus level (or where the map was before a resize).
    const fx = this.keepAt !== null ? this.keepAt * mapW : padAt(Math.min(MAP_PADS.length, this.focus) - 1).x;
    cam.scrollX = Phaser.Math.Clamp(fx - w / 2, 0, Math.max(0, mapW - w));

    // Fixed on screen: back, Coins, the chapter sign (it follows the part of the map in view) and scroll arrows.
    new Button(this, u * 1.0, u * 1.0, u * 1.35, u * 1.35, "", () => this.scene.start("home"), { round: true, icon: "back" }).setScrollFactor(0).setDepth(5);
    coinChip(this, w - u * 2.6, u * 1.0, u).setScrollFactor(0).setDepth(5);
    const su = Math.min(u, w / 7.2) * (portrait ? 1 : 0.85);
    const signY = portrait ? u * 2.75 : u * 1.35;
    let sign: Phaser.GameObjects.Container | null = null;
    let shown: Chapter | null = null;
    const step = w * 0.7;
    const arrowL = new Button(this, u * 0.9, h / 2, u * 1.2, u * 1.2, "", () => pan(-step), { round: true, icon: "back" }).setScrollFactor(0).setDepth(5);
    const arrowR = new Button(this, w - u * 0.9, h / 2, u * 1.2, u * 1.2, "", () => pan(step), { round: true, icon: "next" }).setScrollFactor(0).setDepth(5);
    const refresh = () => {
      // The level nearest the middle of the screen picks the chapter.
      const mid = cam.scrollX + w / 2;
      let best = 0;
      for (let i = 1; i < Math.min(LEVELS.length, MAP_PADS.length); i++) if (Math.abs(padAt(i).x - mid) < Math.abs(padAt(best).x - mid)) best = i;
      const ch = chapterOf(LEVELS[best].id);
      if (ch !== shown) {
        shown = ch;
        sign?.destroy();
        sign = chapterSign(this, w / 2, signY, su, ch).setScrollFactor(0).setDepth(4);
      }
      arrowL.setVisible(cam.scrollX > 4);
      arrowR.setVisible(cam.scrollX < mapW - w - 4);
    };
    const pan = (dx: number) => {
      const to = clampX(cam.scrollX + dx);
      this.tweens.add({ targets: cam, scrollX: to, duration: 350, ease: "Sine.InOut", onUpdate: refresh, onComplete: refresh });
    };
    refresh();

    // Drag (touch or mouse) and the mouse wheel scroll the map.
    let downX: number | null = null, startScroll = 0;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { downX = p.x; startScroll = cam.scrollX; moved = 0; sfx.unlock(); });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (downX === null || !p.isDown) return;
      moved = Math.max(moved, Math.abs(p.x - downX));
      if (moved > 12) { cam.scrollX = clampX(startScroll - (p.x - downX)); refresh(); }
    });
    this.input.on("pointerup", () => { downX = null; });
    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, dx: number, dy: number) => { cam.scrollX = clampX(cam.scrollX + dx + dy); refresh(); });
  }
}
