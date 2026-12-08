// Animation gallery (?anim): every animation state of every character, large and live.
// A test tool for checking the rigs; it never runs for players.
import Phaser from "phaser";
import { Rig, hasRigs, RIG_POINTS } from "../render/rig";
import { PipAnim, RumbleAnim, GuardAnim, type CharCtx } from "../render/anim";
import type { CharState, GuardState, WorldState } from "../sim/types";
import { text, UI } from "../ui/ui";

type Who = "pip" | "rumble" | "guard";
interface Cell { who: Who; label: string; rig: Rig; asleep?: Rig; anim: PipAnim | RumbleAnim | GuardAnim; drive: (t: number) => Drive; lids: Phaser.GameObjects.Graphics; bx: number; by: number; t: number }
interface Drive { c?: Partial<CharState>; ctx?: Partial<CharCtx>; status?: WorldState["status"]; g?: Partial<GuardState>; spotted?: boolean; resetEvery?: number }

const loop = (t: number, len: number) => t % len;

export class AnimScene extends Phaser.Scene {
  private cells: Cell[] = [];
  private scaleK = 3;
  constructor() { super("anim"); }

  create() {
    if (!hasRigs(this)) { text(this, 400, 300, "Rigs not loaded", 24); return; }
    this.cameras.main.setBackgroundColor("#1b2140");
    const toy = (who: "pip" | "rumble", label: string, drive: (t: number) => Drive) => this.cells.push({ who, label, rig: new Rig(this, who), anim: who === "pip" ? new PipAnim() : new RumbleAnim(), drive, lids: this.add.graphics(), bx: 0, by: 0, t: 0 });
    const guard = (label: string, drive: (t: number) => Drive) => this.cells.push({ who: "guard", label, rig: new Rig(this, "watchman"), asleep: new Rig(this, "watchmanAsleep"), anim: new GuardAnim(), drive, lids: this.add.graphics(), bx: 0, by: 0, t: 0 });
    for (const who of ["pip", "rumble"] as const) {
      const max = who === "pip" ? 150 : 120, jump = who === "pip" ? 520 : 390;
      toy(who, "idle", () => ({}));
      toy(who, "fidget", () => ({}));
      toy(who, "walk", () => ({ c: { vx: max * 0.45 } }));
      toy(who, "run", () => ({ c: { vx: max } }));
      toy(who, "push", () => ({ c: { vx: max * 0.5, pushing: true } }));
      toy(who, "brake", (t) => { const k = loop(t, 1.2); return { c: { vx: k < 0.7 ? max : Math.max(0, max * (1 - (k - 0.7) / 0.25)) } }; });
      toy(who, "jump", (t) => { const k = loop(t, 1.3); const air = k < 0.75; return { c: { grounded: !air, vy: air ? -jump + (k / 0.75) * jump * 2 : 0, vx: 0 } }; });
      if (who === "rumble") toy(who, "kick", (t) => ({ c: { kickT: Math.max(0, 14 - Math.floor(loop(t, 1.1) * 60)) } }));
      toy(who, who === "pip" ? "box on head" : "holding Pip", () => ({ ctx: { loaded: true } }));
      toy(who, "ledge edge", () => ({ ctx: { edge: 1 } }));
      if (who === "pip") toy(who, "riding Rumble", () => ({ ctx: { rideMoving: true } }));
      toy(who, "caught", (t) => ({ status: "caught", resetEvery: 2.2, c: {} , ctx: {} }));
      toy(who, "in the exit", () => ({ c: { inExit: true } }));
      toy(who, "level won", () => ({ status: "won" }));
    }
    guard("walk", (t) => ({ g: { mode: "walk", x: 200 + loop(t * 46, 400), x1: 0, x2: 9999 } }));
    guard("look", () => ({ g: { mode: "wait" } }));
    guard("turn", (t) => ({ g: { mode: "wait", face: Math.floor(t / 1.6) % 2 ? -1 : 1 } }));
    guard("spots a toy", () => ({ g: { mode: "wait" }, spotted: true }));
    guard("knocked out", (t) => ({ g: { mode: loop(t, 3.5) < 0.8 ? "wait" : "ko" }, resetEvery: 3.5 }));
    // fidgets start right away in the gallery
    (this.cells[1].anim as unknown as { idleT: number }).idleT = 6;
    const ri = this.cells.findIndex((c) => c.who === "rumble" && c.label === "fidget");
    (this.cells[ri].anim as unknown as { idleT: number }).idleT = 6;
    this.cells.forEach((c) => { c.label = `${c.who === "guard" ? "watchman" : c.who}: ${c.label}`; (c as unknown as { txt: Phaser.GameObjects.Text }).txt = text(this, 0, 0, c.label, 15, UI.dim, "500"); });
    text(this, 0, 0, "", 1);
    this.scale.on("resize", this.layout, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
    this.layout();
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const cols = Math.max(3, Math.floor(W / 200)), rows = Math.ceil(this.cells.length / cols);
    const cw = W / cols, ch = Math.max(170, (H - 20) / rows);
    this.scaleK = Math.min(3, ch / 70);
    this.cells.forEach((c, i) => {
      c.bx = (i % cols) * cw + cw / 2; c.by = Math.floor(i / cols) * ch + ch - 34;
      (c as unknown as { txt: Phaser.GameObjects.Text }).txt.setPosition(c.bx, c.by + 18);
    });
  }

  update(_t: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000);
    for (const cell of this.cells) {
      const prevT = cell.t;
      cell.t += dt;
      const d = cell.drive(cell.t);
      if (d.resetEvery && Math.floor(cell.t / d.resetEvery) !== Math.floor(prevT / d.resetEvery)) {
        cell.anim = cell.who === "guard" ? new GuardAnim() : cell.who === "pip" ? new PipAnim() : new RumbleAnim();
      }
      const k = this.scaleK;
      cell.lids.clear();
      if (cell.who === "guard") {
        const g: GuardState = { x: 0, feet: 0, x1: 0, x2: 0, face: 1, mode: "wait", t: 0, wait: 60, turn: 0, rx: 0, ...d.g };
        const r = (cell.anim as GuardAnim).pose(g, !!d.spotted, cell.t, dt);
        const rig = r.fx.asleep ? cell.asleep! : cell.rig;
        cell.rig.setVisible(!r.fx.asleep); cell.asleep!.setVisible(!!r.fx.asleep);
        rig.apply(r.pose); rig.place(cell.bx, cell.by, g.face, r.fx.flip, r.fx.alpha ?? 1);
        rig.holder.setScale(rig.holder.scaleX * k, rig.k * k);
        if (!r.fx.asleep) this.lids(cell, rig, r.fx.blink);
        continue;
      }
      const isPip = cell.who === "pip";
      const c: CharState = { who: isPip ? 0 : 1, x: 0, y: 0, w: isPip ? 20 : 40, h: isPip ? 26 : 56, rx: 0, ry: 0, vx: 0, vy: 0, grounded: true, face: 1, coyote: 0, jumpBuf: 0, jumpHeld: false, cut: false, kickT: 0, kickCd: 0, pushing: false, inExit: false, ...d.c };
      const other = { ...c, who: isPip ? 1 : 0, vx: d.ctx?.rideMoving ? 100 : 0 } as CharState;
      const s = { status: d.status ?? "play", caught: d.status === "caught" ? { guard: 0, who: c.who } : null } as WorldState;
      const ctx: CharCtx = { c, other, s, world: null as never, t: cell.t, dt, loaded: false, rideMoving: false, edge: 0, ...d.ctx };
      const r = (cell.anim as PipAnim).pose(ctx);
      cell.rig.apply(r.pose);
      const lift = c.grounded ? 0 : (isPip ? 70 : 40) * Math.sin(Math.min(1, ((cell.t % 1.3) / 0.75)) * Math.PI);
      cell.rig.place(cell.bx, cell.by - lift * k * 0.5, c.face, r.fx.flip);
      cell.rig.holder.setScale(cell.rig.holder.scaleX * k, cell.rig.k * k);
      this.lids(cell, cell.rig, r.fx.blink);
    }
  }

  private lids(cell: Cell, rig: Rig, amount: number) {
    if (amount <= 0.05) return;
    const P = RIG_POINTS[rig.name];
    for (const [ex, ey, rx, ry] of P.eyes) {
      const [x, y] = rig.point("head", ex, ey);
      const k = rig.scaleOf("head") * this.scaleK;
      const h = ry * 2 * k * Math.min(1, amount * 1.6);
      cell.lids.fillStyle(P.lid, 1); cell.lids.fillEllipse(x, y - ry * k + h / 2, rx * 2.15 * k, h);
    }
  }
}
