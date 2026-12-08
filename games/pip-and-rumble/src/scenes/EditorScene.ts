// Level editor (?edit): paint tiles, place objects, link buttons, test-play to record a solve,
// export/import JSON in the same format as src/levels/levels.json.
// The working level is kept in the browser (localStorage) between visits.
import Phaser from "phaser";
import { World } from "../sim/world";
import { TILE, type LevelDef } from "../sim/types";
import { replay } from "../sim/tape";
import { WorldView } from "../render/view";
import { app } from "../game/app";
import { button, text, toast, UI } from "../ui/ui";

type Tool = "wall" | "shelf" | "glass" | "switch" | "erase" | "pip" | "rumble" | "exit" | "star" | "door" | "break" | "box" | "big" | "button" | "heavy" | "lift" | "guard" | "link";
const TOOLS: [Tool, string][] = [
  ["wall", "Wall"], ["shelf", "Shelf"], ["glass", "Glass"], ["erase", "Erase"], ["pip", "Pip"], ["rumble", "Rumble"], ["exit", "Exit"], ["star", "Star"], ["door", "Gate"],
  ["break", "Cartons"], ["box", "Crate"], ["big", "Big crate"], ["button", "Button"], ["heavy", "Heavy btn"], ["switch", "Switch"], ["lift", "Lift"], ["guard", "Watchman"], ["link", "Link"],
];
const STORE = "pip-and-rumble:editor";

