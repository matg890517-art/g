import Phaser from "phaser";
import { LEVELS } from "../levels/levels";
import { LevelDef, validateLevel } from "../logic/level";
import { COLS, R, cellX, cellY, nearestCell, rowLen } from "../logic/hex";
import { LevelRun } from "../logic/game";
import { playLevel } from "../logic/bot";
import { COLOR_LETTERS, COLOR_NAMES } from "../logic/board";

/**
 * `?edit`: a level editor for testers (README, "Testing levels and rounds"). It is an HTML panel over
 * the game: paint bubbles on the hex grid, set shots and star targets, play-test the level in the real
 * play screen, let the bot check it, and copy the level code into src/levels/levels.ts.
 * Off for real players (all switches are ignored in DareHop's "portal" environment).
 */

const KEY = "puffling-pop:editor";
const MAX_ROWS = 24;
const U = 17; // screen px per field unit in the editor grid

interface Draft {
  id: number; // level it was loaded from (0 = new)
  name: string;
  shots: number;
  stars: [number, number];
  tip: string;
  rows: string[][];
}

interface Tool { ch: string; label: string; img: string; ice?: boolean }
const TOOLS: Tool[] = [
  ...COLOR_LETTERS.map((ch, i) => ({ ch, label: COLOR_NAMES[i], img: `art/b${i}.png` })),
  { ch: "@", label: "puffling", img: "art/trapped.png" },
  ...COLOR_LETTERS.map((_, i) => ({ ch: String(i + 1), label: `iced ${COLOR_NAMES[i]}`, img: `art/b${i}.png`, ice: true })),
  { ch: "S", label: "stone", img: "art/stone.png" },
  { ch: "F", label: "fire", img: "art/fire.svg" },
  { ch: "+", label: "fish (+3 shots)", img: "art/fish.svg" },
  { ch: ".", label: "eraser", img: "" },
];

function emptyRow(r: number): string[] {
  return new Array(rowLen(r)).fill(".");
}

function fromDef(def: LevelDef): Draft {
  const rows = def.grid.map((line, r) => {
    const cells = line.trim().split(/\s+/).map((c) => (/^[RGBYP]$/.test(c) ? "@" : c));
    while (cells.length < rowLen(r)) cells.push(".");
    return cells.slice(0, rowLen(r));
  });
  while (rows.length < Math.min(MAX_ROWS, def.grid.length + 3)) rows.push(emptyRow(rows.length));
  return { id: def.id, name: def.name ?? `Level ${def.id}`, shots: def.shots, stars: [...def.stars], tip: def.tip ?? "", rows };
}

function blank(): Draft {
  return { id: 0, name: "New level", shots: 20, stars: [800, 1000], tip: "", rows: Array.from({ length: 10 }, (_, r) => emptyRow(r)) };
}

function toDef(d: Draft): LevelDef {
  const rows = d.rows.map((row) => [...row]);
  while (rows.length > 1 && rows[rows.length - 1].every((c) => c === ".")) rows.pop();
  const colours = new Set<number>();
  for (const row of rows) for (const ch of row) {
    const i = COLOR_LETTERS.indexOf(ch as (typeof COLOR_LETTERS)[number]);
    if (i >= 0) colours.add(i);
    if (/^[1-5]$/.test(ch)) colours.add(Number(ch) - 1);
  }
  return {
    id: 0, name: d.name || "Test level", shots: Math.max(1, Math.floor(d.shots) || 1),
    stars: [Math.floor(d.stars[0]) || 0, Math.floor(d.stars[1]) || 0],
    colors: colours.size ? [...colours].sort((a, b) => a - b) : [0, 1, 2],
    grid: rows.map((row, r) => (r % 2 ? " " : "") + row.join(" ")),
    tip: d.tip.trim() || undefined,
  };
}

/** The level as it goes into src/levels/levels.ts. */
function code(d: Draft): string {
  const def = toDef(d);
  return `  {\n    id: ${d.id || "NN"}, name: ${JSON.stringify(def.name)}, shots: ${def.shots}, stars: [${def.stars.join(", ")}], colors: [${def.colors.join(", ")}],${def.tip ? `\n    tip: ${JSON.stringify(def.tip)},` : ""}\n    grid: [\n${def.grid.map((g) => `      ${JSON.stringify(g)},`).join("\n")}\n    ],\n  },`;
}

