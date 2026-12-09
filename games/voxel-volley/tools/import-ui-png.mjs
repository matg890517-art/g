/**
 * Imports the owner's v3 UI art (art/assets-v3) into the game as PNG sprites — only the files the
 * game uses, no SVG ships. Each sprite is rendered from its v3 master with resvg:
 *   buttons, panels, meters: 3x the logical size (the same size as the v3 PNG exports, so the
 *   9-slice numbers in src/ui/kit.ts are the SVG numbers x 3); icons 192 px; logo 1200 px wide.
 * A few sprites are colour variants of a v3 master (the colour swaps below), as in the designs.
 * The painted tanks (PNG only in v3) are cropped to their pixels and scaled down.
 * Icons: a PNG in art/icons-png with the icon's name (e.g. home.png) replaces the SVG render —
 * used as it is, cropped to its pixels, never scaled up. Six there come from the owner's default
 * package; the empty star is the gold one in slate grey unless star_empty.png is there too.
 * The 2D effect and world art is NOT imported: the world is all 3D voxels (owner rule).
 * Run: node tools/import-ui-png.mjs   (commit the outputs; never hand-edit them)
 */
import fs from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";

const SRC = "art/assets-v3";
const OUT = "src/assets/ui";
const SCALE = 3;

const COLORS = ["green", "blue", "orange", "yellow", "purple", "red", "white"];
/** [output path, v3 master, width in px or a scale, colour swaps]. */
const SPRITES = [];
const add = (out, src, size = { scale: SCALE }, swaps = []) => SPRITES.push({ out, src, size, swaps });

// Buttons: normal art only (pressed = CSS), the navy disabled art, the two tabs.
for (const c of COLORS) add(`buttons/button_${c}_square.png`, `buttons/button_${c}_square_normal.svg`);
for (const c of ["green", "blue", "orange", "white", "red"]) add(`buttons/button_${c}_wide.png`, `buttons/button_${c}_wide_normal.svg`);
for (const c of ["green", "blue"]) add(`buttons/button_${c}_compact.png`, `buttons/button_${c}_compact_normal.svg`);
for (const c of ["green", "orange"]) add(`buttons/button_${c}_cta.png`, `buttons/button_${c}_cta_normal.svg`);
add("buttons/button_green_price.png", "buttons/button_green_price_normal.svg");
for (const s of ["square", "compact", "wide"]) add(`buttons/button_navy_${s}_disabled.png`, `buttons/button_navy_${s}_disabled.svg`);
add("buttons/tab_yellow.png", "buttons/tab_yellow_selected.svg");
add("buttons/tab_blue.png", "buttons/tab_blue_idle.svg");

// Panels. pill_wide has the yellow rim (Mission, Angle); pill_short the light-blue rim (Fuel);
// pill_blue is pill_short with the blue rim of the design's Wind pill.
for (const p of ["pill_wide", "pill_short", "coin_counter", "popup_cream", "upgrade_panel", "upgrade_row", "victory_banner"]) add(`panels/${p}.png`, `panels/${p}.svg`);
add("panels/pill_blue.png", "panels/pill_short.svg", { scale: SCALE }, [["#B8DCFF", "#3FB0FF"]]);
// panel_navy: the upgrade panel with a navy face, the Hangar design's frame around the cream list.
add("panels/panel_navy.png", "panels/upgrade_panel.svg", { scale: SCALE }, [["#FFFAEC", "#4A5F93"], ["#FFEBC9", "#34477A"], ["#FFE0AD", "#2B3B66"], ["#BFA27D", "#1D2236"], ["#FFFFFF", "#9FB4E6"]]);

// Meters and the counter badge.
for (const m of ["meter_track", "health_green_fill", "level_segment_filled", "level_segment_empty"]) add(`meters/${m}.png`, `meters/${m}.svg`);
add("badges/counter_yellow.png", "badges/counter_yellow.svg", { width: 192 });

