/**
 * Code-drawn art for the 1.1 additions (fire bubble, fish bubble, rainbow bubble, long-aim icon),
 * drawn to sit next to the approved glossy pack: same 128 px bubble, light from the top left,
 * dark rim, white gloss. Never hand-edit the output; change this script and run it again:
 *
 *   pnpm art        (= vite-node tools/make-svg-art.ts)
 *
 * Writes public/art/*.svg (Phaser rasterises them at load time, see BootScene), art/manifest.json and
 * art/contact-sheet.svg (every asset next to a pack bubble, on mid-grey and on dark, for the owner's
 * review; open it in a browser). No dependencies: plain strings only.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const S = 128; // bubble texture size, same as the art pack
const C = S / 2;
const R = 59; // bubble radius: 2+ px padding inside the canvas
const RIM = 4; // rim line, about 3% of the width

/** Base, light and dark of each colour; one outline (rim) and one shadow colour. */
const P = {
  ember: { base: "#3a2340", light: "#6a3f66", dark: "#1c1022" },
  flame: { base: "#ff8a1f", light: "#ffd84a", dark: "#e2431c" },
  glass: { base: "#cfe9ff", light: "#ffffff", dark: "#7fb4e6" },
  fish: { base: "#ff9a3c", light: "#ffc76e", dark: "#d4641c" },
  fin: { base: "#ff7a2a", dark: "#c4501a" },
  plus: { base: "#46c43a", dark: "#2e8a26" },
  rainbow: ["#e8453c", "#f5c330", "#43b649", "#3a8ee6", "#9b59d0"],
  outline: "#1e2a44",
  shadow: "#0b1a2a",
  white: "#ffffff",
} as const;

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** White gloss: big soft oval top left, small dot bottom right (the pack's light). */
function gloss(alpha = 0.85): string {
  return `<ellipse cx="${C - 27}" cy="${C - 30}" rx="15" ry="8" transform="rotate(-35 ${C - 27} ${C - 30})" fill="${P.white}" fill-opacity="${alpha}"/>
<circle cx="${C - 40}" cy="${C - 12}" r="3.5" fill="${P.white}" fill-opacity="${alpha * 0.7}"/>
<circle cx="${C + 30}" cy="${C + 27}" r="4" fill="${P.white}" fill-opacity="${alpha * 0.5}"/>`;
}

/** Sphere shading laid over a flat fill: lighter top left, darker rim. */
function shading(id: string): string {
  return `<defs><radialGradient id="${id}" cx="0.38" cy="0.34" r="0.7">
<stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/>
<stop offset="0.85" stop-color="#000000" stop-opacity="0.12"/><stop offset="1" stop-color="#000000" stop-opacity="0.35"/></radialGradient></defs>
<circle cx="${C}" cy="${C}" r="${R}" fill="url(#${id})"/>`;
}

/** Fire bubble: dark ember glass with a flame inside and a warm glow. */
function fire(): string {
  const flame = (s: number, fill: string) => {
    const k = (v: number) => (v * s).toFixed(1);
    return `<path transform="translate(${C} ${C + 30})" fill="${fill}" d="M 0 0 C ${k(-30)} 0 ${k(-34)} ${k(-26)} ${k(-20)} ${k(-44)} C ${k(-16)} ${k(-30)} ${k(-8)} ${k(-28)} ${k(-6)} ${k(-34)} C ${k(-10)} ${k(-50)} ${k(-2)} ${k(-62)} ${k(8)} ${k(-70)} C ${k(6)} ${k(-54)} ${k(18)} ${k(-48)} ${k(24)} ${k(-38)} C ${k(28)} ${k(-30)} ${k(30)} ${k(-20)} ${k(26)} ${k(-10)} C ${k(22)} ${k(-2)} ${k(12)} 0 0 0 Z"/>`;
  };
  return svg(S, S, `<defs>
<radialGradient id="emb" cx="0.5" cy="0.62" r="0.6"><stop offset="0" stop-color="#8a3a2a"/><stop offset="0.55" stop-color="${P.ember.base}"/><stop offset="1" stop-color="${P.ember.dark}"/></radialGradient>
<radialGradient id="glow" cx="0.5" cy="0.6" r="0.5"><stop offset="0" stop-color="${P.flame.base}" stop-opacity="0.7"/><stop offset="1" stop-color="${P.flame.base}" stop-opacity="0"/></radialGradient>
<linearGradient id="fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${P.flame.dark}"/><stop offset="1" stop-color="${P.flame.base}"/></linearGradient>
<linearGradient id="fl2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${P.flame.base}"/><stop offset="1" stop-color="${P.flame.light}"/></linearGradient></defs>
<circle cx="${C}" cy="${C}" r="${R}" fill="url(#emb)"/>
<circle cx="${C}" cy="${C + 6}" r="${R - 8}" fill="url(#glow)"/>
${flame(1, "url(#fl)")}${flame(0.58, "url(#fl2)")}
<ellipse cx="${C}" cy="${C + 31}" rx="16" ry="4" fill="${P.flame.light}" fill-opacity="0.8"/>
${shading("sh")}
<circle cx="${C}" cy="${C}" r="${R - RIM / 2}" fill="none" stroke="${P.flame.dark}" stroke-width="${RIM}"/>
${gloss(0.8)}`);
}

/** Fish bubble: clear glass (like the trapped puffling's) with an orange fish and a green plus badge. */
function fish(): string {
  return svg(S, S, `<defs>
<radialGradient id="gl" cx="0.4" cy="0.36" r="0.68"><stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="0.7" stop-color="${P.glass.base}" stop-opacity="0.45"/><stop offset="1" stop-color="${P.glass.dark}" stop-opacity="0.85"/></radialGradient>
<linearGradient id="fb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.fish.light}"/><stop offset="1" stop-color="${P.fish.dark}"/></linearGradient></defs>
<circle cx="${C}" cy="${C}" r="${R}" fill="url(#gl)"/>
<g transform="translate(${C - 2} ${C + 2}) rotate(-12)">
  <path d="M 24 0 L 44 -18 L 40 0 L 44 18 Z" fill="${P.fin.base}" stroke="${P.fin.dark}" stroke-width="4" stroke-linejoin="round"/>
  <ellipse cx="0" cy="0" rx="32" ry="21" fill="url(#fb)" stroke="${P.fish.dark}" stroke-width="4"/>
  <path d="M -6 -19 Q 4 -32 16 -17 Z" fill="${P.fin.base}" stroke="${P.fin.dark}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M 4 -16 Q -2 0 4 16" fill="none" stroke="${P.fish.dark}" stroke-width="3" stroke-linecap="round"/>
  <circle cx="-17" cy="-5" r="7" fill="${P.white}"/><circle cx="-18" cy="-5" r="4" fill="${P.outline}"/>
  <path d="M -30 6 Q -25 10 -21 7" fill="none" stroke="${P.fish.dark}" stroke-width="3" stroke-linecap="round"/>
</g>
<circle cx="${C}" cy="${C}" r="${R - RIM / 2}" fill="none" stroke="${P.glass.dark}" stroke-width="${RIM}"/>
${gloss(0.85)}
<circle cx="${C + 34}" cy="${C + 34}" r="20" fill="${P.plus.dark}"/>
<circle cx="${C + 34}" cy="${C + 32}" r="18" fill="${P.plus.base}"/>
<rect x="${C + 34 - 3.5}" y="${C + 32 - 11}" width="7" height="22" rx="2.5" fill="${P.white}"/>
<rect x="${C + 34 - 11}" y="${C + 32 - 3.5}" width="22" height="7" rx="2.5" fill="${P.white}"/>`);
}

/** Rainbow bubble (the boost shot): five colour wedges under sphere shading and gloss. */
function rainbow(): string {
  const n = P.rainbow.length;
  const wedges = P.rainbow.map((col, i) => {
    const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2 - 0.3;
    const a1 = a0 + (Math.PI * 2) / n;
    const p = (a: number) => `${(C + Math.cos(a) * R).toFixed(2)} ${(C + Math.sin(a) * R).toFixed(2)}`;
    return `<path d="M ${C} ${C} L ${p(a0)} A ${R} ${R} 0 0 1 ${p(a1)} Z" fill="${col}"/>`;
  }).join("");
  return svg(S, S, `<defs><clipPath id="cl"><circle cx="${C}" cy="${C}" r="${R}"/></clipPath>
<radialGradient id="core" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
<g clip-path="url(#cl)">${wedges}</g>
<circle cx="${C}" cy="${C}" r="24" fill="url(#core)"/>
${shading("sh")}
<circle cx="${C}" cy="${C}" r="${R - RIM / 2}" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="${RIM}"/>
${gloss(0.9)}`);
}

/** Long-aim icon for a round button: a dotted path that bounces off a wall into a target ring. */
function aimIcon(): string {
  const dots: string[] = [];
  const pts: [number, number][] = [[34, 110], [96, 64], [40, 18]];
  for (let k = 0; k < pts.length - 1; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
    for (let t = 0; t < 1; t += 0.2) dots.push(`<circle cx="${x0 + (x1 - x0) * t}" cy="${y0 + (y1 - y0) * t}" r="${7 - k}" fill="${P.white}"/>`);
  }
  return svg(S, S, `<g stroke="${P.outline}" stroke-opacity="0.35" stroke-width="3">${dots.join("")}</g>
<rect x="104" y="20" width="9" height="90" rx="4" fill="${P.white}" fill-opacity="0.85"/>
<circle cx="34" cy="20" r="14" fill="none" stroke="${P.white}" stroke-width="6"/>
<circle cx="34" cy="20" r="4" fill="${P.white}"/>`);
}

interface Asset { name: string; draw: () => string; w: number; h: number; used: string }
const ASSETS: Asset[] = [
  { name: "fire", draw: fire, w: S, h: S, used: "fire bubble on the board (levels 21+), editor palette" },
  { name: "fish", draw: fish, w: S, h: S, used: "fish (+3 shots) bubble on the board (levels 27+), editor palette" },
  { name: "b5", draw: rainbow, w: S, h: S, used: "rainbow shot (boost) in the shell and in flight; rainbow boost button" },
  { name: "icAim", draw: aimIcon, w: S, h: S, used: "long-aim boost button icon (on the round button art)" },
];

mkdirSync(new URL("art/", ROOT), { recursive: true });
mkdirSync(new URL("public/art/", ROOT), { recursive: true });
const uris: string[] = [];
for (const a of ASSETS) {
  const src = a.draw();
  writeFileSync(new URL(`public/art/${a.name}.svg`, ROOT), src);
  uris.push(`data:image/svg+xml;base64,${Buffer.from(src).toString("base64")}`);
}

writeFileSync(new URL("art/manifest.json", ROOT), JSON.stringify({
  note: "Made by tools/make-svg-art.ts (pnpm art). The PNGs in public/art/ are the approved ChatGPT pack (tools/prep_art.py).",
  assets: ASSETS.map((a) => ({ name: a.name, file: `public/art/${a.name}.svg`, size: [a.w, a.h], loadAt: [a.w, a.h], anchor: [0.5, 0.5], nineSlice: null, used: a.used })),
}, null, 2) + "\n");

// Contact sheet: each asset, then a pack bubble for scale, on mid-grey and on dark.
const cell = 160;
uris.push(`data:image/png;base64,${readFileSync(new URL("public/art/b2.png", ROOT)).toString("base64")}`);
const row = (y: number, bg: string) => `<rect x="0" y="${y}" width="${cell * uris.length}" height="${cell}" fill="${bg}"/>` +
  uris.map((u, i) => `<image x="${i * cell + 16}" y="${y + 16}" width="128" height="128" href="${u}"/>`).join("");
writeFileSync(new URL("art/contact-sheet.svg", ROOT), svg(cell * uris.length, cell * 2, row(0, "#808080") + row(cell, "#1b2230")));
console.log(`wrote ${ASSETS.length} assets, art/manifest.json, art/contact-sheet.svg`);
