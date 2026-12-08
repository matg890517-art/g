/*
 * editor.ts — the ?edit level editor (a test tool: off for real players on DareHop, like every
 * switch). Paint tiles on a 2D grid, set switches and bridges, see the level in 3D beside the
 * panel, Solve (shortest route from the solver), Play it with the normal HUD, and Export it as
 * an entry for src/core/levels.ts (Import reads one back). The draft is kept in the browser.
 */
import "./editor.css";
import { parseLevel, type LevelText } from "../core/parse";
import { move, pieceCells, startState, T, tileAt, type Level, type Move, type Orient } from "../core/rules";
import { solveInfo } from "../core/solver";
import { PAL } from "../render/palette";
import type { World } from "../render/world";
import { blankLevel, cloneText, mapSize, MAX_H, MAX_W, paint, padded, present, readLevelSource, resize, syncDefs, toLevelSource, trim } from "./format";

export interface EditorHost {
  world: World;
  /** Opens the editor screen (the game stops reacting to its own keys). */
  enterEditor(): void;
  /** Plays a level with the normal HUD; `onExit` runs when the player goes back. */
  playTest(level: Level, onExit: () => void): void;
}

const DRAFT_KEY = "tipsy-tower:editor";
const SOLVE_LIMIT = 400_000;
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const TOOLS: { id: string; label: string; key: string }[] = [
  { id: "o", label: "Floor", key: "1" }, { id: ".", label: "Sky", key: "2" }, { id: "~", label: "Ice", key: "3" },
  { id: "@", label: "Start", key: "4" }, { id: "G", label: "Hole", key: "5" }, { id: "S", label: "Switch", key: "6" },
  { id: "B", label: "Bridge", key: "7" }, { id: "*", label: "Split", key: "8" }, { id: "u", label: "Cube 1", key: "9" },
  { id: "v", label: "Cube 2", key: "0" },
];

export class Editor {
  root: HTMLElement;
  text: LevelText;
  level: Level | null = null;
  error = "";
  private tool = "o";
  private swNo = "1";
  private brLetter = "a";
  private history: LevelText[] = [];
  private painting = false;
  private result = "";
  private previewTimer = 0;
  private q = <E extends HTMLElement = HTMLElement>(sel: string) => this.root.querySelector(sel) as E;

  constructor(private host: EditorHost, private levels: LevelText[]) {
    this.text = this.loadDraft() ?? cloneText(levels[0]);
    this.root = document.createElement("div");
    this.root.id = "editor";
    this.root.className = "hidden";
    this.root.innerHTML = this.frame();
    document.body.appendChild(this.root);
    this.bind();
    addEventListener("resize", () => { if (this.isOpen) requestAnimationFrame(() => this.place()); });
  }

  get isOpen() { return !this.root.classList.contains("hidden"); }

  open() {
    this.host.enterEditor();
    this.root.classList.remove("hidden");
    this.render();
    requestAnimationFrame(() => this.place());
  }
  close() { this.root.classList.add("hidden"); }

