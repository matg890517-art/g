/**
 * UI kit on the owner's production asset set (art/production → tools/import-ui-production.mjs →
 * src/assets/ui). Every control is blank art + live text: buttons and panels are 9-slice SVGs (corners
 * never stretch) with normal / hover / pressed / disabled art; meters fill by width; badges are layers.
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

/** Icon from icons/: SVG, or PNG for the painted ones (coin, stars). */
export function icon(name: string, cls = ""): string {
  const file = FILES[`../assets/ui/icons/${name}.svg`] ? `icons/${name}.svg` : `icons/${name}.png`;
  return img(file, "ico " + cls);
}

export const coinIcon = (cls = "") => icon("coin", "coin " + cls);

// ---- 9-slice art ----

export type BtnColor = "blue" | "green" | "navy" | "orange" | "purple" | "red" | "white" | "yellow";
export type BtnShape = "square" | "wide" | "compact" | "cta" | "price" | "tab";

/**
 * Per game shape: the art it uses, the slice (SVG units; covers the corners and the bottom lip) and
 * the art's height, and kb = the share of the height kept as padding (the v3 layout, unchanged).
 * rounded 544×176 and wide 760×202 are pills (slice = half the height); square is 256×256.
 */
const SHAPES: Record<BtnShape, { art: string; slice: number; h: number; kb: number }> = {
  square: { art: "square", slice: 76, h: 256, kb: 0.339 },
  wide: { art: "wide", slice: 101, h: 202, kb: 0.383 },
  compact: { art: "rounded", slice: 88, h: 176, kb: 0.415 },
  cta: { art: "rounded", slice: 88, h: 176, kb: 0.365 },
  price: { art: "rounded", slice: 88, h: 176, kb: 0.405 },
  tab: { art: "tab", slice: 72, h: 144, kb: 0.395 },
};
const COLORS: BtnColor[] = ["blue", "green", "navy", "orange", "purple", "red", "white", "yellow"];

/** Panels: [file, slice "top right bottom left" in SVG units, height of the art]. */
/** Height 0 = border width from --pw. The pills are slice = half their height. */
const PANELS: Record<string, [string, string, number]> = {
  "pill-short": ["panels/reward_pill.svg", "63 63 63 63", 126],
  "pill-mission": ["panels/mission_pill.svg", "52 52 52 52", 104],
  "pill-wind": ["panels/wind_pill.svg", "52 52 52 52", 104],
  "pill-angle": ["panels/angle_pill.svg", "52 52 52 52", 104],
  "pill-fuel": ["panels/fuel_frame.svg", "62.5 62.5 62.5 62.5", 125],
  "coin-pill": ["panels/coin_counter.svg", "66 66 66 66", 132],
  popup: ["panels/popup_cream.svg", "46 46 46 46", 0],
  "up-panel": ["panels/upgrade_panel.svg", "76 76 76 76", 0],
  "up-row": ["panels/upgrade_row.svg", "64 64 64 64", 0],
  track: ["health/track.svg", "36 36 36 36", 72],
  "fill-green": ["health/fill_green.svg", "27 27 27 27", 54],
  "fill-red": ["health/fill_red.svg", "27 27 27 27", 54],
};

let injected = false;

/** Writes the 9-slice rules (they need the bundled asset URLs) once. */
export function installKitCss() {
  if (injected) return;
  injected = true;
  let css = "";
  let hover = "";
  for (const [shape, { art, slice, h, kb }] of Object.entries(SHAPES)) {
    css += `.b.s-${shape}{border-image-slice:${slice} fill;--k:${(slice / h).toFixed(3)};--kb:${kb}}\n`;
    if (art === "tab") continue;
    for (const c of COLORS) {
      const base = `buttons/${art}_${c}`;
      css += `.b.s-${shape}.c-${c}{border-image-source:url("${asset(base + "_normal.svg")}")}\n`;
      css += `.b.s-${shape}.c-${c}:active:not(.dis){border-image-source:url("${asset(base + "_pressed.svg")}")}\n`;
      hover += `.b.s-${shape}.c-${c}:hover:not(.dis):not(:active){border-image-source:url("${asset(base + "_hover.svg")}")}\n`;
    }
    css += `.b.s-${shape}.dis{border-image-source:url("${asset(`buttons/${art}_disabled.svg`)}")}\n`;
  }
  // Hover art only where there is a mouse (on phones :hover sticks after a tap).
  css += `@media (hover: hover) {\n${hover}}\n`;
  css += `.b.s-tab.c-yellow{border-image-source:url("${asset("tabs/tab_yellow.svg")}")}\n`;
  css += `.b.s-tab.c-blue{border-image-source:url("${asset("tabs/tab_blue.svg")}")}\n`;
  for (const [name, [file, slice, h]] of Object.entries(PANELS)) {
    const parts = slice.split(" ").map(Number);
    const width = h ? `calc(var(--bh) * ${(parts[0] / h).toFixed(3)}) calc(var(--bh) * ${(parts[1] / h).toFixed(3)})` : "";
    css += `.p-${name}{border-style:solid;border-color:transparent;border-image:url("${asset(file)}") ${slice} fill / ${width || "var(--pw, 36px)"} stretch}\n`;
  }
  css += `.badge{background-image:url("${asset("badges/counter_blank.svg")}")}\n`;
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
export function meter(fill: "green" | "red", cls = ""): HTMLElement {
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
  for (let i = 0; i < total; i++) segs += img(`meters/segment_${i < filled ? "green" : "gray"}.svg`, "seg");
  return `<div class="ltrack">${segs}</div>`;
}

export function starsHtml(n: number, max = 3): string {
  let s = "";
  for (let i = 0; i < max; i++) s += icon(i < n ? "star_gold" : "star_empty", "star");
  return s;
}

/** Health card: blank card art, tank portrait, live name and a meter (track + fill) on top. */
export function healthCard(side: "player" | "enemy", name: string): HTMLElement {
  const c = el("div", `hcard ${side}`, `${img(`health/${side}_card.svg`, "bg")}${img(`health/${side}_portrait.png`, "portrait")}<div class="who">${name}</div>`);
  c.append(meter(side === "player" ? "green" : "red", "hmeter"));
  return c;
}
