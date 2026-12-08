#!/usr/bin/env node
/**
 * Code-drawn badges that the ChatGPT kit does not have (v0.4.0+): the 8 newer ability cards and the
 * Mine / Airstrike boosters. Same look as the kit's round badges: dark outline, light rim, a disc
 * with a top-left light, a soft gloss, and a white symbol with a dark outline.
 *
 *   node tools/make-svg-art.mjs
 *
 * Writes public/assets/icons/<name>.svg (loaded by Phaser with load.svg at 128 px) and
 * art/svg-manifest.json. Never hand-edit the SVGs: change this script and run it again.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "assets", "icons");
const INK = "#1a2240";
const WHITE = "#ffffff";

/** Palette: base, light (top-left of the disc), rim, dark (disc edge). */
const PAL = {
  teal: ["#1f9fb3", "#7fe3ef", "#c9f6fb", "#14707e"],
  steel: ["#6f7f98", "#c4cfdf", "#e6ecf5", "#4a5870"],
  purple: ["#7a48cc", "#c2a2ff", "#e6d8ff", "#53308f"],
  lime: ["#5aa82c", "#b8ee7a", "#e2f9c6", "#3d7a1c"],
  pink: ["#c43a7c", "#ff9ccb", "#ffd9ec", "#8a2456"],
  fire: ["#de4a1e", "#ffae6a", "#ffe0c6", "#9c2e10"],
  bronze: ["#a86a2c", "#e8b77a", "#f7e2c6", "#74461a"],
  red: ["#d63a4c", "#ff9aa6", "#ffdbe0", "#97222f"],
  olive: ["#6f8a2e", "#c3d97a", "#e8f2c4", "#4b5f1c"],
  sky: ["#2f78d0", "#8cc4ff", "#d6eaff", "#1f4f8c"],
};

/** A symbol part: a filled path, or a stroked line of width w. Optional colour for fills. */
const fill = (d, color = WHITE) => ({ kind: "fill", d, color });
const line = (d, w = 6, color = WHITE) => ({ kind: "line", d, w, color });