  // ---------- state ----------
  private set(t: LevelText, remember = true) {
    if (remember) { this.history.push(this.text); if (this.history.length > 200) this.history.shift(); }
    this.text = t;
    this.result = "";
    this.saveDraft();
    this.render();
  }
  private undo() { const t = this.history.pop(); if (t) { this.text = t; this.result = ""; this.saveDraft(); this.render(); } }
  private loadDraft(): LevelText | null {
    try { const s = localStorage.getItem(DRAFT_KEY); return s ? readLevelSource(s) : null; } catch { return null; }
  }
  private saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(this.text)); } catch { /* private mode: no draft */ } }

  private compile(): Level | null {
    try { this.level = parseLevel(this.text); this.error = ""; } catch (e) { this.level = null; this.error = (e as Error).message.replace(/^level \d+: /, ""); }
    return this.level;
  }

  // ---------- layout ----------
  private frame() {
    const tools = TOOLS.map((t) => `<button class="tool" data-tool="${t.id}" title="${t.label} (${t.key})"><i class="sw-${t.id === "." ? "sky" : t.id === "*" ? "split" : t.id}"></i>${t.label}</button>`).join("");
    const pick = (cls: string, items: string[]) => items.map((c) => `<button class="${cls}" data-v="${c}">${c}</button>`).join("");
    return `
      <header>
        <b>Level editor</b>
        <select id="ed-load" aria-label="Load a level"><option value="">Load…</option><option value="new">New level</option>${this.levels.map((l, i) => `<option value="${i}">${l.id}. ${esc(l.name)}</option>`).join("")}</select>
        <button class="ebtn" data-e="undo" title="Undo (Ctrl+Z)">Undo</button>
        <button class="ebtn" data-e="trim" title="Remove empty sky around the map">Trim</button>
      </header>
      <div class="tools">${tools}</div>
      <div class="sub" id="ed-sw-pick">Switch ${pick("swn", [..."123456789"])}</div>
      <div class="sub" id="ed-br-pick">Bridge ${pick("brl", [..."abcdefgh"])}</div>
      <div id="ed-grid"></div>
      <div class="fields">
        <label>Name <input id="ed-name" maxlength="24"></label>
        <label class="short">No. <input id="ed-id" type="number" min="0" max="99"></label>
        <label class="wide">Tip <input id="ed-tip" maxlength="90"></label>
        <label class="short">W <input id="ed-w" type="number" min="3" max="${MAX_W}"></label>
        <label class="short">H <input id="ed-h" type="number" min="3" max="${MAX_H}"></label>
        <label class="short">Start <select id="ed-start"><option value="S">standing</option><option value="X">lying →</option><option value="Y">lying ↓</option></select></label>
      </div>
      <div id="ed-defs"></div>
      <div class="actions">
        <button class="ebtn main" data-e="solve">Solve</button>
        <button class="ebtn main" data-e="play">Play</button>
        <button class="ebtn" data-e="export">Export</button>
        <button class="ebtn" data-e="import">Import</button>
      </div>
      <div id="ed-status"></div>
      <div id="ed-io" class="hidden">
        <textarea id="ed-text" spellcheck="false"></textarea>
        <div class="actions"><button class="ebtn main" data-e="io-ok"></button><button class="ebtn" data-e="io-close">Close</button></div>
      </div>`;
  }

  /** Puts the 3D preview beside the panel (landscape) or above it (portrait). */
  private place() {
    const r = this.root.getBoundingClientRect();
    const portrait = innerHeight > innerWidth;
    this.host.world.setInsets(portrait ? { top: 8, bottom: innerHeight - r.top + 8, left: 0, right: 0 } : { top: 8, bottom: 8, left: r.right + 8, right: 0 });
    this.render(false);
  }

  // ---------- drawing the panel ----------
  render(preview = true) {
    const t = this.text, { w, h } = mapSize(t);
    const rows = padded(t);
    this.compile();
    // colours: a switch gets the colour of its order on the map (as in the game); a bridge the colour of the first switch that names it
    const order: string[] = [];
    for (const ch of rows.join("")) if (/[1-9]/.test(ch) && !order.includes(ch)) order.push(ch);
    const swCol = (k: string) => hex(PAL.switchColors[order.indexOf(k) % PAL.switchColors.length]);
    const brCol = (c: string) => { const k = order.find((s) => (t.sw?.[s] ?? "").split(/\s+/)[2]?.includes(c)); return k ? swCol(k) : "#8c5a2e"; };
    const open = t.open ?? "";
    const panelW = Math.max(220, this.root.clientWidth - 28);
    const cell = Math.max(16, Math.min(34, Math.floor(panelW / w)));
    const grid = this.q("#ed-grid");
    grid.style.gridTemplateColumns = `repeat(${w}, ${cell}px)`;
    grid.style.setProperty("--cell", `${cell}px`);
    let html = "";
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      let cls = "c", style = "", label = "";
      if (ch === "o") cls += " floor";
      else if (ch === "~") cls += " ice";
      else if (ch === "@") { cls += " floor start"; label = "▲"; }
      else if (ch === "G") { cls += " goal"; }
      else if (ch === "*") { cls += " split"; label = "◎"; }
      else if (ch === "u" || ch === "v") { cls += " floor cube"; label = ch === "u" ? "1" : "2"; }
      else if (/[1-9]/.test(ch)) { const heavy = (t.sw?.[ch] ?? "").startsWith("heavy"); cls += ` floor switch${heavy ? " heavy" : ""}`; style = `--k:${swCol(ch)}`; label = ch; }
      else if (/[a-h]/.test(ch)) { cls += ` bridge${open.includes(ch) ? "" : " closed"}`; style = `--k:${brCol(ch)}`; label = ch; }
      html += `<div class="${cls}" data-x="${x}" data-y="${y}"${style ? ` style="${style}"` : ""}>${label}</div>`;
    }
    grid.innerHTML = html;

    // tool buttons
    this.root.querySelectorAll<HTMLElement>(".tool").forEach((b) => b.classList.toggle("on", b.dataset.tool === this.tool));
    this.root.querySelectorAll<HTMLElement>(".swn").forEach((b) => b.classList.toggle("on", b.dataset.v === this.swNo));
    this.root.querySelectorAll<HTMLElement>(".brl").forEach((b) => b.classList.toggle("on", b.dataset.v === this.brLetter));
    this.q("#ed-sw-pick").classList.toggle("hidden", this.tool !== "S");
    this.q("#ed-br-pick").classList.toggle("hidden", this.tool !== "B");

    // fields (only when they aren't being typed in)
    const setVal = (id: string, v: string) => { const el = this.q<HTMLInputElement>(id); if (document.activeElement !== el) el.value = v; };
    setVal("#ed-name", t.name); setVal("#ed-id", String(t.id)); setVal("#ed-tip", t.tip ?? "");
    setVal("#ed-w", String(w)); setVal("#ed-h", String(h)); setVal("#ed-start", t.start ?? "S");

    // switch and bridge definitions
    const { switches, bridges } = present(t);
    const sel = (k: string, part: number, opts: string[]) => `<select data-def="${k}" data-part="${part}">${opts.map((o) => `<option${(t.sw?.[k] ?? "").split(/\s+/)[part] === o ? " selected" : ""}>${o}</option>`).join("")}</select>`;
    const defs = switches.map((k) => `<div class="def"><span class="dot" style="background:${swCol(k)}">${k}</span>${sel(k, 0, ["soft", "heavy"])}${sel(k, 1, ["toggle", "open", "close"])}<label>bridges <input data-def="${k}" data-part="2" value="${esc((t.sw?.[k] ?? "").split(/\s+/)[2] ?? "")}" maxlength="8"></label></div>`).join("");
    const opens = bridges.length ? `<div class="def">Open at start: ${bridges.map((c) => `<label class="chk"><input type="checkbox" data-open="${c}"${open.includes(c) ? " checked" : ""}>${c}</label>`).join("")}</div>` : "";
    const defsEl = this.q("#ed-defs");
    if (!defsEl.contains(document.activeElement)) defsEl.innerHTML = defs + opens;

    this.status();
    if (preview) this.preview();
  }

  private status() {
    const el = this.q("#ed-status");
    if (this.error) { el.className = "bad"; el.textContent = `Not playable yet: ${this.error}.`; return; }
    el.className = this.result.startsWith("No route") ? "bad" : "";
    el.innerHTML = this.result || `${this.text.best ? `Best in file: ${this.text.best} moves. ` : ""}Press Solve to check the route.`;
  }

  /** Rebuilds the 3D preview (a little after the last change, so dragging stays smooth). */
  private preview() {
    clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => {
      if (!this.isOpen) return;
      if (this.level) { this.host.world.setVisible(true); this.host.world.loadLevel(this.level, startState(this.level), false); }
      else this.host.world.setVisible(false);
    }, 120);
  }

  // ---------- actions ----------
  private solve(): Move[] | null {
    const l = this.compile();
    if (!l) { this.status(); return null; }
    const t0 = performance.now();
    const { path, explored } = solveInfo(l, undefined, SOLVE_LIMIT);
    const ms = Math.round(performance.now() - t0);
    if (!path) {
      this.result = explored >= SOLVE_LIMIT ? `No route found in ${SOLVE_LIMIT.toLocaleString("en-US")} positions (too big to check here).` : `No route: the tower can't reach the hole (${explored} positions tried).`;
      this.status();
      return null;
    }
    // what the route really uses
    let s = startState(l); const used = { presses: 0, splits: 0, merges: 0, ice: 0 };
    for (const m of path) {
      const r = move(l, s, m)!;
      used.presses += r.fired.length; if (r.split) used.splits++; if (r.merged) used.merges++;
      for (const [x, y] of pieceCells(r.state.p)) if (tileAt(l, x, y) === T.Ice) used.ice++;
      s = r.state;
    }
    const was = this.text.best;
    if (was !== path.length) { this.text = { ...this.text, best: path.length }; this.saveDraft(); }
    const route = path.map((m) => (m.cube === undefined ? m.d : `${m.d}${m.cube + 1}`)).join(" ");
    const uses = [used.presses && `${used.presses} switch presses`, used.splits && `${used.splits} split`, used.merges && `${used.merges} join`, used.ice && `${used.ice} ice steps`].filter(Boolean).join(", ") || "plain rolls only";
    this.result = `<b>Shortest route: ${path.length} moves</b>${was && was !== path.length ? ` (file said ${was}; best updated)` : ""} · ${explored.toLocaleString("en-US")} positions · ${ms} ms<br>Uses: ${uses}<br><code>${route}</code>`;
    this.status();
    return path;
  }

  private play() {
    if (!this.compile()) { this.status(); return; }
    const path = this.solve();
    const l = parseLevel({ ...this.text, best: path?.length ?? 0 });
    this.close();
    this.host.playTest(l, () => this.open());
  }

  private io(kind: "export" | "import") {
    const box = this.q("#ed-io"), ta = this.q<HTMLTextAreaElement>("#ed-text"), ok = this.q('[data-e="io-ok"]');
    box.classList.remove("hidden");
    box.dataset.kind = kind;
    if (kind === "export") {
      ta.value = toLevelSource(this.text);
      ok.textContent = "Copy";
      ta.select();
    } else {
      ta.value = "";
      ta.placeholder = "Paste a level here (an entry from src/core/levels.ts, or an Export).";
      ok.textContent = "Read";
      ta.focus();
    }
  }
  private ioOk() {
    const box = this.q("#ed-io"), ta = this.q<HTMLTextAreaElement>("#ed-text");
    if (box.dataset.kind === "export") {
      ta.select();
      const done = () => { this.result = "Copied. Paste it into LEVEL_TEXTS in src/core/levels.ts."; this.status(); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(ta.value).then(done, () => { this.result = "Copy blocked here: the text is selected, press Ctrl+C."; this.status(); });
      else { this.result = "The text is selected: press Ctrl+C."; this.status(); }
      return;
    }
    try { this.set(syncDefs(readLevelSource(ta.value))); box.classList.add("hidden"); }
    catch (e) { this.result = `Couldn't read that: ${(e as Error).message}`; this.status(); this.q("#ed-status").className = "bad"; }
  }

  private paintAt(el: Element | null, first: boolean) {
    const c = (el as HTMLElement | null)?.closest?.(".c") as HTMLElement | null;
    if (!c) return;
    const x = Number(c.dataset.x), y = Number(c.dataset.y);
    const ch = this.tool === "S" ? this.swNo : this.tool === "B" ? this.brLetter : this.tool;
    if (!first && "@G*uv".includes(ch)) return;            // one-of-a-kind tiles: click, don't drag
    if (padded(this.text)[y]?.[x] === ch) return;
    let t = paint(this.text, x, y, ch);
    // a new bridge letter is worked by the selected switch if that switch has no bridges yet
    if (this.tool === "B" && t.sw) for (const [k, v] of Object.entries(t.sw)) {
      const [kind, mode, letters = ""] = v.split(/\s+/);
      if (!letters && k === this.swNo) t = { ...t, sw: { ...t.sw, [k]: `${kind} ${mode} ${ch}` } };
    }
    this.set(t, first);
  }

  private setDef(k: string, part: number, value: string) {
    const parts = (this.text.sw?.[k] ?? "soft toggle").split(/\s+/);
    while (parts.length < 3) parts.push("");
    parts[part] = part === 2 ? [...new Set(value.toLowerCase().replace(/[^a-h]/g, ""))].join("") : value;
    this.set({ ...this.text, sw: { ...this.text.sw, [k]: parts.join(" ").trim() } });
  }

  private bind() {
    const r = this.root;
    r.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
      if (!b) return;
      if (b.dataset.tool) { this.tool = b.dataset.tool; this.render(false); return; }
      if (b.classList.contains("swn")) { this.swNo = b.dataset.v!; this.render(false); return; }
      if (b.classList.contains("brl")) { this.brLetter = b.dataset.v!; this.render(false); return; }
      const act: Record<string, () => void> = {
        undo: () => this.undo(), trim: () => this.set(trim(this.text)), solve: () => void this.solve(), play: () => this.play(),
        export: () => this.io("export"), import: () => this.io("import"), "io-ok": () => this.ioOk(), "io-close": () => this.q("#ed-io").classList.add("hidden"),
      };
      act[b.dataset.e ?? ""]?.();
    });
    const grid = this.q("#ed-grid");
    grid.addEventListener("pointerdown", (e) => { e.preventDefault(); this.painting = true; this.paintAt(e.target as Element, true); });
    grid.addEventListener("pointermove", (e) => { if (this.painting) this.paintAt(document.elementFromPoint(e.clientX, e.clientY), false); });
    addEventListener("pointerup", () => (this.painting = false));
    grid.addEventListener("contextmenu", (e) => e.preventDefault());

    r.addEventListener("change", (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el.id === "ed-load") {
        const v = el.value; el.value = "";
        if (v === "new") this.set(blankLevel()); else if (v !== "") this.set(cloneText(this.levels[Number(v)]));
        return;
      }
      if (el.id === "ed-w" || el.id === "ed-h") { this.set(resize(this.text, Number(this.q<HTMLInputElement>("#ed-w").value), Number(this.q<HTMLInputElement>("#ed-h").value))); return; }
      if (el.id === "ed-start") { this.set({ ...this.text, start: el.value as Orient }); return; }
      if (el.dataset.def) { this.setDef(el.dataset.def, Number(el.dataset.part), el.value); (el as HTMLElement).blur(); this.render(); return; }
      if (el.dataset.open) {
        const c = el.dataset.open, open = this.text.open ?? "";
        this.set({ ...this.text, open: (el as HTMLInputElement).checked ? open + c : open.replace(c, "") });
      }
    });
    r.addEventListener("input", (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === "ed-name") this.set({ ...this.text, name: el.value }, false);
      else if (el.id === "ed-tip") this.set({ ...this.text, tip: el.value || undefined }, false);
      else if (el.id === "ed-id") this.set({ ...this.text, id: Math.max(0, Math.floor(Number(el.value) || 0)) }, false);
    });
    addEventListener("keydown", (e) => {
      if (!this.isOpen || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); this.undo(); return; }
      const t = TOOLS.find((x) => x.key === e.key);
      if (t) { this.tool = t.id; this.render(false); }
      else if (e.code === "Enter") this.play();
    });
  }
}
