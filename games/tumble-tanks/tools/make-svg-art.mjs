#!/usr/bin/env node
/**
 * Code-drawn round badges for every ability card and booster (16 + 4), in the look of the owner's
 * map pack of 9 Dec 2026: a thick navy outline, a glossy ball lit from the top left with a darker
 * bottom, a white highlight blob, and a bold white symbol with a navy outline (yellow / red accents).
 * Replaces the kit's small PNG badges (repair kit, force shield, twin shot, …) so all 20 match.
 *
 *   node tools/make-svg-art.mjs
 *
 * Since 9 Dec the game ships the owner's ChatGPT badges instead (tools/prep_map_assets.py); this fallback
 * writes art/svg/<name>.svg and art/svg-manifest.json, not shipped. Never hand-edit the SVGs: change this script and run it again.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "art", "svg"); // fallback only since 9 Dec: the game ships the ChatGPT badges (prep_map_assets.py)
const INK = "#0b1a33"; // the map pack's outline navy
const WHITE = "#ffffff";
const GOLD = "#ffd23a";
const RED = "#ff4a3a";

/** Palette: base, light (top left of the ball), dark (bottom of the ball). */
const PAL = {
  orange: ["#f2781e", "#ffc36a", "#c2500c"],
  red: ["#e2403a", "#ff9f8a", "#a8241f"],
  crimson: ["#d8344a", "#ff98a6", "#9c1e30"],
  gold: ["#f4a810", "#ffe27a", "#c27a06"],
  green: ["#3fae2c", "#a8ec6a", "#257a18"],
  lime: ["#6cc02a", "#c4f27a", "#468a16"],
  blue: ["#2a7fe0", "#8cc8ff", "#1a54a8"],
  sky: ["#1f9ff0", "#8adcff", "#1470b8"],
  violet: ["#7a56dc", "#c4adff", "#5234a8"],
  purple: ["#9a48d8", "#dca2ff", "#6a2aa0"],
  teal: ["#18adbf", "#84eef8", "#0e7c8a"],
  steel: ["#7486a2", "#cdd8e8", "#4c5a74"],
  pink: ["#d8428e", "#ffa6d2", "#9c2462"],
  fire: ["#ea5420", "#ffb072", "#ae3410"],
  bronze: ["#b8742e", "#f0c286", "#7e4c1a"],
  olive: ["#e07a1a", "#ffc070", "#a8520c"], // Sapper is orange since 9 Dec
};

/** A symbol part: a filled path, or a stroked line of width w. */
const fill = (d, color = WHITE) => ({ kind: "fill", d, color });
const line = (d, w = 7, color = WHITE) => ({ kind: "line", d, w, color });

const circle = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

function gear(cx, cy, rOut, rIn, teeth) {
  const pts = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const r = i % 4 === 1 || i % 4 === 2 ? rOut : rIn;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return "M" + pts.join(" L") + " Z";
}

function burst(cx, cy, rOut, rIn, n) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return "M" + pts.join(" L") + " Z";
}

/** Shell pointing right: base at x0, tip at x1, centre line y, half height h. */
function shell(x0, x1, y, h) {
  const body = x1 - h * 2.1;
  return `M${x0} ${y - h} H${body} Q${x1} ${y - h * 0.65} ${x1} ${y} Q${x1} ${y + h * 0.65} ${body} ${y + h} H${x0} Z`;
}
/** The shell's brass band near its base. */
const band = (x0, y, h) => fill(`M${x0 + 3} ${y - h} h6 v${2 * h} h-6 Z`, GOLD);

const SHIELD = "M48 18 C58 24 68 26 74 26 C74 52 64 70 48 80 C32 70 22 52 22 26 C28 26 38 24 48 18 Z";

