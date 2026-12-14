/*
 * make-svg-art.ts — Milo & Toto's code-drawn puzzle parts:  pnpm art
 *   art/svg/<part>.svg      every part, in on-screen pixels
 *   src/art/<part>.png      the same part rendered at 3x (the game ships PNG only)
 *   art/manifest.json       name, files, on-screen size, anchor, where it is used
 *   art/contact-sheet.png   every part on mid-grey and on dark, for the owner's review
 * The parts are split so the game can move them: the button cap sinks into its socket,
 * the lever arm swings on its pivot and the gate panel slides up into its frame.
 * Never hand-edit the output; change this script and run it again.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const SCALE = 3;

// ---- palette: base / light / dark, one outline, one shadow (matches the owner's jungle-temple art) ----
const P = {
  outline: "#4a2e17",
  shadow: "rgba(40,24,10,0.28)",
  hole: "#2b1a0e",
  stone: ["#dcb878", "#f3d9a0", "#a9824a"],
  stoneDeep: ["#c49a5e", "#dcb878", "#8f6a3a"],
  brass: ["#e8b13a", "#ffdb74", "#a8741c"],
  red: ["#e2402f", "#ff8466", "#9e2219"],
  green: ["#5fc63c", "#b6f07a", "#2f8a1e"],
  moss: ["#8cc63f", "#b9e25c", "#5e8f22"],
  dark: ["#26352b", "#3c5444", "#141d17"],
  nut: ["#8a5a2e", "#b88350", "#5a3818"],
  wood: ["#b07a3e", "#d9a463", "#7a4f22"],
};
const OW = 2;                                    // outline width in on-screen px, the same on every part

const grad = (id: string, [base, light, dark]: string[], dir: "v" | "d" = "d") =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${dir === "v" ? 0 : 1}" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`;
export const PAD = 2;                            // clear border round every part (not the doorway fills, which are clipped to the doorway)
const svg = (w: number, h: number, defs: string, body: string, pad = PAD) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 2 * pad}" height="${h + 2 * pad}" viewBox="${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}"><defs>${defs}</defs>${body}</svg>`;
const ol = `stroke="${P.outline}" stroke-width="${OW}" stroke-linejoin="round"`;
/** A clump of moss: overlapping round blobs from x0 to x1 sitting on y, with a few drips hanging below.
 *  The outline is a slightly bigger copy of the blobs underneath, so the blobs merge into one shape. */
function moss(x0: number, x1: number, y: number, r = 3.6, hang = 0) {
  const blobs: [number, number, number][] = [];
  const n = Math.max(2, Math.round((x1 - x0) / (r * 1.3)));
  for (let i = 0; i <= n; i++) {
    const rr = r * (0.8 + 0.4 * (((i * 7) % 5) / 4));
    blobs.push([x0 + ((x1 - x0) * i) / n, y - rr * 0.25, rr]);
  }
  for (let i = 0; i < Math.floor(hang / 3); i++) {                 // drips hanging over the edge
    const x = x0 + (x1 - x0) * ((i * 0.37 + 0.15) % 1), d = 3 + ((i * 5) % 3) * hang * 0.25;
    blobs.push([x, y + d, r * 0.62], [x, y + d * 0.5, r * 0.7]);
  }
  const ring = blobs.map(([x, cy, rr]) => `<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(rr + OW * 0.6).toFixed(1)}" fill="${P.outline}"/>`).join("");
  const fill = blobs.map(([x, cy, rr]) => `<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr.toFixed(1)}" fill="url(#moss)"/>`).join("");
  const shine = blobs.filter((_, i) => i % 2 === 0 && i <= n).map(([x, cy, rr]) => `<circle cx="${(x - rr * 0.3).toFixed(1)}" cy="${(cy - rr * 0.35).toFixed(1)}" r="${(rr * 0.38).toFixed(1)}" fill="${P.moss[1]}"/>`).join("");
  return `<g>${ring}${fill}${shine}</g>`;
}

type Part = { name: string; w: number; h: number; pad: number; svg: string; anchor: [number, number]; usedIn: string };
const parts: Part[] = [];
const add = (name: string, w: number, h: number, defs: string, body: string, anchor: [number, number], usedIn: string, pad = PAD) =>
  parts.push({ name, w, h, pad, svg: svg(w, h, defs, body, pad), anchor, usedIn });

