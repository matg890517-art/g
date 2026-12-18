import { tester, testerBar } from "../tester";
import Phaser from "phaser";
import { sound, trackForLevel } from "../audio/sound";
import { BOOSTERS, CANDIES } from "../config/rules";
import { Game, starsFor } from "../engine/game";
import { LEVEL_COUNT, levelById } from "../engine/levels";
import type { BlockerKind, ObjectiveDef, Piece, Pos, Step } from "../engine/types";
import { platform } from "../platform/darehop";
import { completeLevel, IN_LEVEL_SLOTS, useBoosterItem, type BoosterSlot } from "../state/progress";
import { store } from "../state/store";
import { iconButton, panel, pressable, ribbon, text, tween, wait } from "../ui/widgets";
import { BaseScene } from "./BaseScene";
import { openPopup } from "./PopupScene";
import { boosterSlot, type SlotView } from "../ui/booster";
import { CANDY_TINT, FxKit, punch, starBurst } from "./fxkit";

const CELL = 128; // board-local cell size (the pack's design cell)
/** Drop acceleration in cells per second squared: a 1-cell drop takes 0.13 s, a full-board drop 0.43 s. */
const GRAVITY_CELLS = 110;

const BLOCKER_FRAME: Record<BlockerKind, string> = { biscuit: "blocker-biscuit", marshmallow: "blocker-marshmallow", chocolate: "blocker-chocolate", donut: "objective-donut-box" };
const BLOCKER_DAMAGED: Record<BlockerKind, string> = { biscuit: "blocker-biscuit-damaged", marshmallow: "blocker-marshmallow-damaged", chocolate: "blocker-chocolate-damaged", donut: "objective-donut-box-damaged" };
const DESTROY_FX: Record<BlockerKind | "licorice", string> = { biscuit: "fx-blocker-destroy-biscuit", chocolate: "fx-blocker-destroy-chocolate", marshmallow: "fx-blocker-destroy-soft", donut: "fx-blocker-destroy-soft", licorice: "fx-blocker-destroy-soft" };
const BLOCKER_TINT: Record<BlockerKind, number> = { biscuit: 0xf2b24c, marshmallow: 0xfff6ee, chocolate: 0x9a5a36, donut: 0xf47b91 };
const COLLECT_FRAME = { drop: "collectible-drop-item", bottle: "collectible-candy-bottle", chick: "collectible-chick" } as const;
const SPECIAL_FRAME = { stripedRow: "special-striped-row", stripedCol: "special-striped-column", bomb: "special-garden-bomb", rainbow: "special-rainbow-sphere" } as const;

export function objectiveFrame(o: ObjectiveDef): string {
  if (o.kind === "color") return CANDIES[o.color].frame;
  if (o.kind === "collect") return COLLECT_FRAME[o.item];
  return o.blocker === "licorice" ? "blocker-licorice-cage" : BLOCKER_FRAME[o.blocker];
}

export interface GameStartData { level: number; preGame?: BoosterSlot[] }

/** Screen 05 — Gameplay. Landscape: HUD left, board centre, boosters + pause right. Portrait: HUD top, board centre, boosters + pause bottom. */
export class GameScene extends BaseScene {
  g!: Game;
  levelId = 1;
  private board!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;
  private pieces = new Map<number, Phaser.GameObjects.Container>();
  private blockers = new Map<number, Phaser.GameObjects.Image>();
  private goalTexts: Phaser.GameObjects.Text[] = [];
  private goalIcons: Phaser.GameObjects.Image[] = [];
  private goalChecks: (Phaser.GameObjects.Image | null)[] = [];
  private movesText!: Phaser.GameObjects.Text;
  private movesBadge!: Phaser.GameObjects.Image;
  private slotObjs: { slot: BoosterSlot; c: Phaser.GameObjects.Container; view: SlotView }[] = [];
  private toast: Phaser.GameObjects.Container | null = null;
  private selected: Pos | null = null;
  private selectFx: Phaser.GameObjects.Sprite | null = null;
  private armed: BoosterSlot | null = null;
  private armedFx: Phaser.GameObjects.Sprite | null = null;
  busy = false;
  ended = false;
  /** Set when the level is won: stars and coins earned. */
  result: { stars: number; coins: number } | null = null;
  private pendingRelayout = false;
  private dragFrom: { pos: Pos; x: number; y: number } | null = null;
  private idleTimer: Phaser.Time.TimerEvent | null = null;
  private boardRect = { x: 0, y: 0, cell: 91 };
  private tileCount = 0;
  private kit!: FxKit;
  private selectGlow: Phaser.GameObjects.Image | null = null;
  private offHost: (() => void)[] = [];
  /** Valid swaps made in this attempt (no break ad after a very short one). */
  movesMade = 0;
  /** "+5 moves" ads used in this attempt. They never change the Coin price. */
  movesAds = 0;
  /** +5 moves arrived while DareHop still paused the game: play starts when it resumes. */
  private startOnResume = false;
  /** The player tapped the board in this attempt: play time runs from then on, outside popups and pauses. */
  private played = false;

  constructor() { super("Game"); }

