// Title and Level Select.
import Phaser from "phaser";
import { World } from "../sim/world";
import { WorldView, COLORS } from "../render/view";
import { app } from "../game/app";
import { audio } from "../game/audio";
import { button, iconButton, text, UI } from "../ui/ui";
import { openCoins } from "./coins";
import { platform } from "../shell/platform";
import { hasArt } from "../render/art";
import { Rig, hasRigs, RIG_POINTS } from "../render/rig";
import { PipAnim, RumbleAnim, GuardAnim, type CharCtx } from "../render/anim";
import type { CharState, WorldState } from "../sim/types";

/** Level 1 drawn behind the menus. */
function backdrop(scene: Phaser.Scene) {
  const w = new World(app.levels[0]);
  for (let i = 0; i < 20; i++) w.step([{ L: false, R: false, J: false, K: false }, { L: false, R: false, J: false, K: false }]);
  const v = new WorldView(scene, w, app.sw.flat);
  v.hideToys = true;
  const shade = scene.add.rectangle(0, 0, 10, 10, 0x070a18, 0.55).setOrigin(0);
  const fit = () => {
    const W = scene.scale.width, H = scene.scale.height;
    const s = Math.max(W / w.W, H / w.H);
    v.root.setScale(s).setPosition((W - w.W * s) / 2, (H - w.H * s) / 2);
    shade.setSize(W, H);
  };
  fit();
  scene.scale.on("resize", fit);
  scene.events.once("shutdown", () => scene.scale.off("resize", fit));
  return { v, fit };
}

