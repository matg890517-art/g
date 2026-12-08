// Draws the daily-chest icon in the style of the v3 icon set (128×128, dark #1D2236 outline 7.2,
// three-stop top-to-bottom gradients, a darker copy 7 px lower for depth, light from the top).
// Our own art, drawn in code. Run:  node tools/make-chest-icon.mjs
// Writes art/svg/chest.svg (master) and art/assets-v3/icons/chest.svg; tools/import-ui-png.mjs
// turns that into the PNG the game loads.
// Never hand-edit the output: change this script and run it again.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTLINE = "#1D2236";
const W = 7.2; // outline width, as in the v3 icons

// Palette: base colour per part; light and dark shades are mixed from it.
const PALETTE = {
  wood: "#c9772f",
  woodDrop: "#7a4216",
  gold: "#ffb923",
  goldDrop: "#a8700f",
  highlight: "#ffe0a8",
};

const hex = (n) => n.toString(16).padStart(2, "0");
function mix(c, to, t) {
  const a = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const b = to === "white" ? [255, 255, 255] : [0, 0, 0];
  return "#" + a.map((v, i) => hex(Math.round(v + (b[i] - v) * t))).join("");
}

const defs = [];
/** Vertical three-stop gradient (light top, base at 38%, dark bottom), like the v3 set. */
function grad(id, base) {
  defs.push(
    `<linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${mix(base, "white", 0.25)}"/><stop offset="38%" stop-color="${base}"/><stop offset="100%" stop-color="${mix(base, "black", 0.2)}"/></linearGradient>`,
  );
  return `url(#${id})`;
}

const wood = grad("chest_wood", PALETTE.wood);
const woodLid = grad("chest_lid", mix(PALETTE.wood, "white", 0.08));
const gold = grad("chest_gold", PALETTE.gold);

const shapes = [];
const stroke = `stroke="${OUTLINE}" stroke-width="${W}" stroke-linejoin="round" stroke-linecap="round"`;
const rect = (x, y, w, h, r, fill, extra = stroke) => shapes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`);
const path = (d, fill, extra = stroke) => shapes.push(`<path d="${d}" fill="${fill}" ${extra}/>`);

// Lid: flat front with a rounded top (arched chest lid).
const lid = (dy) => `M18 ${62 + dy} L18 ${44 + dy} Q18 ${24 + dy} 40 ${24 + dy} L88 ${24 + dy} Q110 ${24 + dy} 110 ${44 + dy} L110 ${62 + dy} Z`;

// Depth: darker copies 7 px lower.
rect(18, 62 + 7, 92, 44, 10, PALETTE.woodDrop);
path(lid(7), PALETTE.woodDrop);
// Body and lid.
rect(18, 62, 92, 44, 10, wood);
path(lid(0), woodLid);
// Gold bands over lid and body (left and right), and the rim between them.
for (const x of [30, 88]) {
  rect(x, 26, 10, 78, 3, gold, `stroke="${OUTLINE}" stroke-width="4"`);
}
rect(16, 56, 96, 12, 5, gold);
// Lock plate with a keyhole.
rect(52, 52, 24, 30, 6, gold);
shapes.push(`<circle cx="64" cy="64" r="4.6" fill="${OUTLINE}"/>`);
shapes.push(`<rect x="61.6" y="64" width="4.8" height="10" rx="2" fill="${OUTLINE}"/>`);
// Light from the top: a soft highlight along the lid's arch.
shapes.push(`<path d="M28 44 Q28 32 42 32 L86 32 Q100 32 100 44" fill="none" stroke="${PALETTE.highlight}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs>${defs.join("")}</defs>${shapes.join("")}</svg>\n`;

for (const out of ["art/svg/chest.svg", "art/assets-v3/icons/chest.svg"]) {
  const p = resolve(ROOT, out);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, svg);
  console.log("wrote", out);
}
writeFileSync(
  resolve(ROOT, "art/svg/manifest.json"),
  JSON.stringify(
    {
      note: "Icons drawn in code (tools/make-chest-icon.mjs), not part of the owner's v3 set.",
      assets: [{ name: "chest", file: "art/svg/chest.svg", size: [128, 128], anchor: "centre", usedIn: ["home: daily chest button", "daily chest popup", "day 7 tile"] }],
    },
    null,
    2,
  ) + "\n",
);
console.log("wrote art/svg/manifest.json");