  init(data: GameStartData) {
    this.levelId = data.level;
    const L = levelById(data.level);
    const pre = data.preGame ?? [];
    this.g = new Game(L, { extraStartMoves: pre.includes("pre1") ? 3 : 0 });
    if (pre.includes("pre2")) this.g.placeStartSpecial("stripedRow");
    if (pre.includes("pre3")) this.g.placeStartSpecial("bomb");
    this.busy = false; this.ended = false; this.selected = null; this.armed = null; this.result = null;
    this.movesMade = 0; this.movesAds = 0; this.startOnResume = false; this.played = false;
  }

  create() {
    sound.setTrack(trackForLevel(this.levelId));
    sound.prefetch("jingleWin"); sound.prefetch("jingleFail");
    this.build();
    platform.event("level_start", { level: this.levelId });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on("pointerup", () => { this.dragFrom = null; });
    this.input.keyboard?.on("keydown-ESC", () => this.pause());
    this.input.keyboard?.on("keydown-P", () => this.pause());
    // Doc: one free undo per level, with no Undo control on the gameplay HUD.
    // So undo has no button: two-finger tap on a touch screen, or the Z key (README).
    this.input.keyboard?.on("keydown-Z", () => this.undo());
    this.offHost = [
      platform.on("pause", () => { if (this.scene.isActive() && !this.ended) { platform.gameplay(false); this.pause(); } }),
      platform.on("resume", () => { if (this.startOnResume) this.resumePlay(); this.startOnResume = false; }),
    ];
    this.events.once("shutdown", () => { for (const off of this.offHost) off(); this.offHost = []; });
    if (this.levelId === 1 && !store.p.tutorialSeen) this.time.delayedCall(250, () => openPopup(this, { kind: "tutorial" }));
  }

  /* ---------------------------------------------------------------- layout */

  build() {
    const P = this.portrait;
    this.pieces.clear(); this.blockers.clear(); this.goalTexts = []; this.goalIcons = []; this.goalChecks = []; this.slotObjs = [];
    this.selectFx = null; this.armedFx = null; this.selectGlow = null; this.toast = null; this.armed = null;
    this.bg("bg-gameplay-soft");
    // HUD
    if (P) {
      panel(this, 540, 237, 996, 236);
      ribbon(this, 231, 205, 394, `Level ${this.levelId}`, 56);
      this.goals(592, 200, 125, 300, 50);
      this.moves(930, 236, 192);
    } else {
      panel(this, 293, 533, 444, 682);
      ribbon(this, 292, 182, 442, `Level ${this.levelId}`, 64);
      this.goals(293, 438, 163, 566, 60);
      this.moves(292, 768, 220);
    }
    // Board
    const cell = P ? 100 : 91;
    const bw = P ? 951 : 866, bh = P ? 1153 : 964;
    const bcx = P ? 540 : 1022, bcy = P ? 990 : 536;
    this.add.nineslice(bcx, bcy, "ui", "board-backing-9slice", bw, bh, 72, 72, 72, 72);
    this.boardRect = { x: bcx - (cell * 9) / 2, y: bcy - (cell * 10) / 2 + (P ? 8 : 0), cell };
    this.board = this.add.container(this.boardRect.x, this.boardRect.y).setScale(cell / CELL);
    for (let r = 0; r < this.g.rows; r++) for (let c = 0; c < this.g.cols; c++) {
      if (!this.g.cells[r][c].exists) continue;
      this.board.add(this.add.image(c * CELL + 64, r * CELL + 64, "cells", (r + c) % 2 ? "board-cell-b" : "board-cell-a"));
    }
    this.tileCount = this.board.length;
    this.syncBoard();
    this.fxLayer = this.add.container(this.boardRect.x, this.boardRect.y).setScale(cell / CELL);
    this.kit = new FxKit(this, this.fxLayer);
    // Boosters + pause
    const slotSize = 163;
    const pos = P ? [[173, 1739], [361, 1739], [550, 1739], [738, 1739]] : [[1690, 307], [1690, 499], [1690, 691], [1690, 883]];
    IN_LEVEL_SLOTS.forEach((slot, i) => this.slot(slot, pos[i][0], pos[i][1], slotSize));
    iconButton(this, P ? 955 : 1805, P ? 1739 : 100, "ui-btn-pause", P ? 138 : 119, () => this.pause());
    this.refreshHud();
    if (tester()) this.buildTesterBar();
    this.startIdle();
    this.time.addEvent({ delay: 260, loop: true, callback: () => this.shimmer() });
    // Drop items: two-frame idle sway (painted alternate pose).
    this.time.addEvent({ delay: 520, loop: true, callback: () => {
      for (const ct of this.pieces.values()) {
        const img = ct.getByName("item") as Phaser.GameObjects.Image | null;
        if (img?.frame.name.startsWith("collectible-drop-item")) img.setFrame(img.frame.name === "collectible-drop-item" ? "collectible-drop-item-sway" : "collectible-drop-item");
      }
    } });
  }

  relayout() {
    if (this.busy) { this.pendingRelayout = true; return; }
    super.relayout();
  }