// ---- pressure button: stone base with a brass socket, a dome cap that sinks in, the socket's front lip ----
add("sw-button-base", 56, 24, grad("stone", P.stone) + grad("brass", P.brass, "v") + grad("moss", P.moss, "v"), `
  <ellipse cx="28" cy="21.5" rx="25" ry="2.5" fill="${P.shadow}"/>
  <rect x="3" y="8" width="50" height="13" rx="4" fill="url(#stone)" ${ol}/>
  <rect x="6" y="12.5" width="44" height="2.4" rx="1.2" fill="${P.stone[1]}" opacity="0.75"/>
  <ellipse cx="28" cy="9" rx="19" ry="5.5" fill="url(#brass)" ${ol}/>
  <ellipse cx="28" cy="9" rx="15" ry="3.6" fill="${P.hole}"/>
  ${moss(4, 14, 9, 3.2, 3)}`, [0.5, 9 / 24], "level 1 red button (socket centre is the anchor)");
add("sw-button-lip", 56, 24, grad("brass", P.brass, "v"), `
  <path d="M9 9 A19 5.5 0 0 0 47 9 L43 9 A15 3.6 0 0 1 13 9 Z" fill="url(#brass)" stroke="${P.outline}" stroke-width="1.6" stroke-linejoin="round"/>`,
  [0.5, 9 / 24], "drawn over the cap so it sinks into the socket");
for (const [name, col, used] of [["sw-button-cap", P.red, "button up"], ["sw-button-cap-on", P.green, "button held down"]] as const)
  add(name, 34, 18, grad("cap", col), `
    <path d="M3 16 C3 1.5 31 1.5 31 16 Z" fill="url(#cap)" ${ol}/>
    <ellipse cx="11.5" cy="8" rx="4.6" ry="2.4" fill="${col[1]}" opacity="0.9" transform="rotate(-18 11.5 8)"/>`,
    [0.5, 16 / 18], used);

// ---- lever: brass mount on a stone block, an arm with a red ball that swings on the pivot ----
add("sw-lever-base", 48, 24, grad("stone", P.stone) + grad("brass", P.brass) + grad("moss", P.moss, "v"), `
  <ellipse cx="24" cy="21.5" rx="21" ry="2.5" fill="${P.shadow}"/>
  <rect x="4" y="11" width="40" height="10" rx="3" fill="url(#stone)" ${ol}/>
  <rect x="7" y="14" width="34" height="2.2" rx="1.1" fill="${P.stone[1]}" opacity="0.75"/>
  <path d="M11 12 A13 10.5 0 0 1 37 12 Z" fill="url(#brass)" ${ol}/>
  <path d="M15.5 11 A8.5 6 0 0 1 32.5 11 Z" fill="${P.hole}"/>
  ${moss(33, 41, 11.5, 3, 3)}`, [0.5, 11 / 24], "level 1 switches (the pivot is the anchor)");
add("sw-lever-arm", 20, 50, grad("brass", P.brass) + grad("ball", P.red), `
  <rect x="7.5" y="12" width="5" height="34" rx="2.5" fill="url(#brass)" ${ol}/>
  <circle cx="10" cy="10" r="8" fill="url(#ball)" ${ol}/>
  <circle cx="7.2" cy="7.2" r="2.6" fill="#fff" opacity="0.7"/>
  <circle cx="10" cy="45" r="4" fill="url(#brass)" ${ol}/>`, [0.5, 45 / 50], "swings over on every flip (left off, right on); hangs upside down under a bracket");