export function blankLevel(): LevelDef {
  const tiles = Array.from({ length: 17 }, (_, y) => (y === 0 || y >= 15 ? "#".repeat(30) : "#" + ".".repeat(28) + "#"));
  return { id: "NEW", name: "New level", tiles, spawns: { small: [2, 14], big: [4, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 }, stars: [], hint: "Write a hint.", solve: [] };
}

export class EditorScene extends Phaser.Scene {
  private lv!: LevelDef;
  private view!: WorldView;
  private tool: Tool = "wall";
  private size = 3;
  private pending: { kind: "guard" | "lift" | "link"; x: number; y: number; ref?: number } | null = null;
  private overlay!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private toolBtns: { t: Tool; b: ReturnType<typeof button> }[] = [];
  private painting: false | "add" | "erase" = false;
  private sizeText!: Phaser.GameObjects.Text;

  constructor() { super("editor"); }

  create(data: { level?: LevelDef; recorded?: LevelDef["solve"] } = {}) {
    data = data ?? {};
    this.lv = data.level ?? this.loadLocal() ?? JSON.parse(JSON.stringify(app.levels[0]));
    if (data.recorded) {
      this.lv.solve = data.recorded;
      const r = replay(this.lv, this.lv.solve);
      this.saveLocal();
      this.time.delayedCall(50, () => toast(this, r.status === "won" ? `Solve recorded ✓ (${(r.frame / 60).toFixed(1)} s, ${r.stars}/3 stars)` : "Recorded, but the replay did not win: check the level", 3500));
    }
    this.view = new WorldView(this, new World(this.lv), app.sw.flat);
    this.overlay = this.add.graphics();
    this.view.root.add(this.overlay);
    this.buildUi();
    this.refresh();
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => { if (this.painting && p.isDown) this.paintAt(p); });
    this.input.on("pointerup", () => { if (this.painting) { this.painting = false; this.changed(); } });
    this.scale.on("resize", this.layout, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
    this.events.on("update", (_t: number, d: number) => this.view.draw(d / 1000));
    this.layout();
  }

  private loadLocal(): LevelDef | null { try { const s = localStorage.getItem(STORE); return s ? JSON.parse(s) : null; } catch { return null; } }
  private saveLocal() { try { localStorage.setItem(STORE, JSON.stringify(this.lv)); } catch { /* ignore */ } }

  private buildUi() {
    TOOLS.forEach(([t, label]) => {
      const b = button(this, 0, 0, 96, 34, label, () => { this.tool = t; this.pending = null; this.refreshTools(); }, UI.grey, 14);
      this.toolBtns.push({ t, b });
    });
    this.sizeText = text(this, 0, 0, "", 15);
    const minus = button(this, 0, 0, 34, 34, "−", () => { this.size = Math.max(1, this.size - 1); this.refreshTools(); }, UI.grey, 18);
    const plus = button(this, 0, 0, 34, 34, "+", () => { this.size = Math.min(8, this.size + 1); this.refreshTools(); }, UI.grey, 18);
    const actions: [string, () => void, number][] = [
      ["▶ Test & record", () => this.test(), UI.green],
      ["Load level…", () => this.loadPick(), UI.blue],
      ["New", () => { this.lv = blankLevel(); this.changed(); }, UI.blue],
      ["Name / hint", () => { const n = prompt("Level name", this.lv.name); if (n) this.lv.name = n; const h = prompt("Hint (first, free)", this.lv.hint); if (h) this.lv.hint = h; const id = prompt("Id (e.g. L09)", this.lv.id); if (id) this.lv.id = id; this.changed(false); }, UI.blue],
      ["Export JSON", () => this.exportJson(), UI.orange],
      ["Import JSON", () => this.importJson(), UI.orange],
      ["Play game", () => { location.search = ""; }, UI.grey],
    ];
    const acts = actions.map(([l, f, c]) => button(this, 0, 0, 150, 36, l, f, c, 15));
    this.status = text(this, 0, 0, "", 14, UI.dim, "500").setOrigin(0, 0.5);
    (this as unknown as { extra: unknown }).extra = { minus, plus, acts };
    this.refreshTools();
  }

  private refreshTools() {
    this.toolBtns.forEach(({ t, b }) => { b.setAlpha(t === this.tool ? 1 : 0.65); b.setScale(t === this.tool ? 1.06 : 1); });
    this.sizeText.setText(`Size ${this.size}`);
    const help: Record<Tool, string> = {
      wall: "Click/drag: wall. Right-drag: erase.", shelf: "Click/drag: one-way shelf (jump up through it).", glass: "Click/drag: glass (solid, but watchmen see through it).",
      switch: "Click: floor switch (flips each time a toy or crate steps on it). Link it like a button.", erase: "Click: remove tile or object.",
      pip: "Click: Pip start (feet tile).", rumble: "Click: Rumble start (feet tile).", exit: "Click: exit (3×2) top-left.", star: "Click: add a star (3 per level).",
      door: "Click: gate, Size = height. Link it to a button.", break: "Click: cracked carton wall, Size = height.", box: "Click: crate.", big: "Click: big crate (2×2) top-left.",
      button: "Click: button on the floor tile row above the floor.", heavy: "Click: heavy button (Rumble or big crate).", lift: "Click rest position (left end), then the top row it rises to. Size = width.",
      guard: "Click start, then end of the patrol (same tile = stands and turns every 3 s).", link: "Click a button or switch, then a gate or lift to link / unlink.",
    };
    this.status?.setText(`${help[this.tool]}  ·  ${this.lv.name} (${this.lv.id})  ·  solve: ${this.lv.solve.length ? `${this.lv.solve.length} inputs` : "none — test & win to record"}`);
  }

  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const panelW = 330;
    const s = Math.min((W - panelW - 20) / (30 * TILE), (H - 40) / (17 * TILE));
    this.view.root.setScale(s).setPosition(10, 10);
    const px = 10 + 30 * TILE * s + 14;
    this.toolBtns.forEach(({ b }, i) => b.setPosition(px + 50 + (i % 3) * 102, 30 + Math.floor(i / 3) * 42));
    const ex = (this as unknown as { extra: { minus: Phaser.GameObjects.Container; plus: Phaser.GameObjects.Container; acts: Phaser.GameObjects.Container[] } }).extra;
    const sy = 30 + Math.ceil(TOOLS.length / 3) * 42;
    ex.minus.setPosition(px + 20, sy); this.sizeText.setPosition(px + 80, sy); ex.plus.setPosition(px + 140, sy);
    ex.acts.forEach((b, i) => b.setPosition(px + 78 + (i % 2) * 158, sy + 50 + Math.floor(i / 2) * 44));
    this.status.setPosition(10, 17 * TILE * s + 26).setWordWrapWidth(W - 20);
  }

  private tileAt(p: Phaser.Input.Pointer): [number, number] | null {
    const r = this.view.root;
    const x = Math.floor((p.x - r.x) / r.scaleX / TILE), y = Math.floor((p.y - r.y) / r.scaleY / TILE);
    if (x < 0 || y < 0 || x >= 30 || y >= 17) return null;
    return [x, y];
  }

  private setTile(x: number, y: number, c: string) {
    if (x <= 0 || x >= 29 || y <= 0 || y >= 16) return; // keep the border
    const row = this.lv.tiles[y].split(""); row[x] = c; this.lv.tiles[y] = row.join("");
  }

  private paintAt(p: Phaser.Input.Pointer) {
    const t = this.tileAt(p); if (!t) return;
    const c = this.painting === "erase" ? "." : this.tool === "shelf" ? "=" : this.tool === "glass" ? "%" : "#";
    this.setTile(t[0], t[1], c);
    this.view.world = new World(this.lv); this.view.rebuild();
  }

  private onDown(p: Phaser.Input.Pointer) {
    const t = this.tileAt(p); if (!t) return;
    const [x, y] = t;
    const lv = this.lv;
    if (p.rightButtonDown()) { this.painting = "erase"; this.paintAt(p); return; }
    switch (this.tool) {
      case "wall": case "shelf": case "glass": this.painting = "add"; this.paintAt(p); return;
      case "erase": this.eraseAt(x, y); break;
      case "pip": lv.spawns.small = [x, y]; break;
      case "rumble": lv.spawns.big = [x, y]; break;
      case "exit": lv.exit = { x, y, w: 3, h: 2 }; break;
      case "star": if (lv.stars.length >= 3) lv.stars.shift(); lv.stars.push({ x, y }); break;
      case "door": (lv.doors ??= []).push({ id: this.newId(), x, y, h: this.size }); break;
      case "break": (lv.breaks ??= []).push({ x, y, h: this.size }); break;
      case "box": (lv.boxes ??= []).push({ x, y }); break;
      case "big": (lv.boxes ??= []).push({ x, y, big: true }); break;
      case "button": (lv.buttons ??= []).push({ x, y, links: [] }); break;
      case "heavy": (lv.buttons ??= []).push({ x, y, heavy: true, links: [] }); break;
      case "switch": (lv.switches ??= []).push({ x, y, links: [] }); break;
      case "lift":
        if (!this.pending || this.pending.kind !== "lift") { this.pending = { kind: "lift", x, y }; this.refreshTools(); this.drawOverlay(); return; }
        (lv.lifts ??= []).push({ id: this.newId(), x: this.pending.x, y: this.pending.y, w: this.size, y2: y }); this.pending = null; break;
      case "guard":
        if (!this.pending || this.pending.kind !== "guard") { this.pending = { kind: "guard", x, y }; this.drawOverlay(); return; }
        (lv.guards ??= []).push(this.pending.x === x ? { x, y: this.pending.y, turn: 3, face: -1 } : { x: this.pending.x, y: this.pending.y, x2: x, face: x > this.pending.x ? 1 : -1, wait: 1.2 }); this.pending = null; break;
      case "link": {
        // sources: buttons, then switches (ref counts on past the buttons)
        const srcs = [...(lv.buttons ?? []), ...(lv.switches ?? [])];
        const bi = srcs.findIndex((b) => b.x === x && b.y === y);
        if (!this.pending) { if (bi >= 0) { this.pending = { kind: "link", x, y, ref: bi }; this.drawOverlay(); } else toast(this, "Click a button or switch first"); return; }
        const id = this.targetAt(x, y);
        if (id) { const b = srcs[this.pending.ref!]; b.links = b.links.includes(id) ? b.links.filter((l) => l !== id) : [...b.links, id]; }
        this.pending = null; break;
      }
    }
    this.changed();
  }

  private targetAt(x: number, y: number): string | null {
    for (const d of this.lv.doors ?? []) if (d.x === x && y >= d.y && y < d.y + d.h) return d.id;
    for (const L of this.lv.lifts ?? []) if (x >= L.x && x < L.x + L.w && (y === L.y || y === L.y2)) return L.id;
    return null;
  }

  private newId() { const used = new Set([...(this.lv.doors ?? []).map((d) => d.id), ...(this.lv.lifts ?? []).map((l) => l.id)]); for (const c of "abcdefghijklmnopqrstuvwxyz") if (!used.has(c)) return c; return `x${used.size}`; }

  private eraseAt(x: number, y: number) {
    const lv = this.lv;
    const hit = (ox: number, oy: number, w = 1, h = 1) => x >= ox && x < ox + w && y >= oy && y < oy + h;
    const before = JSON.stringify(lv);
    lv.stars = lv.stars.filter((s) => !hit(s.x, s.y));
    lv.doors = (lv.doors ?? []).filter((d) => !hit(d.x, d.y, 1, d.h));
    lv.breaks = (lv.breaks ?? []).filter((d) => !hit(d.x, d.y, 1, d.h));
    lv.boxes = (lv.boxes ?? []).filter((b) => !hit(b.x, b.y, b.big ? 2 : 1, b.big ? 2 : 1));
    lv.buttons = (lv.buttons ?? []).filter((b) => !hit(b.x, b.y));
    lv.switches = (lv.switches ?? []).filter((b) => !hit(b.x, b.y));
    lv.lifts = (lv.lifts ?? []).filter((L) => !(hit(L.x, L.y, L.w) || hit(L.x, L.y2, L.w)));
    lv.guards = (lv.guards ?? []).filter((g) => !hit(Math.min(g.x, g.x2 ?? g.x), g.y, Math.abs((g.x2 ?? g.x) - g.x) + 1));
    const ids = new Set([...(lv.doors ?? []).map((d) => d.id), ...(lv.lifts ?? []).map((l) => l.id)]);
    for (const b of [...(lv.buttons ?? []), ...(lv.switches ?? [])]) b.links = b.links.filter((l) => ids.has(l));
    if (JSON.stringify(lv) === before) this.setTile(x, y, ".");
  }

  /** Any change makes the recorded solve stale. */
  private changed(clearSolve = true) {
    if (clearSolve && this.lv.solve.length) { this.lv.solve = []; toast(this, "Level changed: record the solve again", 1500); }
    this.saveLocal();
    this.view.world = new World(this.lv);
    this.view.rebuild();
    this.refresh();
  }

  private refresh() { this.refreshTools(); this.drawOverlay(); }

  private drawOverlay() {
    const g = this.overlay; g.clear();
    g.lineStyle(1, 0xffffff, 0.07);
    for (let x = 0; x <= 30; x++) g.lineBetween(x * TILE, 0, x * TILE, 17 * TILE);
    for (let y = 0; y <= 17; y++) g.lineBetween(0, y * TILE, 30 * TILE, y * TILE);
    const lv = this.lv;
    // links
    g.lineStyle(2, 0x4fc3ff, 0.8);
    for (const b of [...(lv.buttons ?? []), ...(lv.switches ?? [])]) for (const id of b.links) {
      const d = (lv.doors ?? []).find((o) => o.id === id); const L = (lv.lifts ?? []).find((o) => o.id === id);
      const tx = d ? d.x * TILE + 16 : L ? L.x * TILE + (L.w * TILE) / 2 : 0, ty = d ? d.y * TILE + 16 : L ? L.y * TILE : 0;
      g.lineBetween(b.x * TILE + 16, b.y * TILE + 26, tx, ty);
    }
    // lift travel and guard routes
    g.lineStyle(2, 0xffffff, 0.4);
    for (const L of lv.lifts ?? []) g.strokeRect(L.x * TILE, Math.min(L.y, L.y2) * TILE, L.w * TILE, (Math.abs(L.y - L.y2) + 1) * TILE);
    g.lineStyle(3, 0xffe37a, 0.6);
    for (const gd of lv.guards ?? []) g.lineBetween(gd.x * TILE + 16, (gd.y + 1) * TILE - 4, (gd.x2 ?? gd.x) * TILE + 16, (gd.y + 1) * TILE - 4);
    if (this.pending) { g.lineStyle(3, 0x3ddc84, 1); g.strokeRect(this.pending.x * TILE, this.pending.y * TILE, TILE, TILE); }
  }

  private test() {
    const lv = JSON.parse(JSON.stringify(this.lv)) as LevelDef;
    this.saveLocal();
    this.scene.start("play", {
      index: 0, test: lv,
      onTestWin: (solve: LevelDef["solve"]) => this.scene.start("editor", { level: { ...lv, solve }, recorded: solve }),
    });
  }

  private loadPick() {
    const list = app.levels.map((l, i) => `${i + 1}. ${l.name}`).join("\n");
    const n = Number(prompt(`Load which level?\n${list}`, "1"));
    if (n >= 1 && n <= app.levels.length) { this.lv = JSON.parse(JSON.stringify(app.levels[n - 1])); this.changed(false); }
  }

  private exportJson() {
    const json = JSON.stringify(this.lv);
    void navigator.clipboard?.writeText(json).catch(() => undefined);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.lv, null, 1)], { type: "application/json" }));
    a.download = `${this.lv.id}.json`; a.click();
    toast(this, "Downloaded and copied. Put it in src/levels/levels.json (same format).", 3000);
  }

  private importJson() {
    const s = prompt("Paste a level JSON");
    if (!s) return;
    try {
      const lv = JSON.parse(s) as LevelDef;
      if (!Array.isArray(lv.tiles) || !lv.spawns || !lv.exit) throw new Error("not a level");
      this.lv = { ...blankLevel(), ...lv }; this.changed(false);
    } catch (e) { toast(this, `Could not read it: ${(e as Error).message}`); }
  }
}
