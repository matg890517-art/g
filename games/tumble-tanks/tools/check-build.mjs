// The 6 DareHop build checks (same rules as DareHop's checks.ts), run on our zip.
// Usage: node tools/check-build.mjs [path/to/zip]   (default: release/<name>-<version>-darehop.zip)
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync } from "fflate";

const root = fileURLToPath(new URL("..", import.meta.url)); // works with spaces and drive letters (Windows)
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(root, "darehop.json"), "utf8"));
const zipPath = process.argv[2] ?? join(root, "release", `${pkg.name}-${pkg.version}-darehop.zip`);
const MAX_BYTES = 50 * 1024 * 1024, MAX_FILES = 1500;
const res = [];
const add = (key, status, summary, details = []) => res.push({ key, status, summary, details: details.slice(0, 10) });

let files = unzipSync(readFileSync(zipPath));
let names = Object.keys(files).filter((n) => !n.endsWith("/") && !n.startsWith("__MACOSX/"));
let prefix = "";
if (!names.includes("index.html")) {
  const tops = new Set(names.map((n) => n.split("/")[0]));
  if (tops.size === 1 && names.includes(`${[...tops][0]}/index.html`)) prefix = [...tops][0] + "/";
}
const unsafe = names.filter((n) => n.includes("..") || n.startsWith("/") || n.includes("\\"));
if (unsafe.length) add("structure", "fail", "unsafe paths", unsafe);
else if (!names.includes(prefix + "index.html")) add("structure", "fail", "no index.html at the root");
else add("structure", "pass", prefix ? `index.html in ${prefix}` : "index.html at the root");

const size = names.reduce((s, n) => s + files[n].byteLength, 0);
add("size", size <= MAX_BYTES && names.length <= MAX_FILES ? "pass" : "fail", `${(size / 1048576).toFixed(1)} MB in ${names.length} files`);

const dec = new TextDecoder();
const texts = new Map(names.filter((n) => /\.(html?|m?js|css|json|svg|txt|xml)$/i.test(n)).map((n) => [n, dec.decode(files[n])]));
const html = texts.get(prefix + "index.html") ?? "";
const sdk = /<script[^>]+src=["']\/__darehop\/sdk(?:-v(\d+))?\.js["']/i.exec(html);
const sdkVersion = sdk ? (sdk[1] === undefined || sdk[1] === "1" ? "1.0" : sdk[1] + ".0") : null;
add("sdk", sdkVersion === "1.0" ? "pass" : "fail", sdkVersion ? "DareHop SDK loaded" : "SDK script missing");

const allow = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];
const urls = [];
for (const [n, t] of texts) for (const m of t.matchAll(/\bhttps?:\/\/[^\s"'`)<>\\]+/g)) if (!allow.some((a) => a.test(m[0]))) urls.push(`${n}: ${m[0].slice(0, 80)}`);
add("network", urls.length ? "fail" : "pass", urls.length ? `${urls.length} outside addresses` : "No outside addresses", urls);

const FORBIDDEN = [
  [/document\s*\.\s*cookie/g, "document.cookie", "fail"],
  [/\b(window\s*\.\s*)?(top|parent)\s*\.\s*(location|document|postMessage|frames)\b/g, "portal window", "fail"],
  [/\bwindow\s*\.\s*(top|parent|opener)\b/g, "window.top/parent/opener", "fail"],
  [/\beval\s*\(/g, "eval()", "warn"],
  [/\bnew\s+Function\s*\(/g, "new Function()", "warn"],
];
let worst = "pass";
const bad = [];
for (const [n, t] of texts) {
  if (!/\.(m?js|html?)$/i.test(n)) continue;
  for (const [re, label, level] of FORBIDDEN) for (const m of t.matchAll(re)) {
    bad.push(`${n}: ${label} …${t.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, " ")}…`);
    if (level === "fail") worst = "fail"; else if (worst === "pass") worst = "warn";
    break;
  }
}
add("forbidden", worst, worst === "pass" ? "Nothing forbidden found" : "see details", bad);

const missing = ["title", "short_description", "category", "devices", "languages"].filter((k) => !manifest[k] || (Array.isArray(manifest[k]) && !manifest[k].length));
if (missing.length) add("manifest", "fail", "missing " + missing.join(", "));
else if (manifest.sdk_version !== sdkVersion) add("manifest", "fail", `store says ${manifest.sdk_version}, build loads ${sdkVersion}`);
else if (manifest.title.length < 2 || manifest.title.length > 60 || manifest.short_description.length < 10 || manifest.short_description.length > 140 || manifest.tags.length > 8)
  add("manifest", "fail", "a store field is out of range (title 2–60, short description 10–140, tags ≤ 8)");
else add("manifest", "pass", "Store page fields are complete");

for (const r of res) {
  console.log(`${r.status === "pass" ? "PASS" : r.status.toUpperCase()}  ${r.key.padEnd(10)} ${r.summary}`);
  for (const d of r.details) console.log("        " + d);
}
const passed = res.filter((r) => r.status === "pass").length;
console.log(`\n${passed}/6 checks passed — ${zipPath.split("/").pop()}`);
process.exit(res.some((r) => r.status === "fail") ? 1 : 0);
