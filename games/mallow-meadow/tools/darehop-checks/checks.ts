/* Copied unchanged from the DareHop repo (packages/modules/src/checks.ts); only the contracts import path differs. Used to run the six upload checks locally. */
/*
 * checks.ts — the automatic build checker (DV06), exported as "@darehop/modules/checks".
 *
 * Step "automatic checks" of the developer path: after a developer uploads a build zip
 * (POST /dev/games/:id/versions), the worker (apps/worker/src/main.ts, task "check_build")
 * reads the zip and calls `runBuildChecks`. If every check passes, the worker unpacks the
 * files with `writeFiles` into the version's folder (paths.ts `versionDir`), and
 * games.ts `recordChecks` stores the results and moves the version to "ready" (or
 * "checks_failed"). Developers see the six results in the developer console; reviewers
 * see them in the ops console.
 *
 * The six checks, in the order of CHECKS in @darehop/contracts:
 *   structure — index.html at the zip root (or inside one top folder), safe paths, intact files;
 *   size      — at most MAX_UNPACKED_BYTES (50 MB) unpacked and MAX_FILES (1,500) files;
 *   sdk       — index.html loads /__darehop/sdk.js (or the older /__darehop/sdk-v1.js);
 *   network   — no absolute http(s) URLs to other hosts in text files;
 *   forbidden — no reaching into the portal frame, no cookie access; eval / new Function only warn;
 *   manifest  — store-page fields filled and the declared SDK version matches the build.
 */

// fflate's synchronous unzip (pure JavaScript, no native deps).
import { unzipSync } from "fflate";
// Disk writes used only by writeFiles (runBuildChecks itself never touches disk).
import { mkdirSync, writeFileSync } from "node:fs";
// Path helpers for writeFiles.
import { dirname, join } from "node:path";
// Check definitions (key + label + help), the size/file limits, and the CheckKey union type.
import { CHECKS, MAX_FILES, MAX_UNPACKED_BYTES, SDK_VERSIONS, type CheckKey } from "./contracts";

/**
 * The result of one check, as stored in `build_checks` and shown in both consoles.
 */
export interface CheckResult {
  /** Which check: "structure", "size", "sdk", "network", "forbidden" or "manifest". */
  key: CheckKey;
  /** "pass", "fail" (blocks the build) or "warn" (allowed, but the reviewer should look). */
  status: "pass" | "fail" | "warn";
  /** One-line summary for the developer, for example "index.html at the root". */
  summary: string;
  /** Up to 25 findings: optional file path and 1-based line number, plus a short text. */
  details: { file?: string; line?: number; text: string }[];
}

/** Cover image names looked for at the game root, in order of preference. */
export const COVER_FILES = ["cover.png", "cover.jpg", "cover.jpeg", "cover.webp"];

/**
 * Identifies an image from its first bytes (not its file name), so a renamed file is not served
 * with the wrong type.
 *
 * @param b The file bytes.
 * @returns The Content-Type ("image/png", "image/jpeg" or "image/webp"), or null for anything else.
 */
export function imageType(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  // PNG signature: 89 50 4E 47.
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  // JPEG: starts with FF D8 FF.
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  // WebP: "RIFF" .... "WEBP".
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

/**
 * Everything runBuildChecks returns: the results plus facts about the build.
 */
export interface CheckOutcome {
  /** One result per check, sorted in CHECKS order (always 6 entries). */
  results: CheckResult[];
  /** The unpacked files keyed by path relative to the game root (top folder stripped); empty when the zip could not be inspected. */
  files: Map<string, Uint8Array>;
  /** Total unpacked size in bytes. */
  unpackedSize: number;
  /** Number of files kept (folders, macOS metadata and unsafe paths excluded). */
  fileCount: number;
  /** "index.html" when present at the game root, otherwise null. */
  entryPath: string | null;
  /** SDK version detected in index.html, for example "1.0", or null if the SDK script tag is missing. */
  sdkVersion: string | null;
  /** Cover image at the game root (one of COVER_FILES, checked to really be that image type), or null. */
  coverPath: string | null;
  /** true when no result has status "fail". */
  passed: boolean;
}

/**
 * The store-page fields the manifest check needs (snake_case, as read from the `games` table by the worker).
 */
export interface ManifestForCheck {
  /** Game title. */
  title?: string;
  /** Short description shown on game cards. */
  short_description?: string;
  /** Category id, for example "puzzle". */
  category?: string;
  /** Supported devices, for example ["desktop", "mobile"]. */
  devices?: string[];
  /** Supported language codes, for example ["en"]. */
  languages?: string[];
  /** SDK version the store page declares, for example "1.0"; must match what index.html loads. */
  sdk_version?: string;
}

// File extensions treated as text and scanned for URLs and forbidden code: HTML, JS/MJS, CSS, JSON, SVG, TXT, XML.
const TEXT_EXT = /\.(html?|m?js|css|json|svg|txt|xml)$/i;

/**
 * Whether a zip entry is OS junk to skip silently: anything under "__MACOSX/", and any ".DS_Store" or "Thumbs.db" file.
 *
 * @param p The entry's path inside the zip.
 * @returns true to ignore the entry.
 */
const IGNORED = (p: string) => p.startsWith("__MACOSX/") || p.split("/").some((s) => s === ".DS_Store" || s === "Thumbs.db");

// Namespace URLs that are identifiers, not requests.
// W3C (SVG/XHTML namespaces), Adobe XMP and purl.org (Dublin Core metadata) URLs are allowed by the network check.
const URL_ALLOW = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];