const ICONS = {
  // ── ability cards
  twin_shot: {
    pal: "orange",
    use: "card Twin Shot (multishot)",
    rotate: -30,
    parts: [fill(shell(18, 78, 38, 8)), band(18, 38, 8), fill(shell(18, 78, 60, 8)), band(18, 60, 8)],
  },
  big_shell: {
    pal: "red",
    use: "card Big Shell (bigshell)",
    rotate: -30,
    parts: [fill(shell(16, 82, 48, 15)), band(18, 48, 15)],
  },
  hard_hitter: {
    pal: "crimson",
    use: "card Hard Hitter (hardhitter)",
    parts: [fill(burst(48, 49, 32, 17, 9), GOLD), fill(burst(48, 49, 17, 9, 9))],
  },
  quick_load: {
    pal: "gold",
    use: "card Quick Load (quickload)",
    parts: [
      line("M70 40 A24 24 0 1 0 72 56", 8),
      fill("M60 34 L80 26 L78 48 Z"),
      fill(shell(36, 60, 50, 6)),
    ],
  },
  thick_armor: {
    pal: "green",
    use: "card Thick Armor (thickarmor)",
    parts: [
      fill("M20 26 H76 V52 C76 66 64 76 48 82 C32 76 20 66 20 52 Z"),
      line("M20 50 H76", 4, "#3fae2c"),
      fill(circle(30, 36, 4), "#257a18"),
      fill(circle(66, 36, 4), "#257a18"),
      fill(circle(48, 66, 4), "#257a18"),
    ],
  },
  patch_up: {
    pal: "lime",
    use: "card Patch Up (patchup)",
    parts: [fill("M40 18 H56 V40 H78 V56 H56 V78 H40 V56 H18 V40 H40 Z")],
  },
  turbo: {
    pal: "blue",
    use: "card Turbo (turbo)",
    parts: [line("M24 28 L44 48 L24 68", 11), line("M50 28 L70 48 L50 68", 11)],
  },
  featherweight: {
    pal: "violet",
    use: "card Featherweight (featherweight)",
    rotate: 35,
    parts: [
      fill("M48 14 C62 26 66 46 60 66 C56 76 52 80 48 82 C44 80 40 76 36 66 C30 46 34 26 48 14 Z"),
      line("M48 26 V88", 4, "#5234a8"),
      line("M48 46 L58 38 M48 60 L60 52 M48 46 L38 38 M48 60 L36 52", 3, "#5234a8"),
    ],
  },
  needle_shell: {
    pal: "teal",
    use: "card Needle Shell (needle)",
    rotate: -28,
    parts: [line("M12 36 H24", 6), line("M8 48 H20", 6), line("M12 60 H24", 6), fill(shell(28, 86, 48, 6))],
  },
  drill_shell: {
    pal: "steel",
    use: "card Drill Shell (drill)",
    parts: [fill("M42 16 H56 V80 H42 Z", GOLD), fill(shell(12, 86, 48, 10)), band(12, 48, 10)],
  },
  rebound: {
    pal: "purple",
    use: "card Rebound (rebound)",
    parts: [line("M14 68 L38 34 L56 62", 8), line("M56 62 L70 42", 8), fill("M82 28 L78 52 L60 38 Z"), fill(circle(38, 34, 8), GOLD)],
  },
  skip_shell: {
    pal: "lime",
    use: "card Skip Shell (skip)",
    parts: [line("M14 76 H82", 6), line("M10 24 Q30 28 36 68", 6), line("M36 68 Q46 30 64 32", 6), fill(circle(73, 34, 10))],
  },
  seeker: {
    pal: "pink",
    use: "card Seeker (seeker)",
    parts: [
      line(circle(56, 42, 18), 7),
      line("M56 12 V22 M56 62 V72 M26 42 H36 M76 42 H86", 6),
      fill(circle(56, 42, 7), RED),
      line("M12 82 Q16 56 34 54", 6),
    ],
  },
  hot_shell: {
    pal: "fire",
    use: "card Hot Shell (hotshell)",
    parts: [
      fill("M48 12 C58 28 72 36 70 56 C69 72 59 82 48 82 C35 82 26 72 26 58 C26 45 35 40 37 28 C42 35 44 40 46 43 C49 33 49 24 48 12 Z"),
      fill("M48 46 C53 54 60 58 59 67 C58 74 53 78 48 78 C42 78 37 74 37 67 C37 60 42 57 44 52 C46 56 47 57 48 58 C49 54 49 50 48 46 Z", GOLD),
    ],
  },
  scrap_repair: {
    pal: "bronze",
    use: "card Scrap Repair (scrap)",
    parts: [fill(gear(42, 56, 24, 18, 8)), fill(circle(42, 56, 8), "#7e4c1a"), line("M72 14 V36 M61 25 H83", 8)],
  },
  second_wind: {
    pal: "crimson",
    use: "card Second Wind (secondwind)",
    parts: [
      fill("M48 80 C30 68 16 56 16 40 C16 28 24 20 34 20 C41 20 46 25 48 30 C50 25 55 20 62 20 C72 20 80 28 80 40 C80 56 66 68 48 80 Z"),
      line("M36 54 L48 42 L60 54", 7, "#d8344a"),
    ],
  },
  // ── boosters (one per player tank)
  repair_kit: {
    pal: "green",
    use: "booster Repair Kit (Rookie)",
    // open-end wrench: shaft, and a round head with its jaw open to the top right
    parts: [line("M28 72 L58 42", 12), fill("M80 31 A17 17 0 1 1 67 17 L65 29 L69 33 Z")],
  },
  force_shield: {
    pal: "sky",
    use: "booster Force Shield (Bastion)",
    parts: [fill(SHIELD), fill("M48 32 L52 42 L63 42 L54 49 L57 60 L48 53 L39 60 L42 49 L33 42 L44 42 Z", "#1f9ff0")],
  },
  mine_drop: {
    pal: "olive",
    use: "booster Mine Toss (Sapper)",
    parts: [
      line("M30 44 L24 32 M48 38 V24 M66 44 L72 32", 6),
      fill("M20 66 A28 24 0 0 1 76 66 Z"),
      fill("M14 64 H82 V76 H14 Z"),
      fill(circle(48, 52, 7), RED),
    ],
  },
  airstrike: {
    pal: "purple",
    use: "booster Airstrike (Skyhook)",
    parts: [
      line("M24 12 V28 M72 12 V28", 5),
      fill("M36 20 L48 32 L60 20 Z"),
      fill("M48 28 C60 28 65 42 65 56 C65 70 57 82 48 82 C39 82 31 70 31 56 C31 42 36 28 48 28 Z"),
      line("M40 52 H56", 5, "#9a48d8"),
    ],
  },
};