// ---- Toto's coconut: a round brown nut with hairy streaks and the three "eyes" (it spins in flight) ----
add("coconut", 22, 22, `<radialGradient id="nut" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="${P.nut[1]}"/><stop offset="0.6" stop-color="${P.nut[0]}"/><stop offset="1" stop-color="${P.nut[2]}"/></radialGradient>`, `
  <circle cx="11" cy="11" r="9.6" fill="url(#nut)" ${ol}/>
  <path d="M5 8 Q8 6 10 7 M12 15 Q15 16 17 14 M6 14 Q7 16 9 16.5 M14 5.5 Q16 6.5 17 8.5" stroke="${P.nut[2]}" stroke-width="1.1" fill="none" stroke-linecap="round"/>
  <circle cx="10" cy="10" r="1.3" fill="${P.hole}"/><circle cx="13" cy="10.4" r="1.3" fill="${P.hole}"/><circle cx="11.5" cy="12.8" r="1.3" fill="${P.hole}"/>
  <ellipse cx="7.5" cy="6.5" rx="2.6" ry="1.5" fill="#fff" opacity="0.45" transform="rotate(-30 7.5 6.5)"/>`, [0.5, 0.5], "Toto's thrown coconut (flips switches)");

// ---- ladder: one block of a wooden ladder (two rails, one rung, a rope lashing); stacked to any height ----
add("ladder", 40, 40, grad("wd", P.wood) + grad("rg", P.wood, "v"), `
  <rect x="4" y="-1" width="7" height="42" fill="url(#wd)" stroke="${P.outline}" stroke-width="1.6"/>
  <rect x="29" y="-1" width="7" height="42" fill="url(#wd)" stroke="${P.outline}" stroke-width="1.6"/>
  <rect x="9" y="17" width="22" height="6" rx="2" fill="url(#rg)" stroke="${P.outline}" stroke-width="1.6"/>
  <path d="M5 16 L10 24 M10 16 L5 24 M30 16 L35 24 M35 16 L30 24" stroke="${P.moss[2]}" stroke-width="1.4" stroke-linecap="round"/>
  <rect x="5.5" y="0" width="2" height="40" fill="${P.wood[1]}" opacity="0.6"/>
  <rect x="30.5" y="0" width="2" height="40" fill="${P.wood[1]}" opacity="0.6"/>`, [0, 0], "ladders, one per block (tiles straight down)", 0);

// ---- key gate: dark doorway, a locked stone panel that slides up, and the stone frame in front ----
const GW = 117, GH = 130, OX = 16, OY = 16, OWD = 85, OHT = 110;   // frame size and the doorway inside it
add("gate-back", OWD, OHT, `<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.dark[2]}"/><stop offset="1" stop-color="${P.dark[1]}"/></linearGradient>`, `
  <path d="M0 ${OHT} V10 Q0 0 10 0 H${OWD - 10} Q${OWD} 0 ${OWD} 10 V${OHT} Z" fill="url(#d)"/>
  <ellipse cx="${OWD / 2}" cy="${OHT - 6}" rx="30" ry="5" fill="${P.dark[1]}" opacity="0.8"/>`, [0, 0], "behind the gate panel", 0);
{
  let blocks = "";
  for (const y of [28, 56, 84]) blocks += `<rect x="4" y="${y}" width="${OWD - 8}" height="2.2" rx="1.1" fill="${P.stoneDeep[2]}" opacity="0.8"/>`;
  for (const [x, y] of [[30, 3], [56, 31], [24, 59], [58, 87]]) blocks += `<rect x="${x}" y="${y}" width="2.2" height="24" rx="1.1" fill="${P.stoneDeep[2]}" opacity="0.8"/>`;
  let rivets = "";
  for (const by of [16, 94]) for (const x of [9, 25, 60, 76]) rivets += `<circle cx="${x}" cy="${by + 3.5}" r="1.9" fill="${P.brass[2]}" stroke="${P.outline}" stroke-width="1"/>`;
  add("gate-panel", OWD, OHT, grad("st", P.stoneDeep) + grad("brass", P.brass, "v"), `
    <rect x="1" y="1" width="${OWD - 2}" height="${OHT - 2}" rx="3" fill="url(#st)" ${ol}/>
    ${blocks}
    <rect x="1" y="16" width="${OWD - 2}" height="7" fill="url(#brass)" ${ol}/>
    <rect x="1" y="94" width="${OWD - 2}" height="7" fill="url(#brass)" ${ol}/>
    ${rivets}
    <rect x="29" y="40" width="27" height="30" rx="6" fill="url(#brass)" ${ol}/>
    <circle cx="42.5" cy="51" r="4.2" fill="${P.hole}"/>
    <path d="M39.6 53 L45.4 53 L44 63 L41 63 Z" fill="${P.hole}"/>`, [0, 0], "the locked gate; slides up into the frame when the key touches it", 0);
}
{
  let bricks = "";
  for (const x of [2, GW - 16]) for (let y = 34; y < GH - 6; y += 22) bricks += `<rect x="${x + 2}" y="${y}" width="10" height="2.2" rx="1.1" fill="${P.stone[2]}" opacity="0.85"/>`;
  add("gate-frame", GW, GH, grad("stone", P.stone) + grad("key", [P.stone[1], "#fff0c8", P.stone[0]]) + grad("moss", P.moss, "v"), `
    <rect x="2" y="12" width="${OX}" height="${GH - 14}" rx="3" fill="url(#stone)" ${ol}/>
    <rect x="${GW - OX - 2}" y="12" width="${OX}" height="${GH - 14}" rx="3" fill="url(#stone)" ${ol}/>
    ${bricks}
    <rect x="1" y="3" width="${GW - 2}" height="${OY + 3}" rx="5" fill="url(#stone)" ${ol}/>
    <rect x="4" y="7" width="${GW - 8}" height="2.4" rx="1.2" fill="${P.stone[1]}" opacity="0.8"/>
    <path d="M${GW / 2 - 11} 1 H${GW / 2 + 11} L${GW / 2 + 8} ${OY + 5} H${GW / 2 - 8} Z" fill="url(#key)" ${ol}/>
    ${moss(6, 36, 7, 3.6, 12)}
    ${moss(GW - 30, GW - 8, 7, 3.4, 9)}`, [OX / GW, OY / GH], `frame round the doorway; the doorway starts ${OX},${OY} px in`);
}