  private goals(cx: number, iconY: number, size: number, countY: number, fs: number) {
    const objs = this.g.level.objectives;
    const n = objs.length;
    const P = this.portrait;
    const sz = n >= 3 ? size * (P ? 0.82 : 0.72) : size;
    const gap = P ? (n >= 3 ? 125 : 162) : (n >= 3 ? 128 : 198);
    objs.forEach((o, i) => {
      const x = cx + (i - (n - 1) / 2) * gap;
      const icon = this.add.image(x, iconY, "cells", objectiveFrame(o));
      icon.setScale((sz * 1.12) / 128);
      this.goalIcons.push(icon);
      this.goalTexts.push(text(this, x, countY, "", { size: fs, weight: 600, color: "#4a2a22" }));
      this.goalChecks.push(null);
    });
  }

  private moves(x: number, y: number, d: number) {
    this.movesBadge = this.add.image(x, y, "ui", "ui-badge-moves").setScale(d / 143);
    text(this, x, y - d * 0.2, "Moves", { size: d * 0.15, weight: 600, color: "#5a3a2a" });
    this.movesText = text(this, x, y + d * 0.1, "", { size: d * 0.3, weight: 700, color: "#4a2a22" });
  }

  private slot(slot: BoosterSlot, x: number, y: number, size: number) {
    const v = boosterSlot(this, slot, x, y, size);
    pressable(v.c, () => this.onSlot(slot), { w: size, h: size });
    this.slotObjs.push({ slot, c: v.c, view: v });
  }

  refreshHud() {
    this.g.level.objectives.forEach((_, i) => {
      const rem = this.g.objectiveRemaining(i);
      this.goalTexts[i]?.setText(String(rem));
      if (rem === 0 && !this.goalChecks[i] && this.goalIcons[i]) {
        const ic = this.goalIcons[i];
        const chk = this.add.image(ic.x + ic.displayWidth * 0.32, ic.y + ic.displayHeight * 0.3, "ui", "fx-goal-check").setScale(0.5);
        this.goalChecks[i] = chk;
      }
    });
    this.movesText?.setText(String(Math.max(0, this.g.movesLeft)));
    for (const s of this.slotObjs) s.view.setOwned(store.p.boosters[s.slot] ?? 0);
  }

  /* ---------------------------------------------------------------- pieces */

  private cellXY(p: Pos) { return { x: p.c * CELL + 64, y: p.r * CELL + 64 }; }
  private bkey(p: Pos) { return p.r * 100 + p.c; }

  private makePiece(pc: Piece, p: Pos): Phaser.GameObjects.Container {
    const { x, y } = this.cellXY(p);
    const kids: Phaser.GameObjects.GameObject[] = [];
    if (pc.collect) {
      kids.push(this.add.image(0, 0, "cells", "marker-collectible-halo"));
      const img = this.add.image(0, 0, "cells", COLLECT_FRAME[pc.collect]).setScale(0.86);
      kids.push(img);
      img.setName("item");
    } else if (pc.special) {
      kids.push(this.add.image(0, 0, "cells", SPECIAL_FRAME[pc.special]));
    } else {
      kids.push(this.add.image(0, 0, "cells", CANDIES[pc.color!].frame));
      const sh = this.add.sprite(0, 0, "cells", `${CANDIES[pc.color!].frame}-shimmer-00`).setVisible(false);
      sh.setName("shimmer");
      kids.push(sh);
    }
    if (pc.cage) { const cg = this.add.image(0, 0, "cells", pc.cage >= 2 ? "blocker-licorice-cage" : "blocker-licorice-cage-damaged"); cg.setName("cage"); kids.push(cg); }
    const ct = this.add.container(x, y, kids);
    ct.setData("piece", pc);
    this.board.add(ct);
    this.pieces.set(pc.id, ct);
    return ct;
  }

  /** Rebuilds every piece and blocker sprite from the engine state. */
  syncBoard() {
    for (const s of this.pieces.values()) s.destroy();
    for (const s of this.blockers.values()) s.destroy();
    this.pieces.clear(); this.blockers.clear();
    for (let r = 0; r < this.g.rows; r++) for (let c = 0; c < this.g.cols; c++) {
      const cell = this.g.cells[r][c];
      if (cell.blocker) {
        const { x, y } = this.cellXY({ r, c });
        const img = this.add.image(x, y, "cells", cell.blocker.hp >= 2 ? BLOCKER_FRAME[cell.blocker.kind] : BLOCKER_DAMAGED[cell.blocker.kind]);
        this.board.add(img);
        this.blockers.set(this.bkey({ r, c }), img);
      }
      if (cell.piece) this.makePiece(cell.piece, { r, c });
    }
  }

  private fx(anim: string, p: Pos | { x: number; y: number }, scale = 2, layer?: Phaser.GameObjects.Container) {
    const xy = "r" in p ? this.cellXY(p) : p;
    const s = this.add.sprite(xy.x, xy.y, "cells").setScale(scale);
    (layer ?? this.fxLayer).add(s);
    s.play(anim);
    s.once("animationcomplete", () => s.destroy());
    return s;
  }

  private shimmer() {
    if (this.busy || this.pieces.size === 0) return;
    const list = [...this.pieces.values()];
    const ct = list[Math.floor(Math.random() * list.length)];
    const sh = ct.getByName("shimmer") as Phaser.GameObjects.Sprite | null;
    const pc = ct.getData("piece") as Piece;
    if (!sh || pc.color === undefined || sh.visible) return;
    sh.setVisible(true).play(`${CANDIES[pc.color].frame}-shimmer`);
    this.time.delayedCall(430, () => { if (sh.active) sh.stop().setVisible(false); });
  }