function circlePath(cx, cy, r) {
  return `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
}

function gearPath(cx, cy, rOut, rIn, teeth) {
  const pts = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const r = i % 4 === 1 || i % 4 === 2 ? rOut : rIn;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return "M" + pts.join(" L") + " Z";
}

/** Shell pointing right: body from x0, tip at x1, centre line y, half height h. */
function shellPath(x0, x1, y, h) {
  const body = x1 - (h * 2.2);
  return `M${x0} ${y - h} H${body} Q${x1} ${y - h * 0.6} ${x1} ${y} Q${x1} ${y + h * 0.6} ${body} ${y + h} H${x0} Z`;
}

const ICONS = {
  // ability cards
  needle_shell: {
    pal: "teal",
    use: "card Needle Shell (needle)",
    parts: [line("M10 36 H22", 5), line("M6 48 H18", 5), line("M10 60 H22", 5), fill(shellPath(24, 84, 48, 6))],
    rotate: -28,
  },
  drill_shell: {
    pal: "steel",
    use: "card Drill Shell (drill)",
    parts: [fill("M42 18 H56 V78 H42 Z", "#ffd36a"), line("M49 26 V36", 3, "#b98a1e"), line("M49 60 V70", 3, "#b98a1e"), fill(shellPath(12, 84, 48, 9))],
  },
  rebound: {
    pal: "purple",
    use: "card Rebound (rebound)",
    parts: [line("M14 66 L40 36 L56 60", 7), line("M56 60 L72 40", 7), fill("M82 28 L78 50 L62 36 Z"), fill(circlePath(40, 36, 7), "#ffe066")],
  },
  skip_shell: {
    pal: "lime",
    use: "card Skip Shell (skip)",
    parts: [line("M14 74 H82", 5), line("M10 26 Q30 30 36 66", 5), line("M36 66 Q46 32 64 34", 5), fill(circlePath(73, 36, 10))],
  },
  seeker: {
    pal: "pink",
    use: "card Seeker (seeker)",
    parts: [
      line(circlePath(56, 42, 18), 6),
      line("M56 14 V22", 5),
      line("M56 62 V70", 5),
      line("M28 42 H36", 5),
      line("M76 42 H84", 5),
      fill(circlePath(56, 42, 6)),
      line("M12 80 Q16 56 34 54", 5),
    ],
  },
  hot_shell: {
    pal: "fire",
    use: "card Hot Shell (hotshell)",
    parts: [
      fill("M48 12 C58 28 72 36 70 56 C69 72 59 82 48 82 C35 82 26 72 26 58 C26 45 35 40 37 28 C42 35 44 40 46 43 C49 33 49 24 48 12 Z"),
      fill("M48 46 C53 54 60 58 59 67 C58 74 53 78 48 78 C42 78 37 74 37 67 C37 60 42 57 44 52 C46 56 47 57 48 58 C49 54 49 50 48 46 Z", "#ffb03a"),
    ],
  },
  scrap_repair: {
    pal: "bronze",
    use: "card Scrap Repair (scrap)",
    parts: [fill(gearPath(42, 54, 24, 18, 8)), fill(circlePath(42, 54, 8), "#74461a"), line("M72 16 V36", 7), line("M62 26 H82", 7)],
  },
  second_wind: {
    pal: "red",
    use: "card Second Wind (secondwind)",
    parts: [
      fill("M48 78 C30 66 16 55 16 39 C16 28 24 20 34 20 C41 20 46 25 48 30 C50 25 55 20 62 20 C72 20 80 28 80 39 C80 55 66 66 48 78 Z"),
      line("M36 52 L48 40 L60 52", 6, "#d63a4c"),
    ],
  },
  // boosters
  mine_drop: {
    pal: "olive",
    use: "booster Mine (Sapper tank)",
    parts: [
      line("M30 44 L24 34", 5),
      line("M48 38 V26", 5),
      line("M66 44 L72 34", 5),
      fill("M20 66 A28 24 0 0 1 76 66 Z"),
      fill("M14 66 H82 V76 H14 Z"),
      fill(circlePath(48, 52, 6), "#ff4a3a"),
    ],
  },
  airstrike: {
    pal: "sky",
    use: "booster Airstrike (Skyhook tank)",
    parts: [
      line("M24 14 V30", 4),
      line("M72 14 V30", 4),
      fill("M36 22 L48 34 L60 22 Z"),
      fill("M48 30 C60 30 64 44 64 56 C64 70 56 82 48 82 C40 82 32 70 32 56 C32 44 36 30 48 30 Z"),
      line("M40 52 H56", 4, "#2f78d0"),
    ],
  },
};

function partSvg(p, pass) {
  if (pass === "outline") {
    if (p.kind === "fill") return `<path d="${p.d}" fill="${INK}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
    return `<path d="${p.d}" fill="none" stroke="${INK}" stroke-width="${p.w + 6}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (p.kind === "fill") return `<path d="${p.d}" fill="${p.color}"/>`;
  return `<path d="${p.d}" fill="none" stroke="${p.color}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function badge(name, def) {
  const [base, light, , dark] = PAL[def.pal];
  const rot = def.rotate ? ` transform="rotate(${def.rotate} 48 48)"` : "";
  const sym = (pass) => def.parts.map((p) => partSvg(p, pass)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
<defs><radialGradient id="g" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${base}"/></radialGradient></defs>
<circle cx="48" cy="50" r="44" fill="#000" opacity="0.22"/>
<circle cx="48" cy="48" r="45" fill="${INK}"/>
<circle cx="48" cy="48" r="40.5" fill="${light}"/>
<circle cx="48" cy="48" r="36.5" fill="url(#g)" stroke="${dark}" stroke-width="2"/>
<ellipse cx="40" cy="27" rx="19" ry="8" fill="#ffffff" opacity="0.3"/>
<g${rot}>${sym("outline")}${sym("fill")}</g>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
const manifest = [];
for (const [name, def] of Object.entries(ICONS)) {
  writeFileSync(join(OUT, `${name}.svg`), badge(name, def));
  manifest.push({ name: `icons/${name}`, file: `public/assets/icons/${name}.svg`, size: [96, 96], loadedAt: [128, 128], origin: [0.5, 0.5], use: def.use });
}
mkdirSync(join(ROOT, "art"), { recursive: true });
writeFileSync(join(ROOT, "art", "svg-manifest.json"), JSON.stringify({ made: "tools/make-svg-art.mjs", assets: manifest }, null, 2) + "\n");
console.log(`wrote ${manifest.length} badges to public/assets/icons/`);