// ---- write the SVGs, the PNGs, the manifest and the contact sheet ----
mkdirSync("art/svg", { recursive: true });
for (const p of parts) {
  writeFileSync(`art/svg/${p.name}.svg`, p.svg);
  writeFileSync(`src/art/${p.name}.png`, new Resvg(p.svg, { fitTo: { mode: "zoom", value: SCALE }, background: "rgba(0,0,0,0)" }).render().asPng());
}
writeFileSync("art/manifest.json", JSON.stringify({
  game: "Milo & Toto", made: "tools/make-svg-art.ts", pngScale: SCALE,
  note: "size and anchor are in on-screen pixels of the 1600x900 world, without the clear border pad; the PNG is (size + 2 pad) x pngScale",
  parts: parts.map((p) => ({ name: p.name, svg: `svg/${p.name}.svg`, png: `../src/art/${p.name}.png`, size: [p.w, p.h], pad: p.pad, anchor: p.anchor, nineSlice: null, usedIn: p.usedIn })),
}, null, 2) + "\n");

const cell = 150;
// the parts share gradient names, so give each one its own ids on the sheet
const inner = (p: Part) => p.svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")
  .replace(/id="(\w+)"/g, `id="${p.name}-$1"`).replace(/url\(#(\w+)\)/g, `url(#${p.name}-$1)`);
const SW = parts.length * cell, SH = cell * 2;
let sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}"><rect width="${SW}" height="${cell}" fill="#8a8a8a"/><rect y="${cell}" width="${SW}" height="${cell}" fill="#1d1a2b"/>`;
parts.forEach((p, i) => {
  const w = p.w + 2 * p.pad, h = p.h + 2 * p.pad, k = Math.min((cell - 20) / w, (cell - 20) / h, 3);
  for (const row of [0, 1]) sheet += `<svg x="${i * cell + (cell - w * k) / 2}" y="${row * cell + (cell - h * k) / 2}" width="${w * k}" height="${h * k}" viewBox="${-p.pad} ${-p.pad} ${w} ${h}">${inner(p)}</svg>`;
});
writeFileSync("art/contact-sheet.png", new Resvg(sheet + "</svg>", { fitTo: { mode: "original" } }).render().asPng());
console.log(`${parts.length} parts → art/svg, src/art (x${SCALE}), art/manifest.json, art/contact-sheet.png`);
