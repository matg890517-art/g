/*
 * format.ts — pure helpers for the ?edit level editor (no DOM, tested in test/editor.test.ts):
 * painting the map text, resizing it, exporting a level as the levels.ts text, and reading that
 * text (or JSON) back without eval.
 */
import type { LevelText } from "../core/parse";

export const MAX_W = 20, MAX_H = 16;
/** Tiles that appear once per map: painting one elsewhere moves it. */
const UNIQUE = "@G*uv";

export const blankLevel = (): LevelText => ({
  id: 0, name: "My level", best: 0,
  map: ["ooo.......", "o@oooo....", "ooooooooo.", "....ooooo.", "......oGo.", "......ooo."],
});

export const cloneText = (t: LevelText): LevelText => ({ ...t, map: [...t.map], sw: t.sw ? { ...t.sw } : undefined });

export const mapSize = (t: LevelText) => ({ w: Math.max(1, ...t.map.map((r) => r.length)), h: t.map.length });

/** Rows padded to the full width with sky, so every cell can be painted. */
export function padded(t: LevelText): string[] {
  const { w } = mapSize(t);
  return t.map.map((r) => r.replace(/ /g, ".").padEnd(w, "."));
}

/** Paints one cell. Returns a new LevelText (switch definitions are added and dropped to match the map). */
export function paint(t: LevelText, x: number, y: number, ch: string): LevelText {
  const rows = padded(t).map((r) => [...r]);
  if (!rows[y] || rows[y][x] === undefined) return t;
  if (UNIQUE.includes(ch)) for (const r of rows) for (let i = 0; i < r.length; i++) if (r[i] === ch) r[i] = "o";
  rows[y][x] = ch;
  return syncDefs({ ...t, map: rows.map((r) => r.join("")) });
}

/** Changes the map size, keeping the top-left part. */
export function resize(t: LevelText, w: number, h: number): LevelText {
  w = Math.max(3, Math.min(MAX_W, Math.floor(w))); h = Math.max(3, Math.min(MAX_H, Math.floor(h)));
  const rows = padded(t);
  const map = Array.from({ length: h }, (_, y) => (rows[y] ?? "").slice(0, w).padEnd(w, "."));
  return syncDefs({ ...t, map });
}

/** Switch numbers and bridge letters that are on the map, in order. */
export function present(t: LevelText) {
  const all = t.map.join("");
  return { switches: [..."123456789"].filter((c) => all.includes(c)), bridges: [..."abcdefgh"].filter((c) => all.includes(c)) };
}

/** Adds a default definition for each switch on the map and drops definitions and open bridges that are gone. */
export function syncDefs(t: LevelText): LevelText {
  const { switches, bridges } = present(t);
  const sw: Record<string, string> = {};
  for (const k of switches) sw[k] = t.sw?.[k] ?? `soft toggle ${bridges[0] ?? ""}`.trim();
  const open = [...(t.open ?? "")].filter((c) => bridges.includes(c)).join("");
  return { ...t, sw: switches.length ? sw : undefined, open: open || undefined };
}

/** Removes empty sky rows and columns around the map. */
export function trim(t: LevelText): LevelText {
  const rows = padded(t);
  const ys = rows.map((_, y) => y).filter((y) => /[^.]/.test(rows[y]));
  if (!ys.length) return t;
  const xs = [...rows[0]].map((_, x) => x).filter((x) => rows.some((r) => r[x] !== "."));
  const x0 = xs[0], x1 = xs[xs.length - 1];
  return { ...t, map: rows.slice(ys[0], ys[ys.length - 1] + 1).map((r) => r.slice(x0, x1 + 1)) };
}

const q = (s: string) => JSON.stringify(s);

/** The level as an entry for LEVEL_TEXTS in src/core/levels.ts (same layout as the hand-written ones). */
export function toLevelSource(t: LevelText): string {
  const lines = [`  {`, `    id: ${t.id}, name: ${q(t.name)}, best: ${t.best},`];
  if (t.tip) lines.push(`    tip: ${q(t.tip)},`);
  if (t.sw && Object.keys(t.sw).length) lines.push(`    sw: { ${Object.entries(t.sw).map(([k, v]) => `${q(k)}: ${q(v)}`).join(", ")} },`);
  if (t.open) lines.push(`    open: ${q(t.open)},`);
  if (t.start && t.start !== "S") lines.push(`    start: ${q(t.start)},`);
  lines.push(`    map: [`, ...trim(t).map.map((r) => `      ${q(r)},`), `    ],`, `  },`);
  return lines.join("\n");
}

/**
 * Reads a level back from the levels.ts text (a JS object literal with double-quoted strings) or
 * from JSON. No eval: keys get quotes, comments and trailing commas go, then JSON.parse.
 */
export function readLevelSource(src: string): LevelText {
  let out = "", i = 0;
  const s = src.trim().replace(/,\s*$/, "");
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'") {                       // a string: copy as JSON
      let j = i + 1, body = "";
      while (j < s.length && s[j] !== c) { if (s[j] === "\\") { body += s[j] + s[j + 1]; j += 2; } else body += s[j++]; }
      out += c === '"' ? `"${body}"` : JSON.stringify(body.replace(/\\'/g, "'"));
      i = j + 1;
    } else if (c === "/" && s[i + 1] === "/") {         // line comment
      while (i < s.length && s[i] !== "\n") i++;
    } else if (/[A-Za-z_$]/.test(c)) {                  // a bare key (or true/false/null)
      let j = i; while (j < s.length && /[\w$]/.test(s[j])) j++;
      const word = s.slice(i, j);
      let k = j; while (/\s/.test(s[k] ?? "")) k++;
      out += s[k] === ":" ? q(word) : word;
      i = j;
    } else if (c === ",") {                             // drop trailing commas
      let k = i + 1; while (/\s/.test(s[k] ?? "")) k++;
      if (s[k] !== "}" && s[k] !== "]") out += c;
      i++;
    } else { out += c; i++; }
  }
  const o = JSON.parse(out);
  if (!o || !Array.isArray(o.map) || !o.map.every((r: unknown) => typeof r === "string")) throw new Error("no map: [ ... ] rows found");
  return {
    id: Number(o.id) || 0, name: String(o.name ?? "My level"), best: Number(o.best) || 0,
    tip: o.tip ? String(o.tip) : undefined, map: o.map, sw: o.sw, open: o.open || undefined, start: o.start,
  };
}
