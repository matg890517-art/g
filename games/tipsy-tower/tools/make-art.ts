/*
 * make-art.ts — exports Tipsy Tower's code-drawn art:  npx tsx tools/make-art.ts [cover-shot.png ...]
 *   art/svg/<icon>.svg        every UI icon from src/ui/icons.ts
 *   art/manifest.json         name, file, size, anchor, where it is used
 *   art/contact-sheet.png     every icon on mid-grey and on dark, for review
 *   public/cover.png          store cover 16:9 (1280×720), title as outlined paths over a game shot
 *   art/cover-square.png      square cover (1080×1080)
 * Game shots come from tools/cover-shots.mjs (a real render of the game, UI hidden).
 * Never hand-edit the output; change this script or icons.ts and run it again.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { ICONS } from "../src/ui/icons";

mkdirSync("art/svg", { recursive: true });
const USED: Record<string, string> = {
  pause: "HUD top-left", play: "title Play, pause Resume", undo: "HUD", restart: "HUD, pause, win", hint: "HUD", swap: "HUD (split)", skip: "HUD (after 5 fails)",
  soundOn: "title, pause", soundOff: "title, pause", coin: "HUD, levels, win, coins popup", star: "levels, win", starEmpty: "levels, win", lock: "levels",
  levels: "title, pause, win", home: "levels", arrow: "d-pad (rotated)", close: "coins popup", next: "win",
};
const manifest: object[] = [];
for (const [name, svg] of Object.entries(ICONS)) {
  writeFileSync(`art/svg/${name}.svg`, svg);
  manifest.push({ name, file: `svg/${name}.svg`, size: [24, 24], anchor: [0.5, 0.5], nineSlice: null, usedIn: USED[name] ?? "" });
}
writeFileSync("art/manifest.json", JSON.stringify({ game: "Tipsy Tower", palette: "src/render/palette.ts + src/ui/icons.ts ICON_PAL", icons: manifest, covers: ["public/cover.png (1280x720)", "art/cover-square.png (1080x1080)"] }, null, 2));

// Contact sheet: each icon at 64 px on mid-grey and on dark.
const names = Object.keys(ICONS);
const cell = 96, cols = names.length, W = cols * cell, H = cell * 2;
const inner = (svg: string) => svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
let sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${cell}" fill="#8a8a8a"/><rect y="${cell}" width="${W}" height="${cell}" fill="#1d1a2b"/>`;
names.forEach((n, i) => {
  for (const row of [0, 1]) sheet += `<g transform="translate(${i * cell + 16},${row * cell + 16}) scale(${64 / 24})">${inner(ICONS[n])}</g>`;
});
sheet += "</svg>";
writeFileSync("art/contact-sheet.png", new Resvg(sheet, { fitTo: { mode: "original" } }).render().asPng());

// Covers: title as outlined paths (Fredoka Bold, SIL OFL), white fill + coral outline, over a game shot.
const font = opentype.parse(readFileSync("node_modules/@fontsource/fredoka/files/fredoka-latin-700-normal.woff").buffer as ArrayBuffer);
function titlePaths(text: string, size: number, cx: number, baseline: number) {
  const w = font.getAdvanceWidth(text, size);
  return font.getPath(text, cx - w / 2, baseline, size).toPathData(2);
}
function cover(w: number, h: number, shot: string | null, out: string) {
  const img = shot && existsSync(shot) ? `<image href="data:image/png;base64,${readFileSync(shot).toString("base64")}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>` : `<rect width="${w}" height="${h}" fill="#bfe4f7"/>`;
  const size = Math.round(Math.min(w, h * 1.3) * 0.15);
  const square = w === h;
  const top = square ? h * 0.2 : h * 0.24;
  const d1 = titlePaths("Tipsy", size, w / 2, top), d2 = titlePaths("Tower", size, w / 2, top + size * 0.95);
  const stroke = Math.max(6, size * 0.09);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${img}
    <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc8f2" stop-opacity="0.75"/><stop offset="0.45" stop-color="#7cc8f2" stop-opacity="0"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#fade)"/>
    <g transform="translate(0,${size * 0.09})" opacity="0.35"><path d="${d1} ${d2}" fill="#2b2440"/></g>
    <path d="${d1} ${d2}" fill="#d94e5a" stroke="#d94e5a" stroke-width="${stroke}" stroke-linejoin="round" transform="translate(0,${size * 0.05})"/>
    <path d="${d1} ${d2}" fill="#ffffff" stroke="#d94e5a" stroke-width="${stroke}" stroke-linejoin="round" paint-order="stroke"/>
  </svg>`;
  const png = new Resvg(svg, { fitTo: { mode: "original" } }).render().asPng();
  writeFileSync(out, png);
  console.log(`${out}: ${(png.length / 1024).toFixed(0)} KB`);
}
const [shotWide = "art/shot-wide.png", shotSquare = "art/shot-square.png"] = process.argv.slice(2);
mkdirSync("public", { recursive: true });
cover(1280, 720, shotWide, "public/cover.png");
cover(1080, 1080, shotSquare, "art/cover-square.png");
console.log(`art/svg: ${names.length} icons, art/manifest.json, art/contact-sheet.png`);