// Icons. Cluster uses the grouped bomblets of the HUD design.
const PNG_DIR = "art/icons-png";
const PNG_ICONS = fs.existsSync(PNG_DIR) ? fs.readdirSync(PNG_DIR).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)) : [];
const svgIcon = (name, src, width, swaps = []) => {
  if (!PNG_ICONS.includes(name)) add(`icons/${name}.png`, src, { width }, swaps);
};
const ICONS = ["armor", "chest", "close", "coin", "crosshair", "drive_left", "drive_right", "firepower", "fuel", "hint_bulb", "home", "lock", "missions", "paintbrush", "pause", "play", "plus", "rocket", "sound", "sound_off", "star_empty", "star_gold", "wrench"];
// From the owner's default package (voxel-volley-assets.zip) only armor, coin, firepower, fuel,
// star_gold and wrench are clean cut-outs; its other icons carry bits of the buttons they were cut
// from, so those stay v3 SVG renders until the owner's own PNGs go in art/icons-png.
const slateStar = !PNG_ICONS.includes("star_empty") && PNG_ICONS.includes("star_gold");
for (const i of ICONS) if (!(i === "star_empty" && slateStar)) svgIcon(i, `icons/${i}.svg`, i.startsWith("star") ? 320 : 192);
svgIcon("cluster", "icons/cluster_bomblets.svg", 192);
// The Wind arrow is green in the HUD design.
svgIcon("wind", "icons/wind.svg", 192, [["#9ae3ff", "#c4f774"], ["#74d8ff", "#6fdc2c"], ["#5dadcc", "#3c9d16"]]);

// Logo: the owner's painted title (art/branding/logo.png, from voxel-volley-production-assets),
// not the v3 SVG render.
const LOGO_PNG = "art/branding/logo.png";
if (!fs.existsSync(LOGO_PNG)) add("branding/logo.png", "branding/logo.svg", { width: 1200 });

// Painted tanks: [output, v3 PNG, longest side in px].
const TANKS = [
  ["tanks/player_green_front.png", "tanks/player_green_front.png", 480],
  ["tanks/enemy_red_front.png", "tanks/enemy_red_front.png", 480],
  ["tanks/player_tank_portrait.png", "icons/player_tank_portrait.png", 200],
  ["tanks/enemy_tank_portrait.png", "icons/enemy_tank_portrait.png", 200],
];

/** Greyscale, then a cool slate tint: the empty (not yet earned) star. */
const SLATE = `<filter id="f" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.21 0.5 0.08 0 0.08  0.23 0.52 0.09 0 0.1  0.28 0.6 0.1 0 0.17  0 0 0 1 0"/></filter>`;

/** A PNG cropped to its non-transparent pixels and scaled so its longest side is `size` (never up);
 *  `filter` is an optional SVG <filter id="f"> applied to it. */
function croppedPng(file, size, filter = "") {
  const buf = fs.readFileSync(file);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const svgOf = (x, y, cw, ch) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}" viewBox="${x} ${y} ${cw} ${ch}">${filter ? `<defs>${filter}</defs>` : ""}<image width="${w}" height="${h}" ${filter ? 'filter="url(#f)" ' : ""}href="data:image/png;base64,${buf.toString("base64")}"/></svg>`;
  const px = new Resvg(svgOf(0, 0, w, h)).render().pixels;
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const k = Math.min(1, size / Math.max(cw, ch));
  const fit = cw >= ch ? { mode: "width", value: Math.round(cw * k) } : { mode: "height", value: Math.round(ch * k) };
  return new Resvg(svgOf(x0, y0, cw, ch), { fitTo: fit }).render().asPng();
}

// ---- run ----
fs.rmSync(OUT, { recursive: true, force: true });
let bytes = 0;
const write = (out, png) => {
  const p = path.join(OUT, out);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, png);
  bytes += png.length;
};
for (const s of SPRITES) {
  let svg = fs.readFileSync(path.join(SRC, s.src), "utf8");
  for (const [a, b] of s.swaps) {
    if (!svg.includes(a)) throw new Error(`${s.src}: colour ${a} not found`);
    svg = svg.split(a).join(b);
  }
  const w = Number(/<svg[^>]*\swidth="([\d.]+)"/.exec(svg)[1]);
  const fit = s.size.width ? { mode: "width", value: s.size.width } : { mode: "width", value: Math.round(w * s.size.scale) };
  write(s.out, new Resvg(svg, { fitTo: fit }).render().asPng());
}
for (const [out, src, size] of TANKS) write(out, croppedPng(path.join(SRC, src), size));
// Copied as it is: re-encoding it through resvg makes it about 25% bigger.
if (fs.existsSync(LOGO_PNG)) write("branding/logo.png", fs.readFileSync(LOGO_PNG));
for (const i of PNG_ICONS) write(`icons/${i}.png`, croppedPng(path.join(PNG_DIR, `${i}.png`), i.startsWith("star") ? 320 : 192));
if (slateStar) write("icons/star_empty.png", croppedPng(path.join(PNG_DIR, "star_gold.png"), 320, SLATE));
console.log(`imported ${SPRITES.length + TANKS.length + PNG_ICONS.length + (slateStar ? 1 : 0) + (fs.existsSync(LOGO_PNG) ? 1 : 0)} PNG sprites (${PNG_ICONS.length} icons from ${PNG_DIR}), ${(bytes / 1024).toFixed(0)} KB`);
