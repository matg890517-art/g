#!/usr/bin/env node
/*
 * check-build.mjs — DareHop's 6 automatic build checks, run locally before uploading.
 * Same rules as darehop-dev packages/modules/src/checks.ts (structure, size, sdk, network,
 * forbidden, manifest), plus the New game form limits from the "Readme rule" for darehop.json.
 *
 *   node scripts/check-build.mjs release/<game>-1.0.0-darehop.zip [darehop.json]
 * Exit code 1 when any check fails.
 */
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";

const MAX_BYTES = 50 * 1024 * 1024, MAX_FILES = 1500;
const TEXT_EXT = /\.(html?|m?js|css|json|svg|txt|xml)$/i;
const IGNORED = (p) => p.startsWith("__MACOSX/") || p.split("/").some((s) => s === ".DS_Store" || s === "Thumbs.db");
const URL_ALLOW = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];
const SDK_RE = /<script[^>]+src=["']\/__darehop\/sdk(?:-v(\d+))?\.js["']/i;
const FORBIDDEN = [
  { re: /document\s*\.\s*cookie/g, label: "document.cookie", level: "fail" },
  { re: /\b(window\s*\.\s*)?(top|parent)\s*\.\s*(location|document|postMessage|frames)\b/g, label: "access to the portal window", level: "fail" },
  { re: /\bwindow\s*\.\s*(top|parent|opener)\b/g, label: "window.top / parent / opener", level: "fail" },
  { re: /\beval\s*\(/g, label: "eval()", level: "warn" },
  { re: /\bnew\s+Function\s*\(/g, label: "new Function()", level: "warn" },
];
export const CATEGORIES = ["action", "puzzle", "racing", "sports", "casual", "strategy", "arcade", "two-player"];
const LANGS = ["en", "ko", "ja", "es", "pt", "de", "fr"];
const DEVICES = ["desktop", "mobile", "tablet"];

const lineOf = (t, i) => t.slice(0, i).split("\n").length;

/** Validates darehop.json against the New game form rules. Returns a list of problems. */
export function formProblems(m) {
  const p = [];
  const len = (s) => [...(s ?? "")].length;
  if (len(m.title) < 2 || len(m.title) > 60) p.push(`title must be 2–60 characters (now ${len(m.title)})`);
  if (len(m.shortDescription) < 10 || len(m.shortDescription) > 140) p.push(`shortDescription must be 10–140 characters (now ${len(m.shortDescription)})`);
  if (len(m.description) > 4000) p.push(`description is over 4,000 characters (${len(m.description)})`);
  if (len(m.controls) > 1000) p.push(`controls is over 1,000 characters (${len(m.controls)})`);
  if (!CATEGORIES.includes(String(m.category).toLowerCase())) p.push(`category must be one of ${CATEGORIES.join(", ")}`);
  const tags = m.tags ?? [];
  if (tags.length > 8) p.push("at most 8 tags");
  for (const t of tags) if (len(t) < 1 || len(t) > 24) p.push(`tag "${t}" must be 1–24 characters`);
  if ((m.moreCategories ?? []).length > 6) p.push("at most 6 more categories");
  for (const c of m.moreCategories ?? []) if (!CATEGORIES.includes(String(c).toLowerCase())) p.push(`more category "${c}" is not a category`);
  if (!["landscape", "portrait", "both"].includes(String(m.orientation).toLowerCase())) p.push("orientation must be landscape, portrait or both");
  if (!(m.devices ?? []).length || (m.devices ?? []).some((d) => !DEVICES.includes(d))) p.push(`devices: one or more of ${DEVICES.join(", ")}`);
  if (!(m.languages ?? []).length || (m.languages ?? []).some((d) => !LANGS.includes(d))) p.push(`languages: one or more of ${LANGS.join(", ")}`);
  if (!["everyone", "teen"].includes(String(m.ageRating).toLowerCase())) p.push("ageRating must be Everyone or Teen");
  if (m.sdkVersion !== "1.0") p.push('sdkVersion must be "1.0"');
  return p;
}

export function runChecks(zipBytes, manifest) {
  const results = [];
  const add = (key, status, summary, details = []) => results.push({ key, status, summary, details: details.slice(0, 25) });
  let declared = 0, count = 0; const unsafe = [];
  let raw;
  try {
    raw = unzipSync(zipBytes, { filter: (f) => {
      if (f.name.endsWith("/") || IGNORED(f.name)) return false;
      declared += f.originalSize; count++;
      if (f.name.includes("..") || f.name.startsWith("/") || f.name.includes("\\")) { unsafe.push(f.name); return false; }
      return declared <= MAX_BYTES && count <= MAX_FILES;
    } });
  } catch (e) { add("structure", "fail", "Not a readable zip: " + e.message); return results; }
  if (declared > MAX_BYTES || count > MAX_FILES) { add("size", "fail", `${(declared / 1048576).toFixed(1)} MB in ${count} files`); return results; }
  let names = Object.keys(raw), prefix = "";
  if (!names.includes("index.html")) { const tops = new Set(names.map((n) => n.split("/")[0])); const only = [...tops][0]; if (tops.size === 1 && names.includes(`${only}/index.html`)) prefix = `${only}/`; }
  const files = new Map(names.map((n) => [prefix ? n.slice(prefix.length) : n, raw[n]]));
  if (unsafe.length) add("structure", "fail", "Unsafe paths", unsafe.map((f) => ({ file: f })));
  else if (!files.has("index.html")) add("structure", "fail", "No index.html at the top of the zip");
  else add("structure", "pass", prefix ? `index.html found in ${prefix}` : "index.html at the root");
  const size = [...files.values()].reduce((s, b) => s + b.byteLength, 0);
  add("size", "pass", `${(size / 1048576).toFixed(2)} MB in ${files.size} files (limit 50 MB, 1,500 files)`);
  const dec = new TextDecoder();
  const texts = new Map(); for (const [n, b] of files) if (TEXT_EXT.test(n)) texts.set(n, dec.decode(b));
  const sdk = SDK_RE.exec(texts.get("index.html") ?? "");
  const sdkVersion = sdk ? (sdk[1] === undefined || sdk[1] === "1" ? "1.0" : `${sdk[1]}.0`) : null;
  if (sdk && sdkVersion === "1.0") add("sdk", "pass", "DareHop SDK loaded from index.html");
  else add("sdk", "fail", sdk ? "index.html loads an SDK path DareHop does not serve" : "index.html does not load /__darehop/sdk.js");
  const urls = [];
  for (const [n, t] of texts) for (const m of t.matchAll(/\bhttps?:\/\/[^\s"'`)<>\\]+/g)) { if (URL_ALLOW.some((a) => a.test(m[0]))) continue; urls.push({ file: n, line: lineOf(t, m.index), text: m[0].slice(0, 120) }); }
  add("network", urls.length ? "fail" : "pass", urls.length ? `${urls.length} outside addresses` : "No outside addresses", urls);
  const bad = []; let worst = "pass";
  for (const [n, t] of texts) {
    if (!/\.(m?js|html?)$/i.test(n)) continue;
    for (const f of FORBIDDEN) for (const m of t.matchAll(f.re)) { bad.push({ file: n, line: lineOf(t, m.index), text: f.label + " … " + t.slice(Math.max(0, m.index - 30), m.index + 40) }); if (f.level === "fail") worst = "fail"; else if (worst === "pass") worst = "warn"; break; }
  }
  add("forbidden", worst, worst === "pass" ? "Nothing forbidden found" : worst === "fail" ? "Code reaches outside the game frame" : "Dynamic code found; a reviewer will check it", bad);
  const missing = [];
  if (!manifest.title) missing.push("title");
  if (!manifest.shortDescription) missing.push("short description");
  if (!manifest.category) missing.push("category");
  if (!manifest.devices?.length) missing.push("devices");
  if (!manifest.languages?.length) missing.push("languages");
  const form = formProblems(manifest);
  if (missing.length) add("manifest", "fail", "Missing: " + missing.join(", "));
  else if (sdkVersion && manifest.sdkVersion && sdkVersion !== manifest.sdkVersion) add("manifest", "fail", `Store page says SDK ${manifest.sdkVersion}, the build loads ${sdkVersion}`);
  else if (form.length) add("manifest", "fail", "New game form values break the form rules", form.map((text) => ({ text })));
  else add("manifest", "pass", "Store page fields are complete (darehop.json)");
  const cover = ["cover.png", "cover.jpg", "cover.jpeg", "cover.webp"].find((f) => files.has(f));
  results.cover = cover ?? null;
  return results;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  const zip = process.argv[2];
  if (!zip) { console.error("usage: node scripts/check-build.mjs <build.zip> [darehop.json]"); process.exit(2); }
  const manifest = JSON.parse(readFileSync(process.argv[3] ?? "darehop.json", "utf8"));
  const res = runChecks(readFileSync(zip), manifest);
  const icon = { pass: "PASS", warn: "WARN", fail: "FAIL" };
  for (const r of res) {
    console.log(`${icon[r.status]}  ${r.key.padEnd(10)} ${r.summary}`);
    for (const d of r.details) console.log(`        ${d.file ?? ""}${d.line ? ":" + d.line : ""} ${d.text ?? ""}`);
  }
  console.log(`cover: ${res.cover ?? "none (the form's gradient or an uploaded image is used)"}`);
  const passed = res.filter((r) => r.status !== "fail").length;
  console.log(`\n${passed}/6 checks passed`);
  process.exit(passed === 6 && res.length === 6 ? 0 : 1);
}
