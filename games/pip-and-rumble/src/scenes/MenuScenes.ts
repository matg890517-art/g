// Title and Level Select.
import Phaser from "phaser";
import { World } from "../sim/world";
import { WorldView, COLORS } from "../render/view";
import { app } from "../game/app";
import { audio } from "../game/audio";
import { button, chunk, iconButton, star, text, INK, UI } from "../ui/ui";
import { zoneOf } from "../render/paint";
import { openCoins } from "./coins";
import { platform } from "../shell/platform";
import { hasArt } from "../render/art";
import { Rig, hasRigs, RIG_POINTS } from "../render/rig";
import { PipAnim, RumbleAnim, GuardAnim, type CharCtx } from "../render/anim";
import type { CharState, LevelDef, WorldState } from "../sim/types";

/** The hall drawn behind the menus: a floor, a shelf and the way out. */
const MENU_HALL: LevelDef = {
  id: "T00", name: "Menu hall", hint: "", solve: [], stars: [],
  tiles: Array.from({ length: 17 }, (_, y) => y === 0 || y >= 13 ? "#".repeat(30)
    : y === 8 ? "#..====" + ".".repeat(22) + "#"
    : "#" + ".".repeat(28) + "#"),
  spawns: { small: [3, 12], big: [5, 12] },
  exit: { x: 25, y: 11, w: 3, h: 2 },
};

function backdrop(scene: Phaser.Scene, shadeAlpha: number) {
  const w = new World(MENU_HALL);
  const v = new WorldView(scene, w, app.sw.flat);
  v.hideToys = true;
  const shade = scene.add.rectangle(0, 0, 10, 10, 0x0a0618, shadeAlpha).setOrigin(0);
  const fit = () => {
    const W = scene.scale.width, H = scene.scale.height;
    const s = Math.max(W / w.W, H / w.H);
    v.root.setScale(s).setPosition((W - w.W * s) / 2, (H - w.H * s) / 2);
    shade.setSize(W, H);
  };
  fit();
  scene.scale.on("resize", fit);
  scene.events.once("shutdown", () => scene.scale.off("resize", fit));
  /** Screen y of the floor top. */
  const floorY = () => v.root.y + 13 * 32 * v.root.scaleY;
  return { v, fit, floorY };
}

