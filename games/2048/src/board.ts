/*
 * board.ts: draws the board and animates moves with DOM + our SVG tile art.
 * Each tile is an element keyed by its id: it slides with a CSS transform (100 ms), merged
 * and new tiles pop in after the slide (doc "Timings"). A new move while an animation runs
 * finishes the old one at once, so fast players never wait.
 */
import { tileLabel, type Game, type MoveResult } from "./engine";
import { SLIDE_MS } from "./timing";
import tileTable from "./assets/tiles.json";

const art = import.meta.glob("./assets/svg/tiles/*.svg", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const TILE_URL: Record<number, string> = {};
for (const [path, url] of Object.entries(art)) TILE_URL[Number(path.match(/tile-(\d+)\.svg$/)![1])] = url;
const TOP = 131072;
const table = tileTable as Record<string, { text: string; glow: boolean }>;

/** Tile art URL for a value; values above 131072 use the 131072 art. */
export function tileUrl(v: number): string { return TILE_URL[Math.min(v, TOP)] ?? TILE_URL[2]; }
/** Number colour for a tile value (from the tile table). */
export function textColor(v: number): string { return table[String(Math.min(v, TOP))]?.text ?? "#fff"; }

export class BoardView {
  readonly el: HTMLElement;
  private cellsEl: HTMLElement;
  private tilesEl: HTMLElement;
  private n = 4;
  private cell = 0;
  private gap = 0;
  private tiles = new Map<number, HTMLElement>();
  private dying: HTMLElement[] = [];
  private dyingTimer = 0;

  constructor(el: HTMLElement) {
    this.el = el;
    this.cellsEl = el.querySelector(".cells")!;
    this.tilesEl = el.querySelector(".tiles")!;
  }

  /** Board pixel size for n×n; gaps are a share of the board like on the reference (15/500). */
  layout(px: number, n: number): void {
    const sizeChanged = n !== this.n || !this.cellsEl.children.length;
    this.n = n;
    this.gap = Math.max(4, Math.round(px * (n <= 4 ? 0.03 : n === 5 ? 0.026 : 0.022)));
    this.cell = (px - this.gap * (n + 1)) / n;
    const s = this.el.style;
    s.setProperty("--board", `${px}px`);
    s.setProperty("--cell", `${this.cell}px`);
    s.setProperty("--gap", `${this.gap}px`);
    s.setProperty("--n", String(n));
    if (sizeChanged) {
      this.cellsEl.innerHTML = "";
      for (let i = 0; i < n * n; i++) {
        const c = document.createElement("div");
        c.className = "cell";
        this.cellsEl.appendChild(c);
      }
    }
    // reposition without sliding
    this.el.classList.add("still");
    for (const [, t] of this.tiles) this.place(t, Number(t.dataset.at));
    [...this.cellsEl.children].forEach((c, i) => this.place(c as HTMLElement, i));
    void this.el.offsetWidth;
    this.el.classList.remove("still");
  }

  private place(el: HTMLElement, at: number): void {
    el.dataset.at = String(at);
    const x = at % this.n, y = Math.floor(at / this.n);
    el.style.transform = `translate(${this.gap + x * (this.cell + this.gap)}px, ${this.gap + y * (this.cell + this.gap)}px)`;
  }

  private make(id: number, v: number, at: number, anim: "" | "spawn" | "merge"): HTMLElement {
    const el = document.createElement("div");
    el.className = "tile";
    const inner = document.createElement("div");
    const label = tileLabel(v);
    const digits = label.length;
    inner.className = `tile-in d${Math.min(digits, 7)}${anim ? " " + anim : ""}${v >= 2048 ? " glow" : ""}`;
    inner.style.backgroundImage = `url("${tileUrl(v)}")`;
    const num = document.createElement("span");
    num.textContent = label;
    num.style.color = textColor(v);
    inner.appendChild(num);
    el.appendChild(inner);
    el.setAttribute("aria-label", String(v));
    this.place(el, at);
    this.tiles.set(id, el);
    this.tilesEl.appendChild(el);
    return el;
  }

  /** Screen rectangle of the tile with this id (null if it is not on the board). */
  tileRect(id: number): DOMRect | null {
    return this.tiles.get(id)?.getBoundingClientRect() ?? null;
  }

  /** Screen rectangle of a board cell. */
  cellRect(i: number): DOMRect | null {
    return (this.cellsEl.children[i] as HTMLElement | undefined)?.getBoundingClientRect() ?? null;
  }

  /** Shine sweep and gold glow on one tile (2048 and up). */
  shine(id: number): void {
    const tile = this.tiles.get(id);
    const el = tile?.querySelector<HTMLElement>(".tile-in");
    if (!tile || !el) return;
    tile.classList.remove("shine");
    void tile.offsetWidth;
    tile.classList.add("shine");
    if (!el.querySelector(".sweep")) {
      const sw = document.createElement("i");
      sw.className = "sweep";
      el.appendChild(sw);
    }
  }

  /** Draws the game as it is, with no animation (new game, undo, reload). */
  render(g: Game, appear = false): void {
    this.finish();
    this.tilesEl.innerHTML = "";
    this.tiles.clear();
    g.cells.forEach((t, i) => { if (t) this.make(t.id, t.v, i, appear ? "spawn" : ""); });
  }

  /** Removes tiles that merged away, right now. */
  private finish(): void {
    clearTimeout(this.dyingTimer);
    for (const d of this.dying) d.remove();
    this.dying = [];
  }

  /** Animates one move. */
  animate(res: MoveResult): void {
    this.finish();
    const mergedAway = new Set(res.merges.flatMap((m) => m.from));
    for (const s of res.slides) {
      const el = this.tiles.get(s.id);
      if (!el) continue;
      this.place(el, s.to);
      if (mergedAway.has(s.id)) {
        this.tiles.delete(s.id);
        el.classList.add("leaving");
        this.dying.push(el);
      }
    }
    for (const m of res.merges) this.make(m.id, m.v, m.at, "merge");
    if (res.spawn) this.make(res.spawn.id, res.spawn.v, res.spawn.at, "spawn");
    this.dyingTimer = window.setTimeout(() => this.finish(), SLIDE_MS + 20);
  }
}