function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
}

const CSS = `
#pp-editor{position:fixed;inset:0;z-index:20;overflow:auto;background:#dff0fb;font:600 15px 'Baloo 2',sans-serif;color:#24324a;display:flex;flex-wrap:wrap;gap:16px;padding:12px;box-sizing:border-box;align-items:flex-start}
#pp-editor h2{margin:0 0 6px;font-size:20px}
#pp-editor .grid{background:#1f5fae;border:6px solid #8e5d33;border-radius:10px;touch-action:none;user-select:none;flex:none}
#pp-editor .side{flex:1;min-width:280px;max-width:520px;display:flex;flex-direction:column;gap:8px}
#pp-editor .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#pp-editor input,#pp-editor select,#pp-editor textarea{font:inherit;padding:3px 6px;border:2px solid #3a8ee6;border-radius:8px;background:#fff}
#pp-editor input[type=number]{width:72px}
#pp-editor textarea{width:100%;box-sizing:border-box}
#pp-editor button{font:800 15px 'Baloo 2',sans-serif;border:0;border-radius:10px;padding:5px 12px;background:#3a8ee6;color:#fff;cursor:pointer}
#pp-editor button.go{background:#3fb950}#pp-editor button.warn{background:#f2913d}#pp-editor button.plain{background:#9aa4b2}
#pp-editor .tool{width:40px;height:40px;padding:2px;border-radius:50%;background:#fff;border:3px solid transparent;position:relative}
#pp-editor .tool img{width:100%;height:100%}
#pp-editor .tool.on{border-color:#f5c330;box-shadow:0 0 0 2px #c98a12}
#pp-editor .tool .ice{position:absolute;inset:2px;opacity:.8}
#pp-editor .msg{min-height:20px}#pp-editor .err{color:#c0392b}#pp-editor .ok{color:#2e8a26}
#pp-editor .code{font:12px ui-monospace,Consolas,monospace;height:130px}
`;

let draft: Draft | null = null;
let tool = "r";
let root: HTMLDivElement | null = null;

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Draft;
      if (Array.isArray(d.rows) && d.rows.length) return d;
    }
  } catch { /* fall through */ }
  return fromDef(LEVELS[0]);
}

function saveDraft(): void {
  try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch { /* ignore */ }
}

export class EditScene extends Phaser.Scene {
  constructor() { super("edit"); }

  create(): void {
    draft ??= loadDraft();
    this.mount();
    this.events.once("shutdown", () => { if (root) root.style.display = "none"; });
  }

  private mount(): void {
    if (!root) {
      const style = document.createElement("style");
      style.textContent = CSS;
      document.head.append(style);
      root = document.createElement("div");
      root.id = "pp-editor";
      document.body.append(root);
    }
    root.style.display = "flex";
    this.render();
  }

  private render(): void {
    const d = draft!;
    const el = root!;
    el.innerHTML = "";
    const h = (tag: string, attrs: Record<string, string> = {}, text = ""): HTMLElement => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      if (text) e.textContent = text;
      return e;
    };
    const button = (label: string, cls: string, on: () => void) => {
      const b = h("button", { class: cls, type: "button" }, label);
      b.onclick = on;
      return b;
    };