// Finds the SDK script tag in index.html: <script src="/__darehop/sdk.js">, or the older
// <script src="/__darehop/sdk-vN.js">; group 1 is N for the older form (empty for sdk.js).
const SDK_RE = /<script[^>]+src=["']\/__darehop\/sdk(?:-v(\d+))?\.js["']/i;

/**
 * Patterns the "forbidden" check looks for in .js/.mjs/.html files.
 * Each has a regex (global, so matchAll works), a label for the finding, and a level:
 * "fail" blocks the build, "warn" lets it through but tells the reviewer to look.
 */
const FORBIDDEN: { re: RegExp; label: string; level: "fail" | "warn" }[] = [
  // Reading or writing the cookie store from a game is not allowed.
  { re: /document\s*\.\s*cookie/g, label: "document.cookie", level: "fail" },
  // Touching the host page's location, document, messaging or frames (optionally via "window.").
  { re: /\b(window\s*\.\s*)?(top|parent)\s*\.\s*(location|document|postMessage|frames)\b/g, label: "access to the portal window", level: "fail" },
  // Any reference to the outer windows through "window." (top, parent or opener).
  { re: /\bwindow\s*\.\s*(top|parent|opener)\b/g, label: "window.top / parent / opener", level: "fail" },
  // Dynamic code: allowed (some engines use it) but flagged for the reviewer.
  { re: /\beval\s*\(/g, label: "eval()", level: "warn" },
  // Same for the Function constructor.
  { re: /\bnew\s+Function\s*\(/g, label: "new Function()", level: "warn" },
];

/**
 * Converts a character offset into a 1-based line number, for findings.
 *
 * @param text  The whole file text.
 * @param index Character offset of the match.
 * @returns The line number the offset falls on (1 for the first line).
 */
function lineOf(text: string, index: number) {
  // Line counter, starting at line 1.
  let n = 1;
  // Count newline characters (code 10) before the offset.
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

/**
 * Formats a byte count as megabytes with one decimal, for example 52428800 -> "50.0 MB".
 *
 * @param b Size in bytes.
 * @returns The formatted string.
 */
const fmtMB = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;

/**
 * Looks up the human label of a check, for example "structure" -> "Archive structure".
 *
 * @param k The check key.
 * @returns The label from CHECKS.
 */
const label = (k: CheckKey) => CHECKS.find((c) => c.key === k)!.label;

// fflate does not verify CRC-32, so a zip damaged in transit would inflate to garbage silently.
// Lookup table for the standard CRC-32 (reflected polynomial 0xEDB88320), built once at module load.
const CRC_TABLE = (() => {
  // 256 entries, one per possible byte value.
  const t = new Uint32Array(256);
  // For each byte value, run 8 rounds of shift-and-xor to get its table entry (stored as unsigned).
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

/**
 * Computes the CRC-32 checksum of a file's contents (the same checksum zip files store).
 *
 * @param b The file's bytes.
 * @returns The CRC-32 as an unsigned 32-bit number.
 */
function crc32(b: Uint8Array): number {
  // Standard initial value: all bits set.
  let c = 0xffffffff;
  // Table-driven update, one byte at a time.
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  // Final xor, then force unsigned.
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Reads each entry's stored CRC-32 from the zip's central directory.
 *
 * @param zip The raw zip bytes.
 * @returns Map from entry name to its stored CRC-32. Empty if the end-of-central-directory record is not found.
 */
function centralCrcs(zip: Uint8Array): Map<string, number> {
  // Result map.
  const out = new Map<string, number>();
  // DataView for little-endian integer reads at arbitrary offsets.
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // Offset of the end-of-central-directory (EOCD) record, -1 until found.
  let eocd = -1;
  // Scan backwards for the EOCD signature 0x06054b50; it is 22 bytes plus a comment of up to 65535 bytes from the end.
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  // Not a zip we can read the directory of; skip the CRC check.
  if (eocd < 0) return out;
  // Total number of central-directory entries (EOCD offset 10).
  const count = v.getUint16(eocd + 10, true);
  // Offset where the central directory starts (EOCD offset 16).
  let p = v.getUint32(eocd + 16, true);
  // Entry names are decoded as UTF-8.
  const dec = new TextDecoder();
  // Walk entries while they fit in the buffer and start with the central-file-header signature 0x02014b50.
  for (let k = 0; k < count && p + 46 <= zip.length && v.getUint32(p, true) === 0x02014b50; k++) {
    // Lengths of the variable-size parts of this 46-byte header: file name, extra field, comment.
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    // Name follows the fixed header; the stored CRC-32 is at header offset 16.
    out.set(dec.decode(zip.subarray(p + 46, p + 46 + nameLen)), v.getUint32(p + 16, true));
    // Jump to the next header.
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/**
 * Runs the automatic checks from DV06 on an uploaded zip. Pure: no DB, no disk writes.
 *
 * @param zip      The uploaded zip's raw bytes.
 * @param manifest The game's store-page fields (as stored in `games`) for the manifest check.
 * @returns A CheckOutcome: six results in CHECKS order, the unpacked files (top folder stripped),
 *          size, file count, entry path, detected SDK version and whether everything passed.
 *          If the zip is unreadable or over the limits, every check that did not run is reported as "fail".
 */
export function runBuildChecks(zip: Uint8Array, manifest: ManifestForCheck): CheckOutcome {
  // Results collected so far (added in check order; sorted at the end anyway).
  const results: CheckResult[] = [];
  /**
   * Adds one result, keeping at most 25 details so stored rows stay small.
   *
   * @param key     The check key.
   * @param status  "pass", "fail" or "warn".
   * @param summary One-line summary.
   * @param details Findings (default none).
   */
  const add = (key: CheckKey, status: CheckResult["status"], summary: string, details: CheckResult["details"] = []) =>
    results.push({ key, status, summary, details: details.slice(0, 25) });
  // Early exit when the archive can't be inspected: remaining checks are reported as not run.
  /**
   * Builds a failed outcome: fills every missing check with a "Not run" failure and returns no files.
   *
   * @returns A CheckOutcome with passed false.
   */
  const outcome = (): CheckOutcome => {
    // Every check without a result yet becomes a "Not run" failure.
    for (const c of CHECKS) if (!results.find((r) => r.key === c.key)) add(c.key, "fail", "Not run: the archive could not be inspected");
    return { results, files: new Map(), unpackedSize: 0, fileCount: 0, entryPath: null, sdkVersion: null, coverPath: null, passed: false };
  };

  // Read declared sizes first so a zip bomb is refused before anything is inflated.
  // Running totals of the declared (uncompressed) size in bytes and the number of entries considered.
  let declared = 0, declaredCount = 0;
  // Entry names that try to escape the game folder.
  const unsafe: string[] = [];
  // Inflated entries keyed by their path inside the zip.
  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(zip, {
      // fflate calls this for each entry before inflating it; returning false skips that entry.
      filter: (f) => {
        // Skip folder entries and OS junk without counting them.
        if (f.name.endsWith("/") || IGNORED(f.name)) return false;
        // Count this entry's declared size and the entry itself.
        declared += f.originalSize; declaredCount++;
        // Paths with "..", a leading "/", or backslashes could write outside the version folder: record and skip.
        if (f.name.includes("..") || f.name.startsWith("/") || f.name.includes("\\")) { unsafe.push(f.name); return false; }
        // Stop inflating as soon as the running totals exceed 50 MB or 1,500 files.
        return declared <= MAX_UNPACKED_BYTES && declaredCount <= MAX_FILES;
      },
    });
  } catch (e) {
    // fflate threw: not a zip, or corrupt beyond reading.
    add("structure", "fail", "This is not a readable zip file", [{ text: String((e as Error).message) }]);
    return outcome();
  }
  // Over the limits: report size as failed and skip the rest (structure becomes a warning, the others "Not run").
  if (declared > MAX_UNPACKED_BYTES || declaredCount > MAX_FILES) {
    add("structure", "warn", "Skipped: the archive is over the size limit");
    add("size", "fail", `${fmtMB(declared)} in ${declaredCount} files. The limit is ${fmtMB(MAX_UNPACKED_BYTES)} and ${MAX_FILES} files.`);
    return outcome();
  }

  // Checksums stored in the zip, keyed by entry name.
  const crcs = centralCrcs(zip);
  // Entries whose inflated bytes do not match their stored CRC-32 (damaged in transit or edited after zipping).
  const damaged = Object.keys(raw).filter((n) => crcs.has(n) && crcs.get(n) !== crc32(raw[n]));

  // Structure: index.html at the root, or every file inside one top folder that has index.html.
  // All kept entry names.
  let names = Object.keys(raw);
  // Top folder to strip, for example "mygame/"; empty when files are at the root.
  let prefix = "";
  // No index.html at the root: see whether everything is inside one folder that has one.
  if (!names.includes("index.html")) {
    // Distinct first path segments.
    const tops = new Set(names.map((n) => n.split("/")[0]));
    // The single top segment, if there is only one.
    const only = [...tops][0];
    // Exactly one top folder containing index.html: strip it from every path.
    if (tops.size === 1 && names.includes(`${only}/index.html`)) prefix = `${only}/`;
  }
  // Files keyed by their path relative to the game root.
  const files = new Map<string, Uint8Array>();
  // Copy entries across, stripping the prefix when there is one.
  for (const n of names) files.set(prefix ? n.slice(prefix.length) : n, raw[n]);
  // Names after stripping.
  names = [...files.keys()];
  // Structure verdict, worst problem first: unsafe paths, then missing index.html, then damaged files.
  if (unsafe.length) add("structure", "fail", "Some paths try to leave the game folder", unsafe.map((f) => ({ file: f, text: "unsafe path" })));
  else if (!files.has("index.html")) add("structure", "fail", "No index.html at the top of the zip", [{ text: "Put index.html at the root of the zip, or inside a single top folder." }]);
  else if (damaged.length) add("structure", "fail", "Some files are damaged inside the zip", damaged.map((f) => ({ file: f, text: "contents do not match the zip's checksum; zip the build again and re-upload" })));
  // All good: say where index.html was found.
  else add("structure", "pass", prefix ? `index.html found in ${prefix.slice(0, -1)}/` : "index.html at the root");

  // Real unpacked size in bytes (sum of inflated file lengths).
  const unpackedSize = [...files.values()].reduce((s, b) => s + b.byteLength, 0);
  // Size passes here, because the declared totals were already within the limits.
  add("size", "pass", `${fmtMB(unpackedSize)} in ${files.size} files (limit ${fmtMB(MAX_UNPACKED_BYTES)})`);

  // Lenient UTF-8 decoder: invalid bytes become replacement characters instead of throwing.
  const decoder = new TextDecoder("utf-8", { fatal: false });
  // Decoded text of every text-like file, keyed by path.
  const texts = new Map<string, string>();
  // Decode only files with a text extension.
  for (const [n, b] of files) if (TEXT_EXT.test(n)) texts.set(n, decoder.decode(b));

  // SDK
  // The root index.html (empty string if missing, so the regex simply fails).
  const html = texts.get("index.html") ?? "";
  // Look for the SDK script tag.
  const sdk = SDK_RE.exec(html);
  // sdk.js and the older sdk-v1.js are the same DareHop SDK ("1.0"); any other sdk-vN.js does not
  // exist on DareHop; null when the tag is missing.
  const sdkVersion = sdk ? (sdk[1] === undefined || sdk[1] === "1" ? "1.0" : `${sdk[1]}.0`) : null;
  // Loaded, and served by DareHop.
  if (sdk && (SDK_VERSIONS as readonly string[]).includes(sdkVersion!)) add("sdk", "pass", "DareHop SDK loaded from index.html");
  // Loaded from a path DareHop does not serve.
  else if (sdk) add("sdk", "fail", `index.html loads /__darehop/sdk-v${sdk[1]}.js, which does not exist`, [{ file: "index.html", text: 'Load the SDK with <script src="/__darehop/sdk.js"></script>.' }]);
  // Missing: fail with the exact tag to add.
  else add("sdk", "fail", "index.html does not load the DareHop SDK", [{ file: "index.html", text: 'Add <script src="/__darehop/sdk.js"></script> before your game code.' }]);

  // Network: any absolute URL to another host is a request we would block at runtime anyway (SDK-08).
  // Findings for the network check.
  const urlHits: CheckResult["details"] = [];
  // Absolute http/https URLs, ending at whitespace, quotes, backtick, ")", "<", ">" or backslash.
  const urlRe = /\bhttps?:\/\/[^\s"'`)<>\\]+/g;
  // Scan every text file.
  for (const [n, t] of texts) {
    // Each URL found in this file.
    for (const m of t.matchAll(urlRe)) {
      // Namespace identifiers (w3.org and friends) are not requests.
      if (URL_ALLOW.some((a) => a.test(m[0]))) continue;
      // Record file, line and the URL (cut to 120 characters).
      urlHits.push({ file: n, line: lineOf(t, m.index!), text: m[0].slice(0, 120) });
      // Stop scanning this file after more than 50 findings in total (the next file still gets scanned).
      if (urlHits.length > 50) break;
    }
  }
  // Any outside URL fails the check, with a count such as "3 outside addresses found".
  if (urlHits.length) add("network", "fail", `${urlHits.length} outside address${urlHits.length > 1 ? "es" : ""} found`, urlHits);
  else add("network", "pass", "No outside addresses");

  // Forbidden code
  // Findings for the forbidden-code check.
  const bad: CheckResult["details"] = [];
  // Worst level seen so far: "pass" -> "warn" -> "fail".
  let worst: "pass" | "warn" | "fail" = "pass";
  // Scan text files…
  for (const [n, t] of texts) {
    // …but only scripts and HTML pages.
    if (!/\.(m?js|html?)$/i.test(n)) continue;
    // Try each forbidden pattern.
    for (const f of FORBIDDEN) {
      // Only the first match of each pattern per file is reported (note the break below).
      for (const m of t.matchAll(f.re)) {
        // Record file, line and label; warnings get " (reviewer will look)".
        bad.push({ file: n, line: lineOf(t, m.index!), text: `${f.label}${f.level === "warn" ? " (reviewer will look)" : ""}` });
        // Raise the worst level: any fail wins; a warn only upgrades a pass.
        if (f.level === "fail") worst = "fail"; else if (worst === "pass") worst = "warn";
        break;
      }
    }
  }
  // Nothing found.
  if (worst === "pass") add("forbidden", "pass", "Nothing forbidden found");
  // Fail or warn with a matching summary and the findings.
  else add("forbidden", worst, worst === "fail" ? "Code reaches outside the game frame" : "Dynamic code found; a reviewer will check it", bad);

  // Manifest
  // Names of store-page fields that are empty.
  const missing: string[] = [];
  // Each required field, in the order shown to the developer.
  if (!manifest.title) missing.push("title");
  if (!manifest.short_description) missing.push("short description");
  if (!manifest.category) missing.push("category");
  if (!manifest.devices?.length) missing.push("devices");
  if (!manifest.languages?.length) missing.push("languages");
  // Missing fields fail, for example "Missing: category, devices".
  if (missing.length) add("manifest", "fail", `Missing: ${missing.join(", ")}`);
  // Declared SDK version must match the one the build loads (only compared when both are known).
  else if (sdkVersion && manifest.sdk_version && sdkVersion !== manifest.sdk_version)
    add("manifest", "fail", `Store page says SDK ${manifest.sdk_version}, the build loads SDK ${sdkVersion}`);
  else add("manifest", "pass", "Store page fields are complete");

  // Put results in CHECKS order so every screen shows them the same way.
  results.sort((a, b) => CHECKS.findIndex((c) => c.key === a.key) - CHECKS.findIndex((c) => c.key === b.key));
  // Final outcome; entryPath is "index.html" when the root has one.
  // The cover is optional and never fails a build: the first COVER_FILES name whose bytes really are that image type.
  const coverPath = COVER_FILES.find((f) => { const b = files.get(f); return !!b && imageType(b) != null; }) ?? null;
  return { results, files, unpackedSize, fileCount: files.size, entryPath: files.has("index.html") ? "index.html" : null, sdkVersion, coverPath,
    // Passed only if nothing failed (warnings are fine).
    passed: !results.some((r) => r.status === "fail") };
}

/**
 * Writes unpacked build files to disk. Used by the worker after a build passes its checks.
 *
 * @param dir   Destination folder, normally paths.ts `versionDir(gameId, versionId)`.
 * @param files Files keyed by relative path (as returned in CheckOutcome.files); paths were already checked for safety.
 * Side effects: creates folders and writes files.
 */
export function writeFiles(dir: string, files: Map<string, Uint8Array>) {
  // One file at a time.
  for (const [n, b] of files) {
    // Absolute destination path.
    const p = join(dir, n);
    // Make sure the file's folder exists (nested folders included).
    mkdirSync(dirname(p), { recursive: true });
    // Write the bytes.
    writeFileSync(p, b);
  }
}
