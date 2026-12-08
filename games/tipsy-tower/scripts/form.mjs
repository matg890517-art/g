#!/usr/bin/env node
/*
 * form.mjs — prints the DareHop "New game" form values from darehop.json as a Markdown table
 * (paste into README.md), and lists anything that breaks the form rules.   npm run form
 */
import { readFileSync } from "node:fs";
import { formProblems } from "./check-build.mjs";

const m = JSON.parse(readFileSync("darehop.json", "utf8"));
const cap = (s) => String(s).replace(/(^|-)\w/g, (x) => x.toUpperCase()).replace("-", "-");
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
const LANG = { en: "English", ko: "Korean", ja: "Japanese", es: "Spanish", pt: "Portuguese", de: "German", fr: "French" };
const rows = [
  ["**Card 1: Basics**", ""],
  ["Title", `${esc(m.title)} (${[...m.title].length}/60)`],
  ["Short description", `${esc(m.shortDescription)} (${[...m.shortDescription].length}/140)`],
  ["Description", `${esc(m.description)} (${[...(m.description ?? "")].length}/4,000)`],
  ["Controls", `${esc(m.controls)} (${[...(m.controls ?? "")].length}/1,000)`],
  ["Main category", cap(m.category)],
  ["Tags", (m.tags ?? []).join(", ")],
  ["More categories", (m.moreCategories ?? []).map(cap).join(", ") || "—"],
  ["**Card 2: How it plays**", ""],
  ["Orientation", cap(m.orientation)],
  ["Devices", (m.devices ?? []).map(cap).join(", ")],
  ["Languages in the game", (m.languages ?? []).map((l) => `${l} (${LANG[l] ?? l})`).join(", ")],
  ["**Card 3: Audience**", ""],
  ["Age rating", cap(m.ageRating)],
  ["SDK version", m.sdkVersion],
  ["**Cover**", ""],
  ["Image", m.cover ? `\`${m.cover}\` (also at the build root as cover.png, so it is used even if the form's image is left empty)` : "none: pick a gradient in the form"],
];
console.log("| Field | Value |\n|---|---|\n" + rows.map(([a, b]) => `| ${a} | ${b} |`).join("\n"));
const p = formProblems(m);
if (p.length) { console.error("\nForm problems:\n- " + p.join("\n- ")); process.exit(1); }