/** The game's name in big outlined letters, each word its own colour. */
function logo(scene: Phaser.Scene) {
  const c = scene.add.container(0, 0);
  const word = (s: string, color: string, size: number) => {
    const t = scene.add.text(0, 0, s, { fontFamily: "Fredoka", fontSize: `${size}px`, color, fontStyle: "700" }).setOrigin(0.5);
    t.setStroke("#2a1b38", Math.round(size * 0.17)).setShadow(0, Math.round(size * 0.09), "#2a1b38", 0, true, true);
    return t;
  };
  const pip = word("Pip", "#5fe0d8", 96), amp = word("&", "#ffd23f", 70), rum = word("Rumble", "#ff9a3d", 96);
  const gap = 14;
  const total = pip.width + amp.width + rum.width + gap * 2;
  pip.setPosition(-total / 2 + pip.width / 2, 0).setAngle(-5);
  amp.setPosition(-total / 2 + pip.width + gap + amp.width / 2, 6);
  rum.setPosition(total / 2 - rum.width / 2, 0).setAngle(3);
  c.add([pip, amp, rum]);
  [pip, amp, rum].forEach((t, i) => scene.tweens.add({ targets: t, y: t.y - 6, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.InOut", delay: i * 180 }));
  // ribbon with the subtitle
  const rib = scene.add.container(0, 78);
  const rg = scene.add.graphics();
  const rw = 360;
  rg.fillStyle(INK, 1); rg.fillTriangle(-rw / 2 - 30, 4, -rw / 2 + 10, -22, -rw / 2 + 10, 30); rg.fillTriangle(rw / 2 + 30, 4, rw / 2 - 10, -22, rw / 2 - 10, 30);
  rg.fillStyle(0x5a3fb0, 1); rg.fillTriangle(-rw / 2 - 22, 4, -rw / 2 + 10, -16, -rw / 2 + 10, 24); rg.fillTriangle(rw / 2 + 22, 4, rw / 2 - 10, -16, rw / 2 - 10, 24);
  chunk(rg, rw, 50, UI.purple, false, 14);
  rib.add([rg, text(scene, 0, -3, "Toy Factory Escape", 28, UI.gold, "700")]);
  c.add(rib);
  (c as unknown as { w: number }).w = Math.max(total, rw + 60);
  return c;
}

/** A big round glossy play button that gently pulses. */
function playButton(scene: Phaser.Scene, onClick: () => void) {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  const r = 58;
  const draw = (p: boolean) => {
    const o = p ? 6 : 0;
    g.clear();
    g.fillStyle(0x000000, 0.3); g.fillCircle(3, 12, r + 6);
    g.fillStyle(INK, 1); g.fillCircle(0, 4, r + 6);
    g.fillStyle(0x1f8a48, 1); g.fillCircle(0, 8, r);
    g.fillStyle(UI.green, 1); g.fillCircle(0, o, r);
    g.fillStyle(0xffffff, 0.3); g.fillEllipse(-4, -r * 0.42 + o, r * 1.3, r * 0.6);
    g.fillStyle(INK, 1); g.fillTriangle(-r * 0.3, -r * 0.48 + o, -r * 0.3, r * 0.48 + o, r * 0.52, o);
    g.fillStyle(0xffffff, 1); g.fillTriangle(-r * 0.2, -r * 0.33 + o, -r * 0.2, r * 0.33 + o, r * 0.36, o);
  };
  draw(false);
  c.add(g);
  c.setSize(r * 2 + 12, r * 2 + 12).setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => draw(true));
  c.on("pointerout", () => draw(false));
  c.on("pointerup", () => { draw(false); audio.unlock(); audio.play("click"); onClick(); });
  scene.tweens.add({ targets: c, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  return c;
}

export class TitleScene extends Phaser.Scene {
  constructor() { super("title"); }
  create() {
    this.cameras.main.fadeIn(300, 10, 6, 24);
    const { v, floorY } = backdrop(this, 0.2);
    const ui = this.add.container(0, 0);
    const title = logo(this);
    const play = playButton(this, () => this.scene.start("select"));
    const tip = text(this, 0, 0, "Two toys, one way out. Sneak past the night watch together.", 18, UI.text, "500");
    // separate sound and music switches (dimmed = off)
    const sound = iconButton(this, 0, 0, 22, "sound", () => {
      const st = app.progress.data.settings; st.sfx = !st.sfx; audio.sfxOn = st.sfx; audio.apply(); void app.save();
      sound.setAlpha(st.sfx ? 1 : 0.4);
    });
    const music = iconButton(this, 0, 0, 22, "music", () => {
      const st = app.progress.data.settings; st.music = !st.music; audio.musicOn = st.music; audio.unlock(); audio.apply(); void app.save();
      music.setAlpha(st.music ? 1 : 0.4);
    });
    sound.setAlpha(app.progress.data.settings.sfx ? 1 : 0.4);
    music.setAlpha(app.progress.data.settings.music ? 1 : 0.4);
    ui.add([title, play, tip, sound, music]);
    // the two toys sneaking past a watchman, under the buttons (animated rigs, or sprites)
    const art = hasArt(this);
    const rigs = hasRigs(this);
    const beam = this.add.graphics();
    const lids = this.add.graphics();
    const rumble = art && !rigs ? this.add.image(0, 0, "rumble-idle").setOrigin(0.5, 1) : null;
    const pip = art && !rigs ? this.add.image(0, 0, "pip-idle").setOrigin(0.5, 1) : null;
    const guard = art && !rigs ? this.add.image(0, 0, "watchman-look").setOrigin(0.55, 1).setFlipX(true) : null;
    const R = rigs ? { rumble: new Rig(this, "rumble"), pip: new Rig(this, "pip"), guard: new Rig(this, "watchman"), ra: new RumbleAnim(), pa: new PipAnim(), ga: new GuardAnim() } : null;
    if (R) this.children.bringToTop(lids);
    this.children.bringToTop(ui);
    const fakeChar = (who: 0 | 1): CharState => ({ who, x: 0, y: 0, w: 20, h: 26, rx: 0, ry: 0, vx: 0, vy: 0, grounded: true, face: 1, coyote: 0, jumpBuf: 0, jumpHeld: false, cut: false, kickT: 0, kickCd: 0, pushing: false, inExit: false });
    const fakeS = { status: "play", caught: null } as unknown as WorldState;
    let rigSize = 100, ground = 0;
    let tt = 0;
    const lay = () => {
      const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 700);
      if (R) { rigSize = Math.min(H * 0.3, W * 0.3); ground = floorY() + 1; }
      if (rumble && pip && guard) {
        const ch = Math.min(H * 0.3, W * 0.32);
        const ground = H - Math.max(16, H * 0.04);
        rumble.setScale(ch / rumble.height).setPosition(W * 0.22, ground);
        pip.setScale((ch * 0.5) / pip.height).setPosition(W * 0.22 + ch * 0.05, ground - ch * 0.97);
        guard.setScale(ch / guard.height).setPosition(W * 0.82, ground);
      }
      const ls = Math.min(1, (W - 30) / (title as unknown as { w: number }).w, H / 560);
      title.setPosition(W / 2, H * 0.2 + 10).setScale(ls);
      play.setPosition(W / 2, H * 0.2 + 10 + 200 * ls);
      tip.setPosition(W / 2, H - 24).setWordWrapWidth(W - 40).setFontSize(W < 560 ? 15 : 18);
      sound.setPosition(W - 34, 34); music.setPosition(W - 90, 34);
    };
    lay();
    this.scale.on("resize", lay);
    this.events.once("shutdown", () => this.scale.off("resize", lay));
    this.input.once("pointerdown", () => audio.unlock());
    this.events.on("update", (_t: number, d: number) => {
      v.draw(d / 1000);
      if (R) {
        const dt = Math.min(0.05, d / 1000); tt += dt;
        const W = this.scale.width;
        const f = rigSize / 62;
        const rc = fakeChar(1), pc = fakeChar(0);
        const ctx = (c: CharState, o: CharState, extra: Partial<CharCtx>): CharCtx => ({ c, other: o, s: fakeS, world: null as never, t: tt, dt, loaded: false, rideMoving: false, edge: 0, ...extra });
        const rp = R.ra.pose(ctx(rc, pc, { loaded: true }));
        R.rumble.apply(rp.pose); R.rumble.place(W * 0.22, ground, 1); R.rumble.holder.setScale(R.rumble.holder.scaleX * f, R.rumble.k * f);
        const [hx, hy] = R.rumble.point("head", 505, 178);
        const pp = R.pa.pose(ctx(pc, rc, { rideMoving: true }));
        R.pip.apply(pp.pose); R.pip.place(hx + 6, hy, 1, pp.fx.flip); R.pip.holder.setScale(R.pip.holder.scaleX * f, R.pip.k * f);
        const g = { x: 0, feet: 0, x1: 0, x2: 0, face: -1 as const, mode: "wait" as const, t: 0, wait: 60, turn: 0, rx: 0 };
        const gp = R.ga.pose(g, false, tt, dt);
        R.guard.apply(gp.pose); R.guard.place(W * 0.82, ground, -1, gp.fx.flip); R.guard.holder.setScale(R.guard.holder.scaleX * f, R.guard.k * f);
        // blinking
        lids.clear();
        for (const [rig, amt] of [[R.rumble, rp.fx.blink], [R.pip, pp.fx.blink], [R.guard, gp.fx.blink]] as [Rig, number][]) {
          if (amt <= 0.05) continue;
          const P = RIG_POINTS[rig.name];
          for (const [ex, ey, rx, ry] of P.eyes) {
            const [x, y] = rig.point("head", ex, ey); const k = rig.scaleOf("head") * f; const h = ry * 2 * k * Math.min(1, amt * 1.6);
            lids.fillStyle(P.lid, 1); lids.fillEllipse(x, y - ry * k + h / 2, rx * 2.15 * k, h);
          }
        }
        // the flashlight sweeps just over the toys' heads
        const L = RIG_POINTS.watchman.lens; const [lx, ly] = R.guard.point("armLamp", L[0], L[1]);
        const sweep = Math.sin(tt * 0.9) * 0.05 - 0.44;
        const len = Math.max(200, lx - W * 0.06);
        beam.clear(); beam.fillStyle(0xffd84a, 0.22);
        beam.fillTriangle(lx, ly, lx - len, ly + len * (sweep - 0.12), lx - len, ly + len * (sweep + 0.12));
        return;
      }
      if (!guard) return;
      tt += d / 1000;
      // the flashlight sweeps just over the toys' heads
      const lx = guard.x - guard.displayWidth * 0.48, ly = guard.y - guard.displayHeight * 0.45;
      const sweep = Math.sin(tt * 0.9) * 0.05 - 0.44;
      const len = Math.max(200, guard.x - this.scale.width * 0.08);
      beam.clear(); beam.fillStyle(0xffd84a, 0.22);
      beam.fillTriangle(lx, ly, lx - len, ly + len * (sweep - 0.12), lx - len, ly + len * (sweep + 0.12));
    });
  }
}

export class SelectScene extends Phaser.Scene {
  constructor() { super("select"); }
  create() {
    this.cameras.main.fadeIn(220, 10, 6, 24);
    const { v } = backdrop(this, 0.45);
    this.events.on("update", (_t: number, d: number) => v.draw(d / 1000));
    const n = app.levels.length;
    // header: ribbon title, stars pill, coins pill
    const header = this.add.container(0, 0);
    const hg = this.add.graphics(); chunk(hg, 300, 54, UI.orange, false, 16);
    header.add([hg, text(this, 0, -3, "Choose a level", 30, UI.text, "700")]);
    const pill = (w: number) => { const g = this.add.graphics(); g.fillStyle(INK, 1); g.fillRoundedRect(-w / 2 - 3, -21, w + 6, 42, 21); g.fillStyle(0x3a3474, 1); g.fillRoundedRect(-w / 2, -18, w, 36, 18); return g; };
    const totalBox = this.add.container(0, 0);
    const sg = this.add.graphics(); star(sg, -48, 0, 13);
    const total = text(this, 10, -1, `${app.progress.totalStars()} / ${n * 3}`, 20, UI.gold, "700");
    totalBox.add([pill(130), sg, total]);
    const coinBox = this.add.container(0, 0);
    const coins = text(this, 14, -1, `${app.coins}`, 20, UI.gold, "700");
    const coinBtn = iconButton(this, -62, 0, 20, "coins", () => openCoins(this, () => undefined), UI.orange);
    coinBox.add([pill(130), coins, coinBtn]);
    const back = iconButton(this, 0, 0, 22, "back", () => this.scene.start("title"));
    const items: Phaser.GameObjects.Container[] = [];
    for (let i = 0; i < n; i++) {
      const lv = app.levels[i];
      const open = app.isOpen(i);
      const c = this.add.container(0, 0);
      const g = this.add.graphics();
      const z = zoneOf(lv.id, lv.bonus);
      const col = open ? parseInt(z.block.slice(1), 16) : 0x8a86a8;
      // a toy block: ink outline, darker base, bevel, an embossed corner mark
      chunk(g, 124, 118, col, false, 18);
      g.fillStyle(0xffffff, 0.35); g.fillRoundedRect(-56, -54, 112, 6, 3);
      if (lv.bonus) { g.lineStyle(4, open ? 0xffffff : 0x6a6688, 0.6); g.strokeRoundedRect(-54, -52, 108, 96, 14); }
      c.add(g);
      const dark = "#2a1b38";
      if (lv.bonus) c.add(text(this, 0, -22, "Bonus", 30, open ? UI.gold : "#c9c6dd", "700"));
      else c.add(text(this, 0, -24, `${i + 1}`, 46, open ? UI.text : "#c9c6dd", "700"));
      const name = this.add.text(0, 10, lv.name, { fontFamily: "Fredoka", fontSize: "15px", color: open ? dark : "#5d5878", fontStyle: "600", align: "center" }).setOrigin(0.5);
      c.add(name);
      if (open) {
        const sp = this.add.graphics();
        sp.fillStyle(INK, 0.85); sp.fillRoundedRect(-46, 24, 92, 24, 12);
        const st = app.progress.stars(lv.id);
        for (let k = 0; k < 3; k++) star(sp, -28 + k * 28, 36, 9, k < st ? COLORS.star : 0x5a5394, k < st);
        c.add(sp);
        if (app.progress.data.skipped[lv.id]) c.add(text(this, 0, 60, "skipped", 12, UI.dim, "500"));
        c.setSize(130, 124).setInteractive({ useHandCursor: true });
        c.on("pointerdown", () => c.setScale(c.scaleX * 0.94));
        c.on("pointerout", () => lay());
        c.on("pointerup", () => { audio.unlock(); audio.play("click"); this.scene.start("play", { index: i }); });
      } else if (lv.bonus) {
        // locked bonus: shows the stars it needs
        const lg = this.add.graphics(); lg.fillStyle(INK, 0.85); lg.fillRoundedRect(-40, 24, 80, 24, 12); star(lg, -18, 36, 9); c.add(lg);
        c.add(text(this, 12, 35, `${app.bonusNeed}`, 17, UI.gold, "700"));
      } else {
        const lg = this.add.graphics();
        lg.lineStyle(9, INK, 1); lg.strokeCircle(0, 30, 8); lg.lineStyle(4, 0xd8d4ea, 1); lg.strokeCircle(0, 30, 8);
        lg.fillStyle(INK, 1); lg.fillRoundedRect(-14, 31, 28, 22, 5); lg.fillStyle(0xffc53d, 1); lg.fillRoundedRect(-11, 34, 22, 16, 4);
        lg.fillStyle(INK, 1); lg.fillCircle(0, 41, 3);
        c.add(lg);
      }
      items.push(c);
    }
    const lay = () => {
      const W = this.scale.width, H = this.scale.height;
      const cw = 160, ch = 136;
      // the column count that gives the biggest cards for this screen (portrait phones 2–3, landscape up to 7)
      const top = W < 640 ? 130 : 84;
      let cols = 2, s = 0;
      for (let k = 2; k <= 7; k++) {
        const sk = Math.min(1.15, (W - 20) / (k * cw), (H - top - 20) / (Math.ceil(n / k) * ch));
        if (sk > s + 0.001) { s = sk; cols = k; }
      }
      const rows = Math.ceil(n / cols);
      const narrow = W < 640;
      header.setPosition(W / 2, 40).setScale(narrow ? 0.8 : 1);
      totalBox.setPosition(narrow ? W / 2 - 74 : 120 + 64, narrow ? 92 : 40);
      coinBox.setPosition(narrow ? W / 2 + 74 : W - 90, narrow ? 92 : 40);
      back.setPosition(34, 40);
      items.forEach((c, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const inRow = Math.min(cols, n - row * cols); // a short last row (the bonus card) is centred
        c.setScale(s).setPosition(W / 2 + (col - (inRow - 1) / 2) * cw * s, top + (H - top) / 2 + (row - (rows - 1) / 2) * ch * s);
      });
    };
    lay();
    this.scale.on("resize", lay);
    this.events.once("shutdown", () => this.scale.off("resize", lay));
    const onCoins = (c: number) => coins.setText(`${c}`);
    app.coinListeners.push(onCoins);
    this.events.once("shutdown", () => { app.coinListeners = app.coinListeners.filter((f) => f !== onCoins); });
    if (platform.env !== "portal" && app.sw.unlock) total.setText(`${app.progress.totalStars()} / ${n * 3}*`);
  }
}
