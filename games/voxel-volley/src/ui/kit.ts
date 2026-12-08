/**
 * UI kit on the owner's v3 asset set (art/assets-v3 → tools/import-ui-v3.py → src/assets/ui).
 * Every control is blank art + live text: buttons and panels are 9-slice SVGs (corners never
 * stretch) with normal / pressed / disabled art; meters fill by width; badges are separate layers.
 */
import { el } from "./dom";

const FILES = import.meta.glob("../assets/ui/**/*.{svg,png}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

/** URL of an asset by its path under src/assets/ui, e.g. "icons/coin.svg". */
export function asset(path: string): string {
  const u = FILES[`../assets/ui/${path}`];
  if (!u) throw new Error("missing UI asset " + path);
  return u;
}

export function img(path: string, cls = ""): string {
  return `<img class="ui-img ${cls}" src="${asset(path)}" alt="" draggable="false">`;
}

/** Icon from icons/ (SVG). */
export function icon(name: string, cls = ""): string {
  return img(`icons/${name}.svg`, "ico " + cls);
}

export const coinIcon = (cls = "") => icon("coin", "coin " + cls);

// ---- 9-slice art ----

export type BtnColor = "blue" | "green" | "navy" | "orange" | "purple" | "red" | "white" | "yellow";
export type BtnShape = "square" | "wide" | "compact" | "cta" | "price" | "tab";

/** Slice (in SVG units) and its share of the art's height, per shape. */
const SHAPES: Record<BtnShape, { slice: number; h: number }> = {
  square: { slice: 38, h: 112 },
  wide: { slice: 36, h: 94 },
  compact: { slice: 34, h: 82 },
  cta: { slice: 46, h: 126 },
  price: { slice: 30, h: 74 },
  tab: { slice: 30, h: 76 },
};
const COLORS: BtnColor[] = ["blue", "green", "navy", "orange", "purple", "red", "white", "yellow"];

/** Panels: [file, slice "top right bottom left" in SVG units, height of the art]. */
const PANELS: Record<string, [string, string, number]> = {
  "pill-wide": ["panels/pill_wide.svg", "18 30 18 30", 50],
  "pill-short": ["panels/pill_short.svg", "18 28 18 28", 48],
  "coin-pill": ["panels/coin_counter.svg", "20 30 20 30", 56],
  popup: ["panels/popup_cream.svg", "46 46 46 46", 0],
  "up-panel": ["panels/upgrade_panel.svg", "44 44 44 44", 0],
  "up-row": ["panels/upgrade_row.svg", "30 30 30 30", 0],
  track: ["meters/meter_track.svg", "12 14 12 14", 30],
  "fill-green": ["meters/health_green_fill.svg", "10 12 10 12", 24],
  "fill-red": ["meters/health_red_fill.svg", "10 12 10 12", 24],
  "fill-fuel": ["meters/fuel_green_fill.svg", "10 12 10 12", 24],
};

let injected = false;

/** Writes the 9-slice rules (they need the bundled asset URLs) once. */
export function installKitCss() {
  if (injected) return;
  injected = true;
  let css = "";
  for (const [shape, { slice, h }] of Object.entries(SHAPES)) {
    css += `.b.s-${shape}{border-image-slice:${slice} fill;--k:${(slice / h).toFixed(3)}}\n`;
    for (const c of COLORS) {
      const base = shape === "tab" ? null : `buttons/button_${c}_${shape}`;
      if (!base) continue;
      const n = FILES[`../assets/ui/${base}_normal.svg`];
      const p = FILES[`../assets/ui/${base}_pressed.svg`];
      if (!n) continue;
      css += `.b.s-${shape}.c-${c}{border-image-source:url("${n}")}\n`;
      if (p) css += `.b.s-${shape}.c-${c}:active:not(.dis){border-image-source:url("${p}")}\n`;
    }
    const dis = FILES[`../assets/ui/buttons/button_navy_${shape}_disabled.svg`];
    if (dis) css += `.b.s-${shape}.dis{border-image-source:url("${dis}")}\n`;
  }
  css += `.b.s-tab.c-yellow{border-image-source:url("${asset("buttons/tab_yellow_selected.svg")}")}\n`;
  css += `.b.s-tab.c-blue{border-image-source:url("${asset("buttons/tab_blue_idle.svg")}")}\n`;
  for (const [name, [file, slice, h]] of Object.entries(PANELS)) {
    const parts = slice.split(" ").map(Number);
    const width = h ? `calc(var(--bh) * ${(parts[0] / h).toFixed(3)}) calc(var(--bh) * ${(parts[1] / h).toFixed(3)})` : "";
    css += `.p-${name}{border-style:solid;border-color:transparent;border-image:url("${asset(file)}") ${slice} fill / ${width || "var(--pw, 36px)"} stretch}\n`;
  }
  css += `.badge{background-image:url("${asset("badges/counter_yellow.svg")}")}\n`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
}

function press(b: HTMLButtonElement, onClick: () => void) {
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (b.classList.contains("dis")) return;
    onClick();
  });
  b.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  return b;
}

/** A button: blank art (shape + colour) with live content. */
export function btn(html: string, color: BtnColor, shape: BtnShape, onClick: () => void, extra = ""): HTMLButtonElement {
  const b = el("button", `b s-${shape} c-${color} ${extra}`, `<span class="in">${html}</span>`);
  return press(b, onClick);
}

/** Square icon button (home, sound, pause, plus …). */
export function iconBtn(name: string, color: BtnColor, onClick: () => void, extra = ""): HTMLButtonElement {
  return btn(icon(name), color, "square", onClick, "ib " + extra);
}

/** Yellow counter badge (separate layer, live number). */
export function badge(html: string, cls = ""): string {
  return `<span class="badge ${cls}">${html}</span>`;
}

/** Meter: track with a fill sized by width (rounded ends kept at any value). */
export function meter(fill: "green" | "red" | "fuel", cls = ""): HTMLElement {
  return el("div", `p-track meter ${cls}`, `<div class="p-fill-${fill} fill"></div><span class="pct"></span>`);
}

export function setMeter(m: HTMLElement, frac: number, label?: string) {
  const f = m.querySelector(".fill") as HTMLElement;
  const p = Math.max(0, Math.min(1, frac));
  f.style.width = `${(p * 100).toFixed(1)}%`;
  f.style.display = p <= 0.001 ? "none" : "";
  if (label !== undefined) (m.querySelector(".pct") as HTMLElement).textContent = label;
}

/** 10-step level bar: filled (green) and empty (grey) segment art side by side, as in the Hangar design. */
export function levelTrack(filled: number, total = 10): string {
  let segs = "";
  for (let i = 0; i < total; i++) segs += img(`meters/level_segment_${i < filled ? "filled" : "empty"}.svg`, "seg");
  return `<div class="ltrack">${segs}</div>`;
}

export function starsHtml(n: number, max = 3): string {
  let s = "";
  for (let i = 0; i < max; i++) s += icon(i < n ? "star_gold" : "star_empty", "star");
  return s;
}

/** Health card: panel art, tank portrait, live name and a meter in the art's track. */
export function healthCard(side: "player" | "enemy", name: string): HTMLElement {
  const c = el(
    "div",
    `hcard ${side}`,
    `${img(`panels/health_card_${side}.svg`, "bg")}${img(`tanks/${side === "player" ? "player" : "enemy"}_tank_portrait.png`, "portrait")}<div class="who">${name}</div>`,
  );
  c.append(meter(side === "player" ? "green" : "red", "hmeter"));
  return c;
}