function partSvg(p, pass) {
  if (pass === "outline") {
    if (p.kind === "fill") return `<path d="${p.d}" fill="${INK}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
    return `<path d="${p.d}" fill="none" stroke="${INK}" stroke-width="${p.w + 8}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (p.kind === "fill") return `<path d="${p.d}" fill="${p.color}"/>`;
  return `<path d="${p.d}" fill="none" stroke="${p.color}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function badge(def) {
  const [base, light, dark] = PAL[def.pal];
  const rot = def.rotate ? ` transform="rotate(${def.rotate} 48 48)"` : "";
  const sym = (pass) => def.parts.map((p) => partSvg(p, pass)).join("");
  // ball: light top-left → base, a darker bottom crescent, the pack's white highlight blob top-left
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
<defs>
<radialGradient id="g" cx="0.34" cy="0.28" r="0.78"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${base}"/><stop offset="1" stop-color="${base}"/></radialGradient>
<clipPath id="c"><circle cx="48" cy="48" r="39"/></clipPath>
</defs>
<circle cx="48" cy="48" r="46" fill="${INK}"/>
<circle cx="48" cy="48" r="39" fill="url(#g)"/>
<g clip-path="url(#c)"><ellipse cx="48" cy="96" rx="52" ry="26" fill="${dark}" opacity="0.55"/></g>
<ellipse cx="30" cy="25" rx="9" ry="6.5" fill="#ffffff" opacity="0.75" transform="rotate(-30 30 25)"/>
<g${rot}>${sym("outline")}${sym("fill")}</g>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
const manifest = [];
for (const [name, def] of Object.entries(ICONS)) {
  writeFileSync(join(OUT, `${name}.svg`), badge(def));
  manifest.push({ name: `icons/${name}`, file: `art/svg/${name}.svg`, size: [96, 96], loadedAt: [128, 128], origin: [0.5, 0.5], use: def.use });
}
mkdirSync(join(ROOT, "art"), { recursive: true });
writeFileSync(join(ROOT, "art", "svg-manifest.json"), JSON.stringify({ made: "tools/make-svg-art.mjs", assets: manifest }, null, 2) + "\n");
console.log(`wrote ${manifest.length} fallback badges to art/svg/`);
