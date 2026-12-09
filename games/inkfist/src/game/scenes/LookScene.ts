import Phaser from "phaser";
import { ATTACK_POSE, POSE, idlePose, HERO_ARM_SCALE, joints, relaxedPose, runPose, type Pose } from "../../core/pose";
import { ENEMIES } from "../../core/data";
import { COL, enemyLook, penOf } from "../draw";
import { drawBow, drawStickman, heroLook, type Face, type Look } from "../stickman";
import { txt } from "../ui";

interface Cell { label: string; pose: (t: number) => Pose; look: (t: number) => Look; bow?: number }

const still = (p: Pose) => () => p;
const hero = (face: Face) => (t: number) => heroLook({ face, time: t, blink: face !== "hurt" && face !== "ko" && t % 3.4 < 0.12 });
const enemy = (id: string, face: Face = "fight") => (t: number) => enemyLook(ENEMIES[id], { face, time: t });

/** Test page (?look): every stickman look and key pose side by side, on paper and on a dark sky. */
export class LookScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private t = 0;
  private rows: { dark: boolean; cells: Cell[] }[] = [];
  private shown: { dark: boolean; cells: Cell[] }[] = [];

  constructor() {
    super("look");
  }

  create() {
    this.cameras.main.setBackgroundColor(COL.paper);
    this.g = this.add.graphics();
    const heroRow: Cell[] = [
      { label: "idle", pose: (t) => idlePose(t), look: hero("fight") },
      { label: "calm walk", pose: (t) => relaxedPose(t), look: hero("calm") },
      { label: "run", pose: (t) => runPose(t * 9, false, false), look: (t) => heroLook({ face: "calm", time: t, wind: 6 }) },
      { label: "jab", pose: still(ATTACK_POSE.jab[1]), look: hero("shout") },
      { label: "uppercut", pose: still(ATTACK_POSE.uppercut[1]), look: hero("shout") },
      { label: "spin kick", pose: still(ATTACK_POSE.spin[1]), look: hero("shout") },
      { label: "sweep", pose: still(ATTACK_POSE.sweep[1]), look: hero("shout") },
      { label: "block", pose: still(POSE.block), look: hero("fight") },
      { label: "hurt high", pose: still(POSE.hurtHigh), look: hero("hurt") },
      { label: "jump", pose: still(POSE.jump), look: hero("fight") },
      { label: "pick up", pose: still(POSE.take), look: hero("fight") },
      { label: "knocked out", pose: still(POSE.getup), look: hero("ko") },
    ];
    const enemyRow: Cell[] = [
      { label: "Inkling", pose: (t) => idlePose(t), look: enemy("brawler") },
      { label: "Inkling punch", pose: still(ATTACK_POSE.e_punch[1]), look: enemy("brawler", "shout") },
      { label: "Quill", pose: still(POSE.draw), look: enemy("archer"), bow: 0.8 },
      { label: "Blot Guard", pose: still(POSE.block), look: enemy("guard") },
      { label: "Guard bash", pose: still(ATTACK_POSE.e_bash[1]), look: enemy("guard", "shout") },
      { label: "Brush Brute", pose: still(ATTACK_POSE.e_smash[0]), look: enemy("brute") },
      { label: "Brute smash", pose: still(ATTACK_POSE.e_smash[1]), look: enemy("brute", "shout") },
      { label: "Ink Warlord", pose: still(POSE.swordIdle), look: enemy("warlord") },
      { label: "Warlord slash", pose: still(ATTACK_POSE.b_slash[1]), look: enemy("warlord", "shout") },
      { label: "Inkling hurt", pose: still(POSE.hurt), look: enemy("brawler", "hurt") },
    ];
    const darkRow: Cell[] = [
      { label: "hero", pose: (t) => idlePose(t), look: hero("fight") },
      { label: "hero run", pose: (t) => runPose(t * 9, false, true), look: (t) => heroLook({ face: "fight", time: t, wind: 6 }) },
      { label: "Inkling", pose: (t) => idlePose(t + 1), look: enemy("brawler") },
      { label: "Quill", pose: still(POSE.draw), look: enemy("archer"), bow: 0.3 },
      { label: "Blot Guard", pose: still(POSE.block), look: enemy("guard") },
      { label: "Brush Brute", pose: (t) => idlePose(t + 2), look: enemy("brute") },
      { label: "Ink Warlord", pose: still(POSE.swordIdle), look: enemy("warlord") },
    ];
    const all = [{ dark: false, cells: heroRow }, { dark: false, cells: enemyRow }, { dark: true, cells: darkRow }];
    // ?look=1, 2 or 3 shows one row, bigger
    const only = Number(new URLSearchParams(location.search).get("look"));
    this.rows = only >= 1 && only <= all.length ? [all[only - 1]] : all;
    this.shown = this.rows;
    this.layout();
    // tap a figure to see it alone, big; tap again to go back
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.shown !== this.rows) { this.shown = this.rows; this.layout(); return; }
      const hit = this.slots.find((s) => p.x >= s.x && p.x < s.x + s.w && p.y >= s.y && p.y < s.y + s.h);
      if (hit) { this.shown = [{ dark: hit.dark, cells: [hit.cell] }]; this.layout(); }
    });
    this.scale.on("resize", () => this.layout());
    this.input.keyboard?.on("keydown-ESC", () => this.scene.start("menu"));
  }

  private labels: Phaser.GameObjects.Text[] = [];
  private slots: { x: number; y: number; w: number; h: number; dark: boolean; cell: Cell }[] = [];
  private bands: { y: number; h: number; dark: boolean }[] = [];
  private k = 40;

  /** Wraps the rows into as many lines as makes the figures biggest on this screen. */
  private layout() {
    for (const l of this.labels) l.destroy();
    this.labels = [];
    const W = this.scale.width, H = this.scale.height - 30;
    const rows = this.shown;
    const longest = Math.max(...rows.map((r) => r.cells.length));
    let best = { k: 0, cols: longest };
    for (let cols = 1; cols <= longest; cols++) {
      const lines = rows.reduce((n, r) => n + Math.ceil(r.cells.length / cols), 0);
      const k = Math.min(W / cols / 1.7, (H / lines - 22) / 2.7);
      if (k > best.k) best = { k, cols };
    }
    const cols = best.cols;
    const lines = rows.reduce((n, r) => n + Math.ceil(r.cells.length / cols), 0);
    const cw = W / cols, ch = H / lines;
    this.k = best.k;
    this.slots = [];
    this.bands = [];
    let line = 0;
    for (const row of rows) {
      row.cells.forEach((cell, i) => {
        const y = 30 + (line + Math.floor(i / cols)) * ch;
        this.slots.push({ x: (i % cols) * cw, y, w: cw, h: ch, dark: row.dark, cell });
      });
      const n = Math.ceil(row.cells.length / cols);
      for (let j = 0; j < n; j++) this.bands.push({ y: 30 + (line + j) * ch, h: ch, dark: row.dark });
      line += n;
    }
    this.labels.push(txt(this, 10, 6, "?look — every stickman look (?look=1, 2, 3: one row; tap: one figure; Esc: menu)", 14, "#1d1b22").setOrigin(0, 0));
    for (const s of this.slots) this.labels.push(txt(this, s.x + s.w / 2, s.y + s.h - 4, s.cell.label, 12, s.dark ? "#efe6d2" : "#1d1b22").setOrigin(0.5, 1));
  }

  update(_t: number, delta: number) {
    this.t += delta / 1000;
    const g = this.g;
    g.clear();
    const pen = penOf(g);
    for (const b of this.bands) {
      if (b.dark) { g.fillStyle(0x3c3d5c, 1); g.fillRect(0, b.y, this.scale.width, b.h); }
      g.fillStyle(b.dark ? 0x2a2b40 : 0xd9ccb0, 1);
      g.fillRect(0, b.y + b.h - 24, this.scale.width, 3);
    }
    for (const s of this.slots) {
      const look = s.cell.look(this.t);
      const ox = s.x + s.w / 2, oy = s.y + s.h - 23;
      const J = joints(s.cell.pose(this.t), 0, 0, 1, look.scale, look.mark === "hero" ? HERO_ARM_SCALE : 1);
      const kk = this.k / Math.max(1, look.scale * 0.95);
      drawStickman(pen, J, look, { ox, oy, k: kk });
      if (s.cell.bow !== undefined) drawBow(pen, { ox, oy, k: kk }, J.handF, 1, s.cell.bow, look.scale, look.line);
    }
  }
}