  /* ----------------------------------------------------------------- input */

  private toCell(px: number, py: number): Pos | null {
    const { x, y, cell } = this.boardRect;
    const c = Math.floor((px - x) / cell), r = Math.floor((py - y) / cell);
    if (r < 0 || r >= this.g.rows || c < 0 || c >= this.g.cols) return null;
    return { r, c };
  }

  private onDown(p: Phaser.Input.Pointer) {
    sound.unlock();
    if (this.busy || this.ended) return;
    this.played = true;
    platform.gameplay(true); // the first tap of the attempt (DareHop is told only when it changes)
    if (this.twoFingers()) { this.dragFrom = null; this.clearSelection(); this.undo(); return; }
    const pos = this.toCell(p.x, p.y);
    if (!pos) return;
    this.bumpIdle();
    if (this.armed) { void this.applyBooster(pos); return; }
    if (!this.g.movable(pos)) { this.clearSelection(); return; }
    if (this.selected && Math.abs(this.selected.r - pos.r) + Math.abs(this.selected.c - pos.c) === 1) {
      const a = this.selected;
      this.clearSelection();
      void this.trySwap(a, pos);
      return;
    }
    this.select(pos);
    this.dragFrom = { pos, x: p.x, y: p.y };
  }

  /** True while two touch points are down at once (the undo gesture). */
  private twoFingers(): boolean {
    const ps = [this.input.pointer1, this.input.pointer2].filter((q) => q && q.isDown && q.wasTouch);
    return ps.length === 2;
  }

  /** Swipe support: dragging a piece toward a neighbour swaps them. */
  private onMove(p: Phaser.Input.Pointer) {
    if (!this.dragFrom || !p.isDown || this.busy) return;
    const dx = p.x - this.dragFrom.x, dy = p.y - this.dragFrom.y;
    const th = this.boardRect.cell * 0.4;
    if (Math.abs(dx) < th && Math.abs(dy) < th) return;
    const from = this.dragFrom.pos;
    const to = Math.abs(dx) > Math.abs(dy) ? { r: from.r, c: from.c + Math.sign(dx) } : { r: from.r + Math.sign(dy), c: from.c };
    this.dragFrom = null;
    this.clearSelection();
    if (this.g.inBounds(to)) void this.trySwap(from, to);
  }