    // Grid.
    const W = COLS * 2 * R * U;
    const H = (cellY(d.rows.length - 1) + R) * U;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "grid");
    svg.setAttribute("width", String(W));
    svg.setAttribute("height", String(H));
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const drawCell = (r: number, c: number) => {
      const g = document.createElementNS(NS, "g");
      const x = cellX(r, c) * U, y = cellY(r) * U, rad = R * U;
      const ch = d.rows[r][c];
      const t = TOOLS.find((k) => k.ch === ch);
      if (!t || ch === ".") {
        const circ = document.createElementNS(NS, "circle");
        circ.setAttribute("cx", String(x)); circ.setAttribute("cy", String(y)); circ.setAttribute("r", String(rad * 0.9));
        circ.setAttribute("fill", "none"); circ.setAttribute("stroke", "#ffffff"); circ.setAttribute("stroke-opacity", "0.25"); circ.setAttribute("stroke-width", "1.5");
        g.append(circ);
      } else {
        const img = document.createElementNS(NS, "image");
        img.setAttribute("href", t.img); img.setAttribute("x", String(x - rad)); img.setAttribute("y", String(y - rad));
        img.setAttribute("width", String(rad * 2)); img.setAttribute("height", String(rad * 2));
        g.append(img);
        if (t.ice) {
          const ice = document.createElementNS(NS, "image");
          ice.setAttribute("href", "art/ice.png"); ice.setAttribute("x", String(x - rad)); ice.setAttribute("y", String(y - rad));
          ice.setAttribute("width", String(rad * 2)); ice.setAttribute("height", String(rad * 2)); ice.setAttribute("opacity", "0.8");
          g.append(ice);
        }
      }
      return g;
    };
    const cellG = new Map<string, SVGGElement>();
    for (let r = 0; r < d.rows.length; r++) for (let c = 0; c < d.rows[r].length; c++) {
      const g = drawCell(r, c);
      cellG.set(`${r},${c}`, g);
      svg.append(g);
    }
    // While dragging only the painted cells are redrawn; the panel refreshes when the press ends.
    let painting = false;
    const paintAt = (ev: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      const fx = ((ev.clientX - box.left) / box.width) * W / U;
      const fy = ((ev.clientY - box.top) / box.height) * H / U;
      const { r, c } = nearestCell(fx, fy);
      if (r >= d.rows.length || d.rows[r][c] === tool) return;
      d.rows[r][c] = tool;
      const old = cellG.get(`${r},${c}`)!;
      const g = drawCell(r, c);
      svg.replaceChild(g, old);
      cellG.set(`${r},${c}`, g);
    };
    svg.addEventListener("pointerdown", (ev) => { painting = true; svg.setPointerCapture(ev.pointerId); paintAt(ev); });
    svg.addEventListener("pointermove", (ev) => { if (painting) paintAt(ev); });
    const stop = () => { if (!painting) return; painting = false; saveDraft(); this.render(); };
    svg.addEventListener("pointerup", stop);
    svg.addEventListener("pointercancel", stop);

    // Side panel.
    const side = h("div", { class: "side" });
    side.append(h("h2", {}, "Puffling Pop level editor"));

    const load = h("div", { class: "row" });
    const sel = h("select") as HTMLSelectElement;
    for (const l of LEVELS) sel.append(new Option(`Level ${l.id}: ${l.name ?? ""}`, String(l.id)));
    if (d.id) sel.value = String(d.id);
    load.append(sel, button("Load", "", () => { draft = fromDef(LEVELS[Number(sel.value) - 1]); saveDraft(); this.render(); }),
      button("New", "plain", () => { draft = blank(); saveDraft(); this.render(); }));
    side.append(load);

    const field = (label: string, input: HTMLElement) => { const r = h("div", { class: "row" }); r.append(h("span", {}, label), input); return r; };
    const num = (value: number, set: (n: number) => void) => {
      const i = h("input", { type: "number", min: "0", value: String(value) }) as HTMLInputElement;
      i.onchange = () => { set(Number(i.value)); saveDraft(); this.render(); };
      return i;
    };
    const name = h("input", { value: d.name }) as HTMLInputElement;
    name.onchange = () => { d.name = name.value; saveDraft(); };
    side.append(field("Name", name));
    const nums = h("div", { class: "row" });
    nums.append(h("span", {}, "Shots"), num(d.shots, (n) => (d.shots = n)), h("span", {}, "2 stars at"), num(d.stars[0], (n) => (d.stars[0] = n)), h("span", {}, "3 stars at"), num(d.stars[1], (n) => (d.stars[1] = n)));
    side.append(nums);
    const tip = h("textarea", { rows: "2", placeholder: "Tip shown at the start (optional)" }) as HTMLTextAreaElement;
    tip.value = d.tip;
    tip.onchange = () => { d.tip = tip.value; saveDraft(); };
    side.append(tip);

    const tools = h("div", { class: "row" });
    for (const t of TOOLS) {
      const b = h("button", { class: `tool${t.ch === tool ? " on" : ""}`, type: "button", title: t.label });
      if (t.img) b.append(h("img", { src: t.img, alt: t.label }));
      else b.textContent = "✕";
      if (t.ice) b.append(h("img", { src: "art/ice.png", class: "ice", alt: "" }));
      b.onclick = () => { tool = t.ch; this.render(); };
      tools.append(b);
    }
    side.append(tools);
    side.append(h("div", {}, `Tool: ${TOOLS.find((t) => t.ch === tool)?.label}. Click or drag on the grid.`));

    const rowsBar = h("div", { class: "row" });
    rowsBar.append(h("span", {}, `Rows: ${d.rows.length}`),
      button("+ row", "plain", () => { if (d.rows.length < MAX_ROWS) d.rows.push(emptyRow(d.rows.length)); saveDraft(); this.render(); }),
      button("− row", "plain", () => { if (d.rows.length > 1) d.rows.pop(); saveDraft(); this.render(); }),
      button("Clear", "warn", () => { d.rows = d.rows.map((_, r) => emptyRow(r)); saveDraft(); this.render(); }));
    side.append(rowsBar);

    const def = toDef(d);
    const errs = validateLevel(def);
    const count = def.grid.join("").replace(/[\s.]/g, "").length;
    const puffs = def.grid.join("").split("@").length - 1;
    side.append(h("div", { class: `msg ${errs.length ? "err" : "ok"}` }, errs.length ? `Can't play yet: ${errs.join("; ")}` : `${count} bubbles, ${puffs} pufflings, colours: ${def.colors.map((c) => COLOR_NAMES[c]).join(", ")}`));

    const botMsg = h("div", { class: "msg" });
    const actions = h("div", { class: "row" });
    const play = button("Play test", "go", () => { if (!errs.length) this.scene.start("play", { def }); });
    if (errs.length) play.setAttribute("disabled", "");
    actions.append(play, button("Bot check", "", () => {
      if (errs.length) return;
      botMsg.textContent = "The bot is playing 20 games…";
      setTimeout(() => botMsg.replaceChildren(...this.botCheck(def, h, button)), 30);
    }), button("Copy level code", "", () => {
      out.value = code(d);
      out.select();
      void navigator.clipboard?.writeText(out.value).catch(() => undefined);
    }), button("Close editor", "plain", () => this.scene.start("home")));
    side.append(actions, botMsg);
    const out = h("textarea", { class: "code", readonly: "", placeholder: "Level code appears here: paste it into src/levels/levels.ts, then run pnpm test." }) as HTMLTextAreaElement;
    side.append(out);

    const wrap = h("div");
    wrap.append(svg);
    root!.append(wrap, side);
  }

  /** Bot runs with the editor's shots: wins, start shots needed, suggested shots and stars. */
  private botCheck(def: LevelDef, h: (t: string, a?: Record<string, string>, x?: string) => HTMLElement, button: (l: string, c: string, on: () => void) => HTMLElement): HTMLElement[] {
    const seeds = Array.from({ length: 20 }, (_, i) => 1000 + i * 7);
    const open = { ...def, shots: 999 };
    const need: number[] = [];
    let perfect = 0;
    for (const s of seeds) {
      const g = playLevel(new LevelRun(open, s), { noiseSeed: s, human: true });
      need.push(g.won ? g.shotsNeeded : 999);
      if (playLevel(new LevelRun(def, s), { noiseSeed: s }).won) perfect++;
    }
    const careful = seeds.filter((s) => playLevel(new LevelRun(def, s), { noiseSeed: s, human: true }).won).length;
    const suggestShots = Math.min(60, quantile(need, 0.75) + 1);
    const scores = seeds.map((s) => playLevel(new LevelRun({ ...def, shots: suggestShots }, s), { noiseSeed: s, human: true })).filter((g) => g.won).map((g) => g.score);
    const s2 = scores.length ? Math.round(quantile(scores, 0.35) / 10) * 10 : def.stars[0];
    const s3 = scores.length ? Math.max(s2 + 50, Math.round(quantile(scores, 0.8) / 10) * 10) : def.stars[1];
    const lines = [
      h("div", {}, `With ${def.shots} shots: perfect bot won ${perfect}/20, careful-player bot won ${careful}/20.`),
      h("div", {}, `Careful player needs about ${quantile(need, 0.5)} shots (median). Suggested: ${suggestShots} shots, stars at ${s2} / ${s3}.`),
    ];
    const use = button("Use suggestion", "warn", () => {
      draft!.shots = suggestShots;
      draft!.stars = [s2, s3];
      saveDraft();
      this.render();
    });
    return [...lines, use];
  }
}