export class TitleScene extends Phaser.Scene {
  constructor() { super("title"); }
  create() {
    const { v } = backdrop(this);
    const ui = this.add.container(0, 0);
    const title = text(this, 0, 0, "Pip & Rumble", 64, "#ffffff", "700").setStroke("#0b0f22", 10);
    const sub = text(this, 0, 0, "Toy Factory Escape", 26, "#ffd23f", "600").setStroke("#0b0f22", 6);
    const play = button(this, 0, 0, 240, 70, "▶ Play", () => this.scene.start("select"), UI.green, 32);
    const tip = text(this, 0, 0, "Two toys, one way out. Sneak past the night watch together.", 17, UI.dim, "500");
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
    ui.add([title, sub, play, tip, sound, music]);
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
      if (R) { rigSize = Math.min(H * 0.3, W * 0.32); ground = H - Math.max(16, H * 0.04); }
      if (rumble && pip && guard) {
        const ch = Math.min(H * 0.3, W * 0.32);
        const ground = H - Math.max(16, H * 0.04);
        rumble.setScale(ch / rumble.height).setPosition(W * 0.22, ground);
        pip.setScale((ch * 0.5) / pip.height).setPosition(W * 0.22 + ch * 0.05, ground - ch * 0.97);
        guard.setScale(ch / guard.height).setPosition(W * 0.82, ground);
      }
      title.setPosition(W / 2, H * 0.28).setScale(s); sub.setPosition(W / 2, H * 0.28 + 56 * s).setScale(s);
      play.setPosition(W / 2, H * 0.58); tip.setPosition(W / 2, H * 0.58 + 70).setWordWrapWidth(W - 40);
      sound.setPosition(W - 32, 32); music.setPosition(W - 84, 32);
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
    const { v } = backdrop(this);
    this.events.on("update", (_t: number, d: number) => v.draw(d / 1000));
    const n = app.levels.length;
    const header = text(this, 0, 0, "Choose a level", 34, "#ffffff", "700").setStroke("#0b0f22", 6);
    const total = text(this, 0, 0, `★ ${app.progress.totalStars()} / ${n * 3}`, 22, UI.gold);
    const coins = text(this, 0, 0, `${app.coins} Coins`, 18, UI.gold).setOrigin(1, 0.5);
    const coinBtn = iconButton(this, 0, 0, 20, "coins", () => openCoins(this, () => undefined));
    const back = iconButton(this, 0, 0, 22, "back", () => this.scene.start("title"));
    const items: Phaser.GameObjects.Container[] = [];
    for (let i = 0; i < n; i++) {
      const lv = app.levels[i];
      const open = app.isOpen(i);
      const c = this.add.container(0, 0);
      const g = this.add.graphics();
      const done = app.progress.isDone(lv.id);
      g.fillStyle(0x000000, 0.35); g.fillRoundedRect(-70, -56, 140, 120, 16);
      g.fillStyle(open ? (done ? 0x2f6b55 : UI.panelEdge) : 0x262b44, 1); g.fillRoundedRect(-70, -60, 140, 116, 16);
      if (lv.bonus) { g.lineStyle(3, COLORS.star, open ? 1 : 0.5); g.strokeRoundedRect(-70, -60, 140, 116, 16); }
      else { g.lineStyle(3, open ? 0xffffff : 0x3a4060, open ? 0.35 : 1); g.strokeRoundedRect(-70, -60, 140, 116, 16); }
      c.add(g);
      if (lv.bonus) c.add(text(this, 0, -26, "Bonus", 28, open ? UI.gold : "#8a7a45", "700"));
      else c.add(text(this, 0, -26, `${i + 1}`, 36, open ? "#ffffff" : "#59607f", "700"));
      c.add(text(this, 0, 8, lv.name, 15, open ? "#dfe4ff" : "#59607f", "500"));
      if (open) {
        const sg = this.add.graphics();
        const st = app.progress.stars(lv.id);
        for (let k = 0; k < 3; k++) v.drawStar(sg, -26 + k * 26, 34, 9, k < st ? COLORS.star : 0x1b2038);
        c.add(sg);
        if (app.progress.data.skipped[lv.id]) c.add(text(this, 0, 50, "skipped", 11, UI.dim, "500"));
        c.setSize(140, 116).setInteractive({ useHandCursor: true });
        c.on("pointerup", () => { audio.unlock(); audio.play("click"); this.scene.start("play", { index: i }); });
      } else if (lv.bonus) {
        // locked bonus: shows the stars it needs
        const lg = this.add.graphics(); v.drawStar(lg, -22, 34, 9, 0x8a7a45); c.add(lg);
        c.add(text(this, 10, 34, `${app.bonusNeed}`, 18, "#8a7a45", "700"));
      } else {
        const lg = this.add.graphics(); lg.fillStyle(0x59607f); lg.fillRoundedRect(-9, 26, 18, 14, 3); lg.lineStyle(3, 0x59607f); lg.strokeCircle(0, 26, 6); c.add(lg);
      }
      items.push(c);
    }
    const lay = () => {
      const W = this.scale.width, H = this.scale.height;
      const cw = 160, ch = 136;
      // the column count that gives the biggest cards for this screen (portrait phones 2–3, landscape up to 7)
      let cols = 2, s = 0;
      for (let k = 2; k <= 7; k++) {
        const sk = Math.min(1, (W - 20) / (k * cw), (H - 150) / (Math.ceil(n / k) * ch));
        if (sk > s + 0.001) { s = sk; cols = k; }
      }
      const rows = Math.ceil(n / cols);
      header.setPosition(W / 2, 40); total.setPosition(W / 2, 80);
      back.setPosition(32, 40); coinBtn.setPosition(W - 30, 40); coins.setPosition(W - 58, 40);
      items.forEach((c, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const inRow = Math.min(cols, n - row * cols); // a short last row (the bonus card) is centred
        c.setScale(s).setPosition(W / 2 + (col - (inRow - 1) / 2) * cw * s, 110 + (H - 110) / 2 + (row - (rows - 1) / 2) * ch * s);
      });
    };
    lay();
    this.scale.on("resize", lay);
    this.events.once("shutdown", () => this.scale.off("resize", lay));
    const onCoins = (c: number) => coins.setText(`${c} Coins`);
    app.coinListeners.push(onCoins);
    this.events.once("shutdown", () => { app.coinListeners = app.coinListeners.filter((f) => f !== onCoins); });
    if (platform.env !== "portal" && app.sw.unlock) total.setText(`★ ${app.progress.totalStars()} / ${n * 3} · ?unlock`);
  }
}