  private select(pos: Pos) {
    this.clearSelection();
    this.selected = pos;
    sound.play("select");
    const { x, y } = this.cellXY(pos);
    this.selectFx = this.add.sprite(x, y, "cells").setScale(2);
    this.board.addAt(this.selectFx, this.tileCount); // above the tiles, below the pieces
    this.selectFx.play("fx-select");
    const sel = this.g.piece(pos);
    const tint = sel?.color !== undefined ? CANDY_TINT[sel.color] : 0xffffff;
    this.selectGlow = this.add.image(x, y, "svg-glow").setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75).setAlpha(0.7);
    this.board.addAt(this.selectGlow, this.tileCount);
    this.tweens.add({ targets: this.selectGlow, scale: 0.95, alpha: 0.45, duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    const ct = this.pieceAt(pos);
    if (ct) this.tweens.add({ targets: ct, scale: 1.1, duration: 120, yoyo: true });
  }

  private clearSelection() {
    this.selected = null;
    this.selectFx?.destroy();
    this.selectFx = null;
    this.selectGlow?.destroy();
    this.selectGlow = null;
  }

  private pieceAt(p: Pos) { const pc = this.g.piece(p); return pc ? this.pieces.get(pc.id) : undefined; }

  /* ----------------------------------------------------------------- moves */

  async trySwap(a: Pos, b: Pos) {
    if (this.busy || this.ended) return;
    const res = this.g.swap(a, b);
    if (!res.steps.length) return;
    this.busy = true;
    if (res.valid) { this.movesMade++; this.movesText.setText(String(this.g.movesLeft)); this.fxMoves(); }
    await this.play(res.steps);
    this.busy = false;
    await this.afterMove();
  }

  private fxMoves() {
    const s = this.add.sprite(this.movesBadge.x, this.movesBadge.y, "ui").setScale(this.movesBadge.displayWidth * 1.3 / 160);
    s.play("fx-move-update"); s.once("animationcomplete", () => s.destroy());
    this.tweens.add({ targets: this.movesText, scale: 1.18, duration: 110, yoyo: true });
  }

  /** Plays engine steps in order. */
  async play(steps: Step[]) {
    for (const s of steps) {
      if (s.t === "swap" || s.t === "swapBack") await this.animSwap(s.a, s.b, s.t === "swapBack");
      else if (s.t === "clear") await this.animClear(s);
      else if (s.t === "fall") await this.animFall(s);
      else if (s.t === "collect") await this.animCollect(s);
      else if (s.t === "shuffle") await this.animShuffle(s);
    }
    // Safety: the view always ends exactly on the engine state.
    if (!this.viewMatches() || this.pieces.size !== this.countPieces()) this.syncBoard();
    this.refreshHud();
    if (this.pendingRelayout) { this.pendingRelayout = false; super.relayout(); }
  }

  private async animSwap(a: Pos, b: Pos, back: boolean) {
    // Engine already swapped; sprites are found by position before the swap (a holds b's piece now).
    const pa = this.findSpriteAtCell(a), pb = this.findSpriteAtCell(b);
    const A = this.cellXY(a), B = this.cellXY(b);
    if (!back) sound.play("swap");
    const t: Promise<void>[] = [];
    if (pa) t.push(tween(this, { targets: pa, x: B.x, y: B.y, duration: 140, ease: "Sine.easeInOut" }));
    if (pb) t.push(tween(this, { targets: pb, x: A.x, y: A.y, duration: 140, ease: "Sine.easeInOut" }));
    await Promise.all(t);
    if (back) {
      sound.play("invalid");
      this.fx("fx-invalid-swap", a); this.fx("fx-invalid-swap", b);
      await wait(this, 40);
    }
  }

  private findSpriteAtCell(p: Pos) {
    const { x, y } = this.cellXY(p);
    for (const s of this.pieces.values()) if (Math.abs(s.x - x) < 2 && Math.abs(s.y - y) < 2) return s;
    return undefined;
  }

  private async animClear(s: Extract<Step, { t: "clear" }>) {
    const big = s.activations.length > 0;
    if (s.cascade > 0 && s.matched.length) {
      const cx = s.matched.reduce((a, p) => a + p.c, 0) / s.matched.length, cy = s.matched.reduce((a, p) => a + p.r, 0) / s.matched.length;
      this.fx("fx-cascade", { x: cx * CELL + 64, y: cy * CELL + 64 });
      this.kit.cascade(cx * CELL + 64, cy * CELL + 64, s.cascade);
      sound.play("cascade", s.cascade);
    } else if (s.matched.length) sound.play("match", s.cascade);
    for (const a of s.activations) {
      const { x, y } = this.cellXY(a.pos);
      if (a.kind === "stripedRow") { this.fx("fx-striped-row", { x: 4.5 * CELL, y }, 2); this.kit.beam(4.5 * CELL, y, true, 9.6 * CELL); sound.play("striped"); }
      else if (a.kind === "stripedCol") { this.fx("fx-striped-column", { x, y: 5 * CELL }, 2); this.kit.beam(x, 5 * CELL, false, 10.6 * CELL, 0xa0e8ff); sound.play("striped"); }
      else if (a.kind === "bomb") { this.fx("fx-garden-bomb", { x, y }, 2); this.kit.bomb(x, y); sound.play("bomb"); }
      else {
        this.fx("fx-rainbow-sphere", { x, y }, 2);
        this.kit.rainbow(x, y, a.cells.map((p) => this.cellXY(p)));
        sound.play("rainbow");
        for (const p of a.cells) this.fx("fx-rainbow-target", p);
      }
    }
    for (const r of s.removed) {
      const ct = this.pieces.get(r.id);
      if (r.reason === "match") this.fx("fx-match-clear", r.pos);
      if (r.piece.color !== undefined) { const c = this.cellXY(r.pos); this.kit.match(c.x, c.y, r.piece.color, 1 + Math.min(s.cascade, 4)); }
      if (!ct) continue;
      this.pieces.delete(r.id);
      this.tweens.add({ targets: ct, scale: 0.2, alpha: 0, duration: 150, ease: "Back.easeIn", onComplete: () => ct.destroy() });
    }
    for (const h of s.blockerHits) {
      const img = this.blockers.get(this.bkey(h.pos));
      this.fx(DESTROY_FX[h.kind], h.pos, h.hp > 0 ? 1.4 : 2);
      { const c = this.cellXY(h.pos); this.kit.blocker(c.x, c.y, BLOCKER_TINT[h.kind], h.hp <= 0); }
      sound.play("blocker");
      if (!img) continue;
      if (h.hp > 0) { img.setFrame(BLOCKER_DAMAGED[h.kind]); this.tweens.add({ targets: img, x: img.x + 6, duration: 40, yoyo: true, repeat: 2 }); }
      else { this.blockers.delete(this.bkey(h.pos)); this.tweens.add({ targets: img, scale: 0.3, alpha: 0, duration: 160, onComplete: () => img.destroy() }); }
    }
    for (const h of s.cageHits) {
      const ct = this.pieces.get(h.id);
      const cage = ct?.getByName("cage") as Phaser.GameObjects.Image | null;
      this.fx(DESTROY_FX.licorice, h.pos, h.hp > 0 ? 1.4 : 2);
      { const c = this.cellXY(h.pos); this.kit.blocker(c.x, c.y, 0x7a3a66, h.hp <= 0); }
      sound.play("blocker");
      if (!cage) continue;
      if (h.hp > 0) cage.setFrame("blocker-licorice-cage-damaged");
      else this.tweens.add({ targets: cage, alpha: 0, scale: 1.3, duration: 180, onComplete: () => cage.destroy() });
    }
    this.updateGoals(s.remaining);
    await wait(this, big ? 190 : 120); // short hold so the refill follows the clear closely
    for (const c of s.created) {
      const ct = this.makePiece(c.piece, c.pos);
      ct.setScale(0.2);
      this.fx("fx-special-create", c.pos);
      { const p = this.cellXY(c.pos); this.kit.created(p.x, p.y); }
      sound.play("special");
      this.tweens.add({ targets: ct, scale: 1, duration: 220, ease: "Back.easeOut" });
    }
    if (s.created.length) await wait(this, 120);
  }

  private updateGoals(remaining: number[]) {
    remaining.forEach((rem, i) => {
      const t = this.goalTexts[i];
      if (!t || t.text === String(rem)) return;
      t.setText(String(rem));
      const ic = this.goalIcons[i];
      const f = this.add.sprite(ic.x, ic.y, "ui").setScale(ic.displayWidth * 1.6 / 160);
      f.play("fx-goal-update"); f.once("animationcomplete", () => f.destroy());
      this.tweens.add({ targets: ic, scale: ic.scale * 1.12, duration: 100, yoyo: true });
      if (rem === 0) { sound.play("goal"); starBurst(this, ic.x, ic.y, ic.displayWidth); this.refreshHud(); }
    });
  }

  /**
   * Gravity drop. Every falling piece accelerates at the same rate (one smooth Quad.easeIn tween over
   * its whole path, which is exactly constant acceleration), so pieces in a column keep their spacing
   * and never overlap. New candies enter as a spaced train from above the board and fade in as they
   * cross its top edge. On landing they squash and bounce back.
   */
  private async animFall(s: Extract<Step, { t: "fall" }>) {
    const ACCEL = (GRAVITY_CELLS * CELL) / 1e6; // board units per ms^2
    // Stack new candies of the same column above each other (longest path = spawned first = lowest).
    const trainPos = new Map<number, number>(); // piece id -> place in its column's train
    const perColumn = new Map<number, number>();
    const spawned = s.moves.filter((m) => m.spawned).sort((a, b) => b.path.length - a.path.length);
    for (const m of spawned) { const c = m.path[0].c; const k = perColumn.get(c) ?? 0; trainPos.set(m.id, k); perColumn.set(c, k + 1); }
    let longest = 0;
    for (const m of s.moves) {
      let ct = this.pieces.get(m.id);
      const pts = m.path.map((p) => this.cellXY(p));
      if (m.spawned) {
        const k = trainPos.get(m.id) ?? 0;
        pts[0] = { x: pts[0].x, y: pts[0].y - k * CELL };
      }
      if (!ct || m.spawned) {
        ct?.destroy();
        ct = this.makePiece(m.piece, m.path[m.path.length - 1]);
        ct.setPosition(pts[0].x, pts[0].y).setAlpha(0);
        if (m.path.length > 3) {
          const trail = this.add.sprite(0, 0, "cells").setOrigin(0.5, 0.75).setScale(1.6).setAlpha(0.8);
          ct.addAt(trail, 0);
          trail.play("fx-refill-trail");
          trail.once("animationcomplete", () => trail.destroy());
        }
      } else {
        pts[0] = { x: ct.x, y: ct.y };
      }
      // Path as a polyline with cumulative lengths.
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      const total = cum[cum.length - 1];
      if (total < 1) continue;
      const dur = Math.sqrt((2 * total) / ACCEL);
      const delay = m.path[0].c * 7; // a slight ripple across the columns
      longest = Math.max(longest, dur + delay);
      const top = m.spawned ? (m.path[0].r + 1) * CELL : -Infinity; // board top edge in this column
      const target = ct;
      const prog = { d: 0 };
      this.tweens.add({
        targets: prog, d: total, duration: dur, delay, ease: "Quad.easeIn",
        onUpdate: () => {
          let i = 1;
          while (i < cum.length - 1 && cum[i] < prog.d) i++;
          const seg = cum[i] - cum[i - 1] || 1;
          const t = Math.min(1, Math.max(0, (prog.d - cum[i - 1]) / seg));
          target.x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
          target.y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
          if (m.spawned) target.alpha = Phaser.Math.Clamp((target.y - (top - CELL * 0.55)) / (CELL * 0.55), 0, 1);
        },
        onComplete: () => {
          target.setAlpha(1);
          const end = pts[pts.length - 1];
          target.setPosition(end.x, end.y);
          // Landing: squash, then spring back with a small bounce.
          const hard = Math.min(1, total / (CELL * 4));
          target.setScale(1 + 0.12 * hard, 1 - 0.16 * hard);
          target.y = end.y + 10 * hard;
          this.tweens.add({ targets: target, scaleX: 1, scaleY: 1, y: end.y, duration: 170, ease: "Back.easeOut" });
        },
      });
    }
    await wait(this, longest + 70);
  }

  private async animCollect(s: Extract<Step, { t: "collect" }>) {
    sound.play("collect");
    const flights: Promise<void>[] = [];
    for (const it of s.items) {
      const ct = this.pieces.get(it.id);
      this.fx("fx-collect", it.pos);
      if (!ct) continue;
      this.pieces.delete(it.id);
      const goalIdx = this.g.level.objectives.findIndex((o) => o.kind === "collect" && o.item === it.kind);
      const icon = this.goalIcons[goalIdx];
      const world = this.board.getWorldTransformMatrix().transformPoint(ct.x, ct.y);
      this.board.remove(ct);
      ct.setPosition(world.x, world.y).setScale(this.boardRect.cell / CELL);
      this.add.existing(ct);
      const trail = this.add.particles(0, 0, "svg-flare", { speed: { min: 10, max: 60 }, lifespan: 380, scale: { start: 0.6, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xffd66e, 0xffffff, 0x8edb9d], blendMode: Phaser.BlendModes.ADD, frequency: 18 });
      trail.startFollow(ct);
      this.children.bringToTop(ct);
      flights.push(tween(this, { targets: ct, x: icon?.x ?? world.x, y: icon?.y ?? world.y - 200, scale: 0.4, duration: 520, ease: "Cubic.easeIn" }).then(() => {
        ct.destroy(); trail.stop(); this.time.delayedCall(420, () => trail.destroy());
        if (icon) starBurst(this, icon.x, icon.y, icon.displayWidth * 0.8);
      }));
    }
    await Promise.all(flights);
    this.updateGoals(s.remaining);
  }

  private async animShuffle(s: Extract<Step, { t: "shuffle" }>) {
    sound.play("shuffle");
    this.kit.ring(4.5 * CELL, 5 * CELL, 0xffffff, 6, 520, "svg-rainbow-ring");
    await Promise.all(s.moves.map((m) => {
      const ct = this.pieces.get(m.id);
      if (!ct) return Promise.resolve();
      const to = this.cellXY(m.to);
      return tween(this, { targets: ct, x: to.x, y: to.y, duration: 380, ease: "Cubic.easeInOut" });
    }));
  }

  /* --------------------------------------------------------------- results */

  /** Checks for a win or out of moves (also used by the automated tests after setting state). */
  checkEnd() { return this.afterMove(); }

  private async afterMove() {
    if (this.ended) return;
    if (this.g.isComplete()) { await this.win(); return; }
    if (this.g.movesLeft <= 0) { platform.gameplay(false); openPopup(this, { kind: "outOfMoves" }); }
  }

  private async win() {
    this.ended = true;
    platform.gameplay(false);
    void sound.jingle("win");
    const stars = this.g.stars();
    const coins = completeLevel(store.p, this.levelId, stars);
    store.commit();
    platform.event("level_complete", { level: this.levelId, movesLeft: this.g.movesLeft, stars });
    // Win celebration: bursts across the board before the popup.
    for (let i = 0; i < 14; i++) this.time.delayedCall(i * 40, () => {
      const r = Math.floor(Math.random() * this.g.rows), c = Math.floor(Math.random() * this.g.cols);
      const p = this.cellXY({ r, c });
      this.kit.match(p.x, p.y, i % 6, 2);
    });
    punch(this, 0.003, 200);
    await wait(this, 600);
    this.result = { stars, coins };
    openPopup(this, { kind: "complete" });
  }

  /** Called by the Out of Moves popup when the player takes +5 moves. */
  addMoves(n: number) {
    this.g.addMoves(n);
    this.refreshHud();
    this.fxMoves();
    if (platform.paused) this.startOnResume = true; else this.resumePlay();
  }

  /** Play goes on after a popup or DareHop's pause: play time starts again if the player already played this attempt. */
  resumePlay() {
    if (this.played && !this.ended) platform.gameplay(true);
  }

  pause() {
    if (this.ended || !this.scene.isActive()) return;
    this.startOnResume = false;
    openPopup(this, { kind: "pause" });
  }

  undo() {
    if (this.busy || this.ended || this.armed) return;
    if (!this.g.undo()) {
      this.flashToast(this.g.undosLeft > 0 ? "Make a move first" : "Only one take-back per level");
      return;
    }
    sound.play("shuffle");
    this.syncBoard();
    this.refreshHud();
    this.bumpIdle();
    this.flashToast("Last move taken back");
    platform.event("undo", { level: this.levelId });
  }

  /** A toast that hides itself after a moment. */
  private flashToast(msg: string) {
    this.hideToast();
    this.showToast(msg);
    const t = this.toast;
    this.time.delayedCall(1500, () => { if (this.toast === t) this.hideToast(); });
  }

  /* -------------------------------------------------------------- boosters */

  private onSlot(slot: BoosterSlot) {
    if (this.busy || this.ended) return;
    const owned = store.p.boosters[slot] ?? 0;
    if (owned <= 0) { openPopup(this, { kind: "shop" }); return; }
    const def = BOOSTERS.inLevel[Number(slot.slice(-1)) - 1];
    if (def.effect === "shuffle") { void this.runBooster(slot); return; }
    this.armedFx?.destroy();
    this.hideToast();
    if (this.armed === slot) { this.armed = null; this.armedFx = null; return; }
    this.armed = slot;
    const o = this.slotObjs.find((s) => s.slot === slot)!;
    this.armedFx = this.add.sprite(o.c.x, o.c.y, "cells").setScale(2.2);
    this.armedFx.play("fx-select");
    this.showToast(`${def.name}: ${def.hint.toLowerCase()}`);
    this.clearSelection();
  }

  /** Short instruction above the board while a booster waits for its target. */
  private showToast(msg: string) {
    const P = this.portrait;
    const x = this.boardRect.x + this.boardRect.cell * 4.5;
    const y = P ? 384 : this.boardRect.y - 6;
    const t = text(this, 0, 0, msg, { size: P ? 40 : 34, weight: 600, color: "#4a2a22" });
    const w = t.width + 70, h = P ? 70 : 60, s = h / 108;
    const bg = this.add.nineslice(0, 0, "ui", "ui-pill-counter", w / s, 108, 60, 60, 0, 0).setScale(s);
    this.toast = this.add.container(x, y, [bg, t]).setDepth(20).setAlpha(0);
    this.tweens.add({ targets: this.toast, alpha: 1, y: y + 4, duration: 160 });
  }

  private hideToast() { this.toast?.destroy(); this.toast = null; }

  private async applyBooster(pos: Pos) {
    const slot = this.armed!;
    this.armed = null;
    this.armedFx?.destroy(); this.armedFx = null;
    this.hideToast();
    if (!this.g.cell(pos)?.exists) return;
    await this.runBooster(slot, pos);
  }

  private async runBooster(slot: BoosterSlot, pos?: Pos) {
    const def = BOOSTERS.inLevel[Number(slot.slice(-1)) - 1];
    const res = this.g.useBooster(def.effect, pos);
    if (!res.valid) return;
    useBoosterItem(store.p, slot);
    store.commit();
    platform.event("booster_use", { slot, level: this.levelId });
    this.busy = true;
    if (pos && def.effect !== "clearCell") {
      const { x, y } = this.cellXY(pos);
      if (def.effect === "clearRow") { this.fx("fx-striped-row", { x: 4.5 * CELL, y }, 2); this.kit.beam(4.5 * CELL, y, true, 9.6 * CELL, 0xd9c8ff); sound.play("striped"); }
      else { this.fx("fx-striped-column", { x, y: 5 * CELL }, 2); this.kit.beam(x, 5 * CELL, false, 10.6 * CELL, 0xd9c8ff); sound.play("striped"); }
    } else if (pos) { const c = this.cellXY(pos); this.fx("fx-garden-bomb", pos, 0.9); this.kit.flash(c.x, c.y, 0xa98ae5, 1.6); this.kit.ring(c.x, c.y, 0xa98ae5, 1.4); sound.play("bomb"); }
    await this.play(res.steps);
    this.busy = false;
    this.refreshHud();
    await this.afterMove();
  }

  /* ------------------------------------------------------------------ hint */

  private startIdle() { this.bumpIdle(); }

  private bumpIdle() {
    this.idleTimer?.remove();
    this.idleTimer = this.time.delayedCall(7000, () => {
      if (this.busy || this.ended) return;
      const m = this.g.findMove();
      if (m) for (const p of m) { const ct = this.pieceAt(p); if (ct) this.tweens.add({ targets: ct, scale: 1.12, duration: 260, yoyo: true, repeat: 2 }); }
      this.bumpIdle();
    });
  }

  private countPieces() { let n = 0; for (const row of this.g.cells) for (const c of row) if (c.piece) n++; return n; }

  /* ---------------------------------------------------------------- tester */

  /** Tester mode only (see src/tester.ts): finish, fail or skip a level with one tap. */
  private buildTesterBar() {
    const P = this.portrait;
    const go = (fn: () => void) => () => { if (this.busy || this.ended) return; fn(); };
    testerBar(this, P ? 540 : 960, P ? 1890 : 1046, [
      { label: "Win 3★", onClick: go(() => this.testerWin(3)) },
      { label: "2★", onClick: go(() => this.testerWin(2)) },
      { label: "1★", onClick: go(() => this.testerWin(1)) },
      { label: "Lose", onClick: go(() => { this.g.movesLeft = 0; this.refreshHud(); void this.checkEnd(); }) },
      { label: "+5 moves", onClick: go(() => { this.g.movesLeft += 5; this.refreshHud(); }) },
      { label: "Next ▶", onClick: () => {
        if (this.levelId >= LEVEL_COUNT) return;
        platform.gameplay(false);
        this.scene.stop("Popup");
        this.scene.start("Game", { level: this.levelId + 1 });
      } },
    ], P ? 32 : 26);
  }

  /** Completes every goal, leaving enough moves for the asked number of stars. */
  private testerWin(stars: 1 | 2 | 3) {
    const total = this.g.level.moves;
    let m = stars === 1 ? 0 : total;
    if (stars === 2) { m = 0; while (m < total && starsFor(m, total) < 2) m++; }
    this.g.movesLeft = m;
    this.g.level.objectives.forEach((d, i) => { this.g.progress[i] = d.count; });
    this.refreshHud();
    void this.checkEnd();
  }

  /** For tests: screen position of a cell centre. */
  cellScreen(p: Pos) { const { x, y, cell } = this.boardRect; return { x: x + (p.c + 0.5) * cell, y: y + (p.r + 0.5) * cell }; }

  /** For tests: whether pieces still match the engine. */
  viewMatches(): boolean {
    for (let r = 0; r < this.g.rows; r++) for (let c = 0; c < this.g.cols; c++) {
      const pc = this.g.cells[r][c].piece;
      if (!pc) continue;
      const ct = this.pieces.get(pc.id);
      const { x, y } = this.cellXY({ r, c });
      if (!ct || Math.abs(ct.x - x) > 1 || Math.abs(ct.y - y) > 1) return false;
    }
    return true;
  }
}
